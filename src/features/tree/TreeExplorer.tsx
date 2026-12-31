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
import { TreeCanvas } from './TreeCanvas';
import {
  indexTree,
  layoutTree,
  visiblePeople,
  zoomAt,
  type PositionedPerson,
  type TreePerson,
  type TreeScope,
  type TreeTransform,
} from './treeLayout';

const scopes = [
  { value: 'family', label: 'Immediate' },
  { value: 'full', label: 'Full tree' },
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
  headerSlot,
}: {
  people: readonly TreePerson[];
  connections: readonly Connection[];
  canEdit: boolean;
  isDemo?: boolean;
  workspace?: boolean;
  headerSlot?: ReactNode;
}) {
  const { theme } = useTheme();
  const { tablet, desktop } = useLayout();
  const reduced = useReducedMotion();
  const [representation, setRepresentation] = useState<
    'diagram' | 'fan' | 'list'
  >('diagram');
  const [scope, setScope] = useState<TreeScope>('family');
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
  const [collapsed, setCollapsed] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const [search, setSearch] = useState('');
  const [limit, setLimit] = useState(24);
  const [width, setWidth] = useState(0);
  const [canvasHeight, setCanvasHeight] = useState(0);
  const [inspectorOpen, setInspectorOpen] = useState(tablet);
  const [legendOpen, setLegendOpen] = useState(false);
  const [transform, setTransform] = useState<TreeTransform>({
    x: 0,
    y: 0,
    scale: 0.9,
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

  const height = workspace ? canvasHeight : tablet ? 560 : 430;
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
  const layout = useMemo(() => layoutTree(tree, included), [tree, included]);
  const active = focus ? tree.byId.get(focus) : undefined;
  const position = focus ? layout.positions.get(focus) : undefined;

  useEffect(() => {
    if (reduced) return;
    cardEntrance.setValue(0.92);
    Animated.timing(cardEntrance, {
      toValue: 1,
      duration: 220,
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
  const shown = `${included.size} ${included.size === 1 ? 'relative' : 'relatives'} in canopy`;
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

  const safeFrame = useCallback(() => {
    const topInset = workspace ? (tablet ? 132 : 196) : 16;
    const bottomInset = workspace
      ? tablet
        ? 68
        : inspectorOpen
          ? 280
          : 126
      : 16;
    const leftInset = 18;
    const rightInset =
      workspace && tablet && inspectorOpen && Boolean(active) ? 368 : 18;
    const safeWidth = Math.max(120, width - leftInset - rightInset);
    const safeHeight = Math.max(120, height - topInset - bottomInset);
    return {
      safeWidth,
      safeHeight,
      centerX: leftInset + safeWidth / 2,
      centerY: topInset + safeHeight / 2,
    };
  }, [active, height, inspectorOpen, tablet, width, workspace]);

  const centerTarget = useCallback(
    (baseScale: number, point: { x: number; y: number }): TreeTransform => {
      const frame = safeFrame();
      return {
        scale: baseScale,
        x: frame.centerX - point.x * baseScale,
        y: frame.centerY - point.y * baseScale,
      };
    },
    [safeFrame],
  );

  const initializedRef = useRef(false);
  useEffect(() => {
    if (representation !== 'diagram' || !width || !height || !position) return;
    const next = centerTarget(
      currentTransformRef.current.scale,
      midpoint(position),
    );
    if (!initializedRef.current) {
      initializedRef.current = true;
      setTransform(next);
    } else {
      animateCamera(next);
    }
  }, [animateCamera, centerTarget, height, position, representation, width]);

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
    animateCamera({
      scale,
      x: frame.centerX - (layout.width / 2) * scale,
      y: frame.centerY - (layout.height / 2) * scale,
    });
  }

  function focusPerson(id: string) {
    setSelected(id);
    setInspectorOpen(true);
    setLimit(24);
    if (representation === 'list') setRepresentation('diagram');
    if (!included.has(id)) {
      setScope('family');
      setCollapsed(new Set());
      setTransform((current) => ({
        ...current,
        scale: Math.max(current.scale, 0.8),
      }));
    } else {
      const target = layout.positions.get(id);
      if (target && width && height) {
        animateCamera(
          centerTarget(
            Math.max(currentTransformRef.current.scale, 0.8),
            midpoint(target),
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

  const toolbar = (
    <View
      style={{
        gap: 8,
        paddingHorizontal: workspace ? 14 : 12,
        paddingVertical: 10,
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
            flexBasis: tablet ? 220 : 180,
            maxWidth: desktop ? 300 : '100%',
            backgroundColor: colors.surface,
            borderRadius: 999,
            borderWidth: 1,
            borderColor: colors.border,
            paddingHorizontal: 12,
            minHeight: 38,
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
              paddingVertical: 6,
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
            collapsed={collapsed}
            onSelect={(id) => {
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
            maxWidth: tablet ? 360 : 260,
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
                Reading the Living Tree
              </Type>
              <Type variant="detail" tone="muted" style={{ fontSize: 11.5 }}>
                Roots & trunk anchor oldest ancestors; curved boughs grow upward
                to descendants. Golden + seals join partners; dashed limbs show
                step or uncertain links.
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
              borderColor: botanical.sapGold,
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
                  width: 40,
                  height: 40,
                  borderRadius: 20,
                  borderWidth: 1.5,
                  borderColor: botanical.sapGold,
                  alignItems: 'center',
                  justifyContent: 'center',
                  backgroundColor: colors.primary,
                }}
              >
                <Type
                  variant="label"
                  style={{
                    color: colors.onPrimary,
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
                  style={{ fontSize: 18, lineHeight: 23 }}
                >
                  {active.name}
                </Type>
                <Type variant="detail" tone="muted" numberOfLines={1}>
                  {[
                    `Generation ${position?.generation ?? 1}`,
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
