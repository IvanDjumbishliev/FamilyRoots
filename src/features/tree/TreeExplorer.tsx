import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  Animated,
  Easing,
  Platform,
  ScrollView,
  TextInput,
  View,
} from 'react-native';

import { ActionLink } from '@/components/ActionLink';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Icon } from '@/components/Icon';
import { LinkPressable } from '@/components/LinkPressable';
import { useReducedMotion } from '@/components/LivingCanopy';
import { State } from '@/components/State';
import { Type } from '@/components/Type';
import {
  connectionLabel,
  endpoints,
  type Connection,
} from '@/features/relationships/relationshipGraph';
import { useLayout } from '@/hooks/useLayout';
import { useTheme } from '@/hooks/useTheme';

import { FanChart } from './FanChart';
import { TreeCanvas, branchAccentColor } from './TreeCanvas';
import {
  indexTree,
  layoutTree,
  visiblePeople,
  zoomAt,
  type MajorBranch,
  type PositionedPerson,
  type TreePerson,
  type TreeOrder,
  type TreeScope,
  type TreeTransform,
} from './treeLayout';

const scopes = [
  { value: 'full', label: 'Full tree' },
  { value: 'family', label: 'Immediate' },
  { value: 'ancestors', label: 'Ancestors' },
  { value: 'descendants', label: 'Descendants' },
] as const;
const representations = [
  { value: 'diagram', label: 'Living tree' },
  { value: 'fan', label: 'Tree rings' },
  { value: 'list', label: 'List' },
] as const;

function midpoint(person: PositionedPerson) {
  return { x: person.x + person.width / 2, y: person.y + person.height / 2 };
}

export function TreeExplorer({
  people,
  connections,
  canEdit,
  isDemo = false,
  workspace = false,
  treeName,
  headerSlot,
  arrangementKey,
}: {
  people: readonly TreePerson[];
  connections: readonly Connection[];
  canEdit: boolean;
  isDemo?: boolean;
  workspace?: boolean;
  treeName?: string;
  headerSlot?: ReactNode;
  arrangementKey?: string;
}) {
  const { theme } = useTheme();
  const { tablet, desktop } = useLayout();
  const reduced = useReducedMotion();
  const [representation, setRepresentation] = useState<
    'diagram' | 'fan' | 'list'
  >('diagram');
  // Open full branching tree by default for manageable trees (<= 48 people) so all branches ('клони') are immediately visible; fall back to immediate neighborhood for huge 50+ trees.
  const [scope, setScope] = useState<TreeScope>(() =>
    people.length > 0 && people.length <= 48 ? 'full' : 'family',
  );
  const [selected, setSelected] = useState<string>(() => {
    const degree = new Map(people.map((person) => [person.id, 0]));
    for (const edge of connections) {
      const pair =
        edge.category === 'parent'
          ? [edge.parent, edge.child]
          : [edge.a, edge.b];
      for (const id of pair) degree.set(id, (degree.get(id) ?? 0) + 1);
    }
    return [...degree].sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
  });
  const [focusedBranchId, setFocusedBranchId] = useState<string>();
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const [search, setSearch] = useState('');
  const [limit, setLimit] = useState(24);
  const [width, setWidth] = useState(0);
  const [canvasHeight, setCanvasHeight] = useState(0);
  const [inspectorOpen, setInspectorOpen] = useState(false);
  const [legendOpen, setLegendOpen] = useState(false);
  const [transform, setTransform] = useState<TreeTransform>({
    x: 0,
    y: 0,
    scale: 0.85,
  });

  const currentTransformRef = useRef(transform);
  currentTransformRef.current = transform;
  const animationFrameRef = useRef<number | null>(null);
  const cardEntrance = useRef(new Animated.Value(1)).current;

  const stopCameraAnimation = useCallback(() => {
    if (animationFrameRef.current !== null) {
      cancelAnimationFrame(animationFrameRef.current);
      animationFrameRef.current = null;
    }
  }, []);

  const animateCamera = useCallback(
    (target: TreeTransform) => {
      stopCameraAnimation();
      if (reduced) {
        setTransform(target);
        return;
      }
      const start = currentTransformRef.current;
      const distance =
        Math.hypot(target.x - start.x, target.y - start.y) +
        Math.abs(target.scale - start.scale) * 300;
      if (distance < 2) {
        setTransform(target);
        return;
      }
      const duration = 360;
      const startedAt = Date.now();
      const step = () => {
        const elapsed = Date.now() - startedAt;
        const progress = Math.min(1, elapsed / duration);
        const eased = 1 - (1 - progress) ** 3;
        setTransform({
          x: start.x + (target.x - start.x) * eased,
          y: start.y + (target.y - start.y) * eased,
          scale: start.scale + (target.scale - start.scale) * eased,
        });
        if (progress < 1) {
          animationFrameRef.current = requestAnimationFrame(step);
        } else {
          animationFrameRef.current = null;
        }
      };
      animationFrameRef.current = requestAnimationFrame(step);
    },
    [reduced, stopCameraAnimation],
  );

  useEffect(() => () => stopCameraAnimation(), [stopCameraAnimation]);

  const height = workspace ? canvasHeight : tablet ? 580 : 440;
  const tree = useMemo(
    () => indexTree(people, connections),
    [people, connections],
  );
  const focus = selected && tree.byId.has(selected) ? selected : people[0]?.id;
  const included = useMemo(
    () =>
      visiblePeople(
        tree,
        scope,
        scope === 'full' ? undefined : focus,
        collapsed,
      ),
    [tree, scope, focus, collapsed],
  );
  const [arranging, setArranging] = useState(false);
  const [order, setOrder] = useState<TreeOrder>();
  useEffect(() => {
    let current = true;
    setOrder(undefined);
    if (!arrangementKey) return;
    void AsyncStorage.getItem(arrangementKey).then(
      (value) => {
        if (!current) return;
        try {
          const saved = JSON.parse(value ?? '{}');
          setOrder(
            Object.fromEntries(
              Object.entries(saved).filter(
                (entry): entry is [string, string[]] =>
                  Array.isArray(entry[1]) &&
                  entry[1].every((id) => typeof id === 'string'),
              ),
            ),
          );
        } catch {
          setOrder({});
        }
      },
      () => {
        if (current) setOrder({});
      },
    );
    return () => {
      current = false;
    };
  }, [arrangementKey]);

  const layout = useMemo(
    () => layoutTree(tree, included, order),
    [tree, included, order],
  );
  const arrangementBranch = layout.branches.find(
    (branch) => branch.id === focusedBranchId,
  );
  const arrangementPerson = arrangementBranch?.founderIds[0] ?? focus;
  const moveGroup = arrangementPerson
    ? layout.moveGroups.get(arrangementPerson)
    : undefined;
  const moveIndex = moveGroup?.ids.indexOf(moveGroup.id) ?? -1;

  function saveOrder(next: TreeOrder) {
    setOrder(next);
    if (arrangementKey)
      void AsyncStorage.setItem(arrangementKey, JSON.stringify(next)).catch(
        () => undefined,
      );
  }

  function moveUnit(direction: -1 | 1) {
    if (!moveGroup || !order || moveIndex < 0) return;
    const target = moveIndex + direction;
    if (target < 0 || target >= moveGroup.ids.length) return;
    const ids = [...moveGroup.ids];
    [ids[moveIndex], ids[target]] = [ids[target], ids[moveIndex]];
    saveOrder({ ...order, [moveGroup.key]: ids });
  }
  const active = focus ? tree.byId.get(focus) : undefined;
  const position = focus ? layout.positions.get(focus) : undefined;

  useEffect(() => {
    if (
      focusedBranchId &&
      !layout.branches.some((b) => b.id === focusedBranchId)
    ) {
      setFocusedBranchId(undefined);
    }
  }, [focusedBranchId, layout.branches]);

  useEffect(() => {
    if (reduced) return;
    cardEntrance.setValue(0.94);
    Animated.timing(cardEntrance, {
      toValue: 1,
      duration: 210,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: Platform.OS !== 'web',
    }).start();
  }, [cardEntrance, focus, reduced]);

  const activeRelationships = useMemo(() => {
    if (!focus) return [];
    return layout.lines.flatMap(({ connection }) => {
      const [a, b] = endpoints(connection);
      const relativeId = a === focus ? b : b === focus ? a : undefined;
      const person = relativeId ? tree.byId.get(relativeId) : undefined;
      return person
        ? [
            {
              id: `${connection.id}-${person.id}`,
              personId: person.id,
              label: `${connectionLabel(connection, focus)} · ${person.name}`,
            },
          ]
        : [];
    });
  }, [focus, layout.lines, tree.byId]);

  const outgoing = scope === 'ancestors' ? tree.parents : tree.children;
  const canFold = Boolean(
    scope !== 'family' && focus && outgoing.get(focus)?.size,
  );
  const query = search.trim().toLocaleLowerCase();
  const results = useMemo(
    () =>
      query
        ? people
            .filter((person) =>
              [person.name, ...person.aliases].some((value) =>
                value.toLocaleLowerCase().includes(query),
              ),
            )
            .slice(0, 10)
        : [],
    [people, query],
  );
  const shown = `${included.size} ${included.size === 1 ? 'relative' : 'relatives'}${layout.branches.length >= 2 ? ` · ${layout.branches.length} branches` : ''}`;
  const visibleRows = useMemo(() => layout.rows.flat(), [layout.rows]);
  const summaries = useMemo(() => {
    const items = new Map<string, string[]>();
    if (representation !== 'list') return items;
    for (const edge of layout.lines) {
      const [a, b] = endpoints(edge.connection);
      for (const [from, to] of [
        [a, b],
        [b, a],
      ]) {
        const list = items.get(from) ?? [];
        list.push(
          `${connectionLabel(edge.connection, from)}: ${tree.byId.get(to)?.name ?? 'Unknown person'}${edge.uncertain ? ' (uncertain)' : ''}`,
        );
        items.set(from, list);
      }
    }
    return items;
  }, [layout.lines, representation, tree.byId]);

  const hasBranchRow = layout.branches.length >= 2;
  const hasActivePerson = Boolean(active);
  const safeFrame = useCallback(
    (overrideInspectorOpen?: boolean) => {
      const isInspectorOpen = overrideInspectorOpen ?? inspectorOpen;
      const topInset = workspace
        ? tablet
          ? hasBranchRow
            ? 168
            : 130
          : hasBranchRow
            ? 226
            : 192
        : 16;
      const bottomInset = workspace
        ? tablet
          ? 68
          : isInspectorOpen
            ? 276
            : 124
        : 16;
      const leftInset = 18;
      const rightInset =
        workspace && tablet && isInspectorOpen && hasActivePerson ? 364 : 18;
      const safeWidth = Math.max(120, width - leftInset - rightInset);
      const safeHeight = Math.max(120, height - topInset - bottomInset);
      return {
        safeWidth,
        safeHeight,
        centerX: leftInset + safeWidth / 2,
        centerY: topInset + safeHeight / 2,
      };
    },
    [
      hasActivePerson,
      hasBranchRow,
      height,
      inspectorOpen,
      tablet,
      width,
      workspace,
    ],
  );

  const centerTarget = useCallback(
    (
      baseScale: number,
      point: { x: number; y: number },
      overrideInspectorOpen?: boolean,
    ): TreeTransform => {
      const frame = safeFrame(overrideInspectorOpen);
      return {
        scale: baseScale,
        x: frame.centerX - point.x * baseScale,
        y: frame.centerY - point.y * baseScale,
      };
    },
    [safeFrame],
  );

  const fitTransform = useCallback((): TreeTransform => {
    const frame = safeFrame();
    const scale = Math.min(
      1,
      Math.max(
        0.08,
        Math.min(
          frame.safeWidth / layout.width,
          frame.safeHeight / layout.height,
        ),
      ),
    );
    return {
      scale,
      x: frame.centerX - (layout.width / 2) * scale,
      y: frame.centerY - (layout.height / 2) * scale,
    };
  }, [layout.height, layout.width, safeFrame]);

  const branchTransform = useCallback(
    (branch: MajorBranch): TreeTransform | undefined => {
      const branchNodes = [...branch.memberIds]
        .map((id) => layout.positions.get(id))
        .filter((n): n is PositionedPerson => Boolean(n));
      if (!branchNodes.length) return undefined;
      const minX = Math.min(...branchNodes.map((n) => n.x)) - 44;
      const minY = Math.min(...branchNodes.map((n) => n.y)) - 44;
      const maxX = Math.max(...branchNodes.map((n) => n.x + n.width)) + 44;
      const maxY = Math.max(...branchNodes.map((n) => n.y + n.height)) + 64;
      const bWidth = Math.max(220, maxX - minX);
      const bHeight = Math.max(220, maxY - minY);
      const frame = safeFrame();
      const scale = Math.min(
        1.05,
        Math.max(
          0.28,
          Math.min(frame.safeWidth / bWidth, frame.safeHeight / bHeight),
        ),
      );
      return {
        scale,
        x: frame.centerX - (minX + bWidth / 2) * scale,
        y: frame.centerY - (minY + bHeight / 2) * scale,
      };
    },
    [layout.positions, safeFrame],
  );

  const cameraStateRef = useRef({
    branchTransform,
    centerTarget,
    fitTransform,
    focusedBranchId,
    includedSize: included.size,
    position,
  });
  cameraStateRef.current = {
    branchTransform,
    centerTarget,
    fitTransform,
    focusedBranchId,
    includedSize: included.size,
    position,
  };

  const initializedRef = useRef(false);
  useEffect(() => {
    if (representation !== 'diagram' || !width || !height) return;
    const state = cameraStateRef.current;
    const activeBranch = state.focusedBranchId
      ? layout.branches.find((b) => b.id === state.focusedBranchId)
      : undefined;
    const apply = (next: TreeTransform) => {
      if (!initializedRef.current) {
        initializedRef.current = true;
        setTransform(next);
      } else {
        animateCamera(next);
      }
    };

    if (activeBranch) {
      const next = state.branchTransform(activeBranch);
      if (next) {
        apply(next);
        return;
      }
    }
    if (scope === 'full' && state.includedSize <= 48) {
      apply(state.fitTransform());
      return;
    }
    if (!state.position) return;
    apply(
      state.centerTarget(
        currentTransformRef.current.scale,
        midpoint(state.position),
      ),
    );
  }, [animateCamera, height, layout, representation, scope, width]);

  function handleUserGesture(next: TreeTransform) {
    stopCameraAnimation();
    setTransform(next);
  }

  function center() {
    if (position && width && height) {
      animateCamera(
        centerTarget(currentTransformRef.current.scale, midpoint(position)),
      );
    }
  }

  function fit() {
    if (!width || !height) return;
    animateCamera(fitTransform());
  }

  function focusBranch(branch: MajorBranch | undefined) {
    if (!branch || focusedBranchId === branch.id) {
      setFocusedBranchId(undefined);
      fit();
      return;
    }
    setFocusedBranchId(branch.id);
    if (scope === 'full' && branch.founderIds[0]) {
      setSelected(branch.founderIds[0]);
    }
    if (!width || !height) return;
    const next = branchTransform(branch);
    if (next) animateCamera(next);
  }

  function focusPerson(id: string) {
    setSelected(id);
    setInspectorOpen(true);
    setLimit(24);
    if (representation === 'list') setRepresentation('diagram');
    if (!included.has(id)) {
      setScope('family');
      setFocusedBranchId(undefined);
      setCollapsed(new Set());
      setTransform((current) => ({
        ...current,
        scale: Math.max(current.scale, 0.8),
      }));
    } else {
      const target = layout.positions.get(id);
      if (target && width && height) {
        if (focusedBranchId && target.branchId !== focusedBranchId) {
          setFocusedBranchId(target.branchId);
        }
        animateCamera(
          centerTarget(
            Math.max(currentTransformRef.current.scale, 0.8),
            midpoint(target),
            true,
          ),
        );
      }
    }
    setSearch('');
  }

  function fold() {
    if (!focus) return;
    setCollapsed((previous) => {
      const next = new Set(previous);
      if (next.has(focus)) next.delete(focus);
      else next.add(focus);
      return next;
    });
  }

  if (!people.length)
    return (
      <View style={{ padding: workspace ? 20 : 0 }}>
        {headerSlot}
        <Card>
          <State
            kind="empty"
            title="Plant the first root of your family tree"
            message={
              canEdit
                ? 'Add a founding relative or import a hand-drawn family tree photo to watch your branches grow.'
                : 'Family members will sprout here when an owner or editor adds them.'
            }
          />
        </Card>
      </View>
    );

  const { colors, botanical } = theme;
  const activeBranchIndex = position?.branchIndex;
  const activeBranchLabel =
    activeBranchIndex !== undefined
      ? layout.branches.find((b) => b.index === activeBranchIndex)?.label
      : undefined;

  const toolbar = (
    <View
      style={{
        gap: 7,
        paddingHorizontal: workspace ? 14 : 12,
        paddingVertical: 9,
        backgroundColor: botanical.glass,
        borderRadius: 20,
        borderWidth: 1,
        borderColor: colors.border,
        ...theme.shadows.floating,
      }}
    >
      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
        }}
      >
        {headerSlot}

        {/* Compact inline search pill */}
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'center',
            gap: 8,
            flexGrow: 1,
            flexBasis: tablet ? 210 : 170,
            maxWidth: desktop ? 290 : '100%',
            backgroundColor: colors.surface,
            borderRadius: 999,
            borderWidth: 1,
            borderColor: colors.border,
            paddingHorizontal: 12,
            minHeight: 36,
          }}
        >
          <Icon name="search" size={16} color={colors.muted} />
          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Find relative in tree…"
            placeholderTextColor={colors.muted}
            accessibilityLabel="Find and focus a person"
            style={{
              flex: 1,
              minWidth: 0,
              color: colors.text,
              fontSize: 14,
              paddingVertical: 5,
            }}
          />
          {Boolean(search) && (
            <Button
              label="Clear"
              variant="quiet"
              compact
              onPress={() => setSearch('')}
            />
          )}
        </View>

        {/* Segmented Display Switcher */}
        <View
          role="group"
          aria-label="Display"
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            gap: 4,
            backgroundColor: colors.subtle,
            padding: 3,
            borderRadius: 999,
          }}
        >
          {representations.map((item) => (
            <Button
              key={item.value}
              label={item.label}
              variant={representation === item.value ? 'primary' : 'quiet'}
              selected={representation === item.value}
              compact
              accessibilityState={{ selected: representation === item.value }}
              aria-pressed={representation === item.value}
              onPress={() => {
                setRepresentation(item.value);
                setLimit(24);
              }}
            />
          ))}
        </View>
      </View>

      {/* Scope pills + canopy count */}
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 8,
        }}
      >
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ flexGrow: 0, flexShrink: 1 }}
        >
          <View
            role="group"
            aria-label="Tree view"
            style={{ flexDirection: 'row', gap: 5 }}
          >
            {scopes.map((item) => (
              <Button
                key={item.value}
                label={item.label}
                variant="secondary"
                selected={scope === item.value}
                compact
                accessibilityState={{ selected: scope === item.value }}
                aria-pressed={scope === item.value}
                onPress={() => {
                  setScope(item.value);
                  setFocusedBranchId(undefined);
                  setCollapsed(new Set());
                  setLimit(24);
                }}
              />
            ))}
          </View>
        </ScrollView>
        {tablet && (
          <Type variant="detail" tone="muted" style={{ fontSize: 12.5 }}>
            {shown}
          </Type>
        )}
      </View>

      {/* Major Branch ('Клони') Orientation & Quick-Focus Pills */}
      {representation === 'diagram' && hasBranchRow && (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={{ flexGrow: 0 }}
        >
          <View
            role="group"
            aria-label="Family branches"
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 6,
              paddingTop: 2,
            }}
          >
            <Type
              variant="detail"
              tone="muted"
              style={{ fontSize: 12, fontWeight: '600' }}
            >
              Branches:
            </Type>
            <LinkPressable
              accessibilityRole="button"
              accessibilityLabel="Show all branches"
              accessibilityState={{ selected: !focusedBranchId }}
              onPress={() => focusBranch(undefined)}
              style={{
                paddingHorizontal: 10,
                paddingVertical: 4,
                borderRadius: 999,
                borderWidth: 1,
                borderColor: !focusedBranchId ? colors.primary : colors.border,
                backgroundColor: !focusedBranchId
                  ? botanical.leafTint
                  : colors.surface,
              }}
            >
              <Type
                variant="detail"
                style={{
                  fontSize: 12,
                  fontWeight: !focusedBranchId ? '700' : '500',
                  color: !focusedBranchId ? colors.primary : colors.text,
                }}
              >
                All limbs
              </Type>
            </LinkPressable>

            {layout.branches.map((branch) => {
              const color = branchAccentColor(branch.index) ?? colors.primary;
              const isSelected = focusedBranchId === branch.id;
              return (
                <LinkPressable
                  key={branch.id}
                  accessibilityRole="button"
                  accessibilityLabel={`Focus branch ${branch.label}`}
                  accessibilityState={{ selected: isSelected }}
                  onPress={() => focusBranch(branch)}
                  style={{
                    flexDirection: 'row',
                    alignItems: 'center',
                    gap: 6,
                    paddingHorizontal: 10,
                    paddingVertical: 4,
                    borderRadius: 999,
                    borderWidth: isSelected ? 1.5 : 1,
                    borderColor: isSelected ? color : colors.border,
                    backgroundColor: isSelected
                      ? colors.surface
                      : colors.background,
                  }}
                >
                  <View
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: 4,
                      backgroundColor: color,
                    }}
                  />
                  <Type
                    variant="detail"
                    style={{
                      fontSize: 12,
                      fontWeight: isSelected ? '700' : '600',
                      color: isSelected ? color : colors.text,
                    }}
                  >
                    {branch.label} ({branch.memberIds.size})
                  </Type>
                </LinkPressable>
              );
            })}
          </View>
        </ScrollView>
      )}

      {representation === 'diagram' && scope === 'full' && order && (
        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: 6,
          }}
        >
          <Button
            compact
            variant="quiet"
            label={arranging ? 'Done' : 'Arrange'}
            onPress={() => {
              if (!arranging) setCollapsed(new Set());
              setArranging(!arranging);
            }}
          />
          {arranging && !collapsed.size && (
            <>
              <Type variant="detail" tone="muted">
                {arrangementBranch
                  ? `Branch: ${arrangementBranch.label}`
                  : (tree.byId.get(focus ?? '')?.name ??
                    'Select a person or branch')}
              </Type>
              <Button
                compact
                variant="secondary"
                label="Move left"
                disabled={moveIndex <= 0}
                onPress={() => moveUnit(-1)}
              />
              <Button
                compact
                variant="secondary"
                label="Move right"
                disabled={!moveGroup || moveIndex >= moveGroup.ids.length - 1}
                onPress={() => moveUnit(1)}
              />
              <Button
                compact
                variant="quiet"
                label="Reset layout"
                disabled={!Object.keys(order).length}
                onPress={() => saveOrder({})}
              />
            </>
          )}
        </View>
      )}

      {/* Floating instant search results */}
      {Boolean(query) && (
        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            gap: 6,
            paddingTop: 4,
            borderTopWidth: 1,
            borderColor: colors.border,
          }}
        >
          {results.map((person) => (
            <Button
              key={person.id}
              variant="secondary"
              compact
              label={person.name}
              onPress={() => focusPerson(person.id)}
            />
          ))}
          {!results.length && (
            <Type variant="detail" tone="muted">
              No matching relatives found.
            </Type>
          )}
        </View>
      )}
    </View>
  );

  if (representation === 'fan') {
    return (
      <ScrollView
        style={{ flex: workspace ? 1 : undefined }}
        contentContainerStyle={{
          padding: workspace ? 14 : 0,
          gap: 14,
          paddingBottom: 32,
        }}
      >
        {toolbar}
        <Card style={{ padding: tablet ? 24 : 16 }}>
          <View style={{ gap: 4 }}>
            <Type variant="heading" accessibilityRole="header">
              Ancestral Growth Rings
            </Type>
            <Type variant="detail" tone="muted">
              Like concentric rings in an ancient oak, generations radiate
              outward from the focused relative. Tap any ring segment to shift
              focus.
            </Type>
          </View>
          <FanChart tree={tree} focus={focus} onSelect={focusPerson} />
        </Card>
      </ScrollView>
    );
  }

  if (representation === 'list') {
    return (
      <ScrollView
        style={{ flex: workspace ? 1 : undefined }}
        contentContainerStyle={{
          padding: workspace ? 14 : 0,
          gap: 14,
          paddingBottom: 32,
        }}
      >
        {toolbar}
        <Card>
          <Type variant="heading" accessibilityRole="header">
            Generational Lineage List
          </Type>
          {visibleRows.slice(0, limit).map(({ person, generation }, index) => (
            <View
              key={person.id}
              style={{
                gap: 4,
                paddingVertical: 6,
                borderBottomWidth: 1,
                borderColor: colors.border,
              }}
            >
              {(index === 0 ||
                visibleRows[index - 1].generation !== generation) && (
                <Type
                  variant="label"
                  tone="accent"
                  accessibilityRole="header"
                  style={{ paddingTop: 8, letterSpacing: 1 }}
                >
                  GENERATION {generation}
                </Type>
              )}
              <ActionLink
                label={person.name}
                variant="quiet"
                href={{
                  pathname: '/family-tree/[personId]',
                  params: { personId: person.id },
                }}
              />
              {(summaries.get(person.id) ?? []).map((summary, item) => (
                <Type key={`${item}-${summary}`} variant="detail" tone="muted">
                  {summary}
                </Type>
              ))}
            </View>
          ))}
          {limit < visibleRows.length && (
            <Button
              label="Show more people"
              variant="secondary"
              onPress={() => setLimit((previous) => previous + 24)}
            />
          )}
        </Card>
      </ScrollView>
    );
  }

  return (
    <View
      style={
        workspace
          ? { flex: 1, minHeight: 0, position: 'relative' }
          : { gap: 12 }
      }
    >
      {!workspace && toolbar}

      <View
        onLayout={(event) => {
          setWidth(event.nativeEvent.layout.width);
          setCanvasHeight(event.nativeEvent.layout.height);
        }}
        style={
          workspace
            ? {
                flex: 1,
                minHeight: 0,
                minWidth: 0,
                position: 'relative',
                overflow: 'hidden',
              }
            : {
                height,
                alignSelf: 'stretch',
                overflow: 'hidden',
                borderRadius: theme.borders.card,
                borderWidth: 1,
                borderColor: colors.border,
                position: 'relative',
                minWidth: 0,
              }
        }
      >
        {width > 0 && height > 0 && (
          <TreeCanvas
            layout={layout}
            viewport={{ width, height }}
            transform={transform}
            selected={focus}
            focusedBranchId={focusedBranchId}
            collapsed={collapsed}
            treeName={treeName}
            onSelect={(id) => {
              if (arranging) setFocusedBranchId(undefined);
              setSelected(id);
              if (tablet) setInspectorOpen(true);
            }}
            onChange={handleUserGesture}
          />
        )}

        {/* Top floating HUD bar in full-bleed workspace mode */}
        {workspace && (
          <View
            pointerEvents="box-none"
            style={{
              position: 'absolute',
              top: 10,
              left: 12,
              right: 12,
            }}
          >
            {toolbar}
          </View>
        )}

        {/* Bottom-left floating camera zoom & tree legend dock */}
        <View
          pointerEvents="box-none"
          style={{
            position: 'absolute',
            left: 12,
            bottom: 12,
            gap: 6,
            maxWidth: tablet ? 370 : 260,
          }}
        >
          {legendOpen && (
            <View
              style={{
                paddingHorizontal: 12,
                paddingVertical: 9,
                borderRadius: 14,
                backgroundColor: botanical.glass,
                borderWidth: 1,
                borderColor: colors.border,
                gap: 3,
                ...theme.shadows.floating,
              }}
            >
              <Type
                variant="detail"
                style={{ fontWeight: '600', fontSize: 12 }}
              >
                Reading the Branching Oak
              </Type>
              <Type variant="detail" tone="muted" style={{ fontSize: 11.5 }}>
                Founders anchor the trunk; each child lineage grows along its
                own distinct wooden limb & colored crest. Partners share a +
                plaque; tap any Branch pill above to isolate one limb.
              </Type>
            </View>
          )}
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              flexWrap: 'nowrap',
              gap: 3,
              padding: 4,
              borderRadius: 999,
              backgroundColor: botanical.glass,
              borderWidth: 1,
              borderColor: colors.border,
              ...theme.shadows.floating,
            }}
          >
            <Button
              label="−"
              accessibilityLabel="Zoom out"
              variant="quiet"
              compact
              onPress={() =>
                animateCamera(
                  zoomAt(currentTransformRef.current, 0.78, {
                    x: width / 2,
                    y: height / 2,
                  }),
                )
              }
            />
            <Button
              label={`${Math.round(transform.scale * 100)}%`}
              accessibilityLabel="Center focused person"
              variant="quiet"
              compact
              onPress={center}
            />
            <Button
              label="+"
              accessibilityLabel="Zoom in"
              variant="quiet"
              compact
              onPress={() =>
                animateCamera(
                  zoomAt(currentTransformRef.current, 1.28, {
                    x: width / 2,
                    y: height / 2,
                  }),
                )
              }
            />
            <Button
              label={tablet ? 'Fit tree' : 'Fit'}
              accessibilityLabel="Fit tree"
              variant="secondary"
              compact
              onPress={fit}
            />
            <Button
              label={legendOpen ? 'Hide' : 'Key'}
              variant="quiet"
              compact
              onPress={() => setLegendOpen((open) => !open)}
            />
          </View>
        </View>

        {/* Floating contextual relative medallion inspector */}
        {active && (
          <Animated.View
            accessibilityLiveRegion="polite"
            style={{
              position: 'absolute',
              right: 12,
              bottom: tablet ? 12 : 64,
              left: tablet ? undefined : 12,
              width: tablet ? 350 : undefined,
              transform: [{ scale: cardEntrance }],
              opacity: cardEntrance,
              backgroundColor: botanical.glass,
              borderRadius: 20,
              borderWidth: 1.5,
              borderColor:
                branchAccentColor(activeBranchIndex) ?? botanical.sapGold,
              padding: inspectorOpen ? 14 : 8,
              gap: 10,
              ...theme.shadows.floating,
            }}
          >
            <View
              style={{
                flexDirection: 'row',
                alignItems: 'center',
                gap: 10,
              }}
            >
              <View
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 19,
                  borderWidth: 1.5,
                  borderColor: botanical.sapGold,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor:
                    branchAccentColor(activeBranchIndex) ?? colors.primary,
                }}
              >
                <Type
                  variant="label"
                  style={{
                    color: '#FFFFFF',
                    fontFamily: theme.typography.heading.fontFamily,
                  }}
                >
                  {active.name.trim().charAt(0).toLocaleUpperCase()}
                </Type>
              </View>
              <View style={{ flex: 1, minWidth: 0, gap: 1 }}>
                <Type
                  variant="heading"
                  numberOfLines={1}
                  style={{ fontSize: 17.5, lineHeight: 22 }}
                >
                  {active.name}
                </Type>
                <Type variant="detail" tone="muted" numberOfLines={1}>
                  {[
                    `Gen ${position?.generation ?? 1}`,
                    activeBranchLabel
                      ? `Branch ${activeBranchLabel}`
                      : undefined,
                    active.lifespan || active.subtitle,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </Type>
              </View>
              {!inspectorOpen && (
                <ActionLink
                  label="Profile"
                  variant="secondary"
                  compact
                  href={{
                    pathname: '/family-tree/[personId]',
                    params: { personId: active.id },
                  }}
                />
              )}
              <Button
                label={inspectorOpen ? 'Minimize' : 'Details'}
                variant="quiet"
                compact
                onPress={() => setInspectorOpen((open) => !open)}
              />
            </View>

            {inspectorOpen && (
              <>
                {activeRelationships.length > 0 && (
                  <View
                    style={{
                      flexDirection: 'row',
                      flexWrap: 'wrap',
                      gap: 5,
                    }}
                  >
                    {activeRelationships.slice(0, 4).map((rel) => (
                      <Button
                        key={rel.id}
                        label={rel.label}
                        variant="secondary"
                        compact
                        onPress={() => focusPerson(rel.personId)}
                      />
                    ))}
                  </View>
                )}

                <View
                  style={{
                    flexDirection: 'row',
                    flexWrap: 'wrap',
                    gap: 6,
                    alignItems: 'center',
                  }}
                >
                  <ActionLink
                    label="Open profile"
                    variant="primary"
                    compact
                    href={{
                      pathname: '/family-tree/[personId]',
                      params: { personId: active.id },
                    }}
                  />
                  {canEdit && (
                    <ActionLink
                      label="Add relative"
                      icon="add"
                      variant="secondary"
                      compact
                      href={
                        isDemo
                          ? {
                              pathname: '/family-tree/add',
                              params: { relativeTo: active.id },
                            }
                          : {
                              pathname: '/family-tree/[personId]',
                              params: { personId: active.id, addRelative: '1' },
                            }
                      }
                    />
                  )}
                  <Button
                    label="Center"
                    variant="quiet"
                    compact
                    onPress={center}
                  />
                  {canFold && (
                    <Button
                      label={
                        focus && collapsed.has(focus)
                          ? 'Unfold bough'
                          : 'Fold bough'
                      }
                      variant="quiet"
                      compact
                      onPress={fold}
                    />
                  )}
                </View>
              </>
            )}
          </Animated.View>
        )}
      </View>
    </View>
  );
}
