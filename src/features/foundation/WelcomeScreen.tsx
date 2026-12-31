import { Link } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Image, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { ActionLink } from '@/components/ActionLink';
import { Button } from '@/components/Button';
import { ErrorState } from '@/components/ErrorState';
import { LinkPressable } from '@/components/LinkPressable';
import { LivingCanopy, useReducedMotion } from '@/components/LivingCanopy';
import { LoadingState } from '@/components/LoadingState';
import { Screen } from '@/components/Screen';
import { Type } from '@/components/Type';
import { useArchive } from '@/features/archive/useArchive';
import { useAuth } from '@/features/auth/AuthProvider';
import { summarizeFamily } from '@/features/family/familySummary';
import { useFamily } from '@/features/family/useFamily';
import { usePeopleQuery } from '@/features/people/usePeople';
import {
  endpoints,
  type Connection,
} from '@/features/relationships/relationshipGraph';
import { useTimeline } from '@/features/timeline/useTimeline';
import { TreeCanvas } from '@/features/tree/TreeCanvas';
import { demoTree } from '@/features/tree/demoTree';
import {
  centerOn,
  indexTree,
  layoutTree,
  zoomAt,
  type TreePerson,
  type TreeTransform,
} from '@/features/tree/treeLayout';
import { useLayout } from '@/hooks/useLayout';
import { useTheme } from '@/hooks/useTheme';

export function WelcomeScreen() {
  const { theme } = useTheme();
  const [focusedLink, setFocusedLink] = useState('');
  const { desktop, tablet } = useLayout();
  const { snapshot, workspace } = useFamily();
  const { account } = useAuth();
  const timelineService = useTimeline();
  const archive = useArchive();
  const treeId = account?.treeId;
  const read = useCallback(
    () =>
      timelineService.repository && treeId
        ? timelineService.repository.read(treeId)
        : Promise.resolve(undefined),
    [timelineService.repository, treeId],
  );
  const data = usePeopleQuery(read);
  const readArchive = useCallback(async () => {
    if (!archive.repository || !treeId) return undefined;
    const items = await archive.repository.items(treeId);
    const item = items.find((entry) => entry.thumbnail_path);
    if (!item?.thumbnail_path) return undefined;
    const fullItem = await archive.repository.item(item.id);
    return {
      item,
      url: await archive.repository.signed(
        fullItem.preview_path ?? item.thumbnail_path,
      ),
    };
  }, [archive.repository, treeId]);
  const photo = usePeopleQuery(readArchive);
  const refreshPhoto = photo.reload;
  useEffect(() => {
    if (!photo.data) return;
    const timer = setInterval(refreshPhoto, 45000);
    return () => clearInterval(timer);
  }, [photo.data, refreshPhoto]);
  const sample = useMemo(
    () => demoTree(snapshot, workspace),
    [snapshot, workspace],
  );
  const summary = summarizeFamily(snapshot);
  const connected = Boolean(treeId);
  const people: TreePerson[] = connected
    ? (data.data?.people ?? [])
        .filter((person) => !person.archived_at && !person.is_draft)
        .map((person) => ({
          id: person.id,
          name: person.display_name,
          aliases: person.alternative_names,
          lifespan: [
            person.birth_date?.slice(0, 4),
            person.death_date?.slice(0, 4),
          ]
            .filter(Boolean)
            .join(' — '),
        }))
    : sample.people;
  const connections = connected
    ? (data.data?.connections ?? [])
    : sample.connections;
  const allEvents = connected
    ? (data.data?.events ?? [])
        .filter((event) => event.kind === 'family')
        .sort((a, b) => (b.date ?? '').localeCompare(a.date ?? ''))
        .map((event) => ({
          id: event.id,
          date:
            event.date && event.precision !== 'unknown'
              ? (event.approximate ? '≈ ' : '') +
                event.date.slice(
                  0,
                  event.precision === 'year'
                    ? 4
                    : event.precision === 'month'
                      ? 7
                      : 10,
                )
              : 'Date unknown',
          title: event.title,
        }))
    : summary.timeline.map((event) => ({
        id: event.id,
        date: String(event.year),
        title: event.label,
      }));
  const events = allEvents.slice(0, 4);
  const c = theme.colors;
  const b = theme.botanical;

  return (
    <Screen>
      {/* Living Canopy Editorial Hero */}
      <View
        style={{
          position: 'relative',
          overflow: 'hidden',
          borderRadius: theme.borders.hero,
          backgroundColor: c.surface,
          borderWidth: 1,
          borderColor: c.border,
          padding: desktop ? 34 : tablet ? 26 : 20,
          gap: 20,
          ...theme.shadows.card,
        }}
      >
        <LivingCanopy variant="hero" />

        <View
          style={{
            gap: 10,
            maxWidth: 680,
            paddingRight: desktop ? 150 : 0,
          }}
        >
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 8,
            }}
          >
            <View
              style={{
                width: 8,
                height: 8,
                borderRadius: 4,
                backgroundColor: b.sapGold,
              }}
            />
            <Type
              variant="label"
              tone="accent"
              style={{ letterSpacing: 1.8, fontSize: 11.5 }}
            >
              {connected ? 'LIVING FAMILY GROVE' : 'DEMONSTRATION FAMILY GROVE'}
            </Type>
          </View>

          <Type
            variant="display"
            accessibilityRole="header"
            aria-level={1}
            style={{
              fontSize: desktop ? 50 : 36,
              lineHeight: desktop ? 57 : 43,
            }}
          >
            {connected
              ? account?.treeName || 'Family history'
              : snapshot.familyName}
          </Type>

          <Type tone="muted" style={{ maxWidth: 580 }}>
            {connected
              ? 'From deep ancestral roots to swaying new branches—explore your living lineage, heirloom photographs, and family chronicle.'
              : 'Explore a living botanical family tree, trace roots upward through generations, and preserve stories that endure.'}
          </Type>
        </View>

        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 14,
          }}
        >
          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              gap: 8,
              flexShrink: 1,
              maxWidth: '100%',
            }}
          >
            <ActionLink
              href="/family-tree"
              icon="tree"
              label="Explore living tree"
            />
            {(!connected || data.data?.canEdit) && (
              <ActionLink
                href="/family-tree/add"
                icon="add"
                label="Add relative"
                variant="secondary"
              />
            )}
            {connected && data.data?.canEdit && (
              <ActionLink
                href={{
                  pathname: '/family-tree/gedcom',
                  params: { treeId, mode: 'photos' },
                }}
                icon="upload"
                label="Import tree photo"
                variant="secondary"
              />
            )}
            {(!connected || data.data?.canEdit) && (
              <ActionLink
                href="/family-archive/upload"
                label="Preserve memory"
                variant="quiet"
              />
            )}
          </View>

          {/* Botanical Growth Medallions */}
          {(!connected || data.data) && (
            <View
              accessibilityLabel={`${people.length} people, ${connections.length} relationships, and ${allEvents.length} family moments`}
              style={{
                flexDirection: 'row',
                flexWrap: 'wrap',
                gap: 12,
              }}
            >
              {[
                { count: people.length, label: 'relatives' },
                { count: connections.length, label: 'living bonds' },
                { count: allEvents.length, label: 'milestones' },
              ].map((item) => (
                <View
                  key={item.label}
                  style={{
                    paddingHorizontal: 14,
                    paddingVertical: 8,
                    borderRadius: 16,
                    backgroundColor: b.leafTint,
                    borderWidth: 1,
                    borderColor: c.border,
                    minWidth: 96,
                  }}
                >
                  <Type
                    variant="display"
                    style={{
                      fontSize: 23,
                      lineHeight: 28,
                      color: c.primary,
                    }}
                  >
                    {item.count}
                  </Type>
                  <Type variant="detail" tone="muted" style={{ fontSize: 12 }}>
                    {item.label}
                  </Type>
                </View>
              ))}
            </View>
          )}
        </View>
      </View>

      {connected && data.error && (
        <ErrorState message={data.error} onRetry={data.reload} />
      )}
      {connected && !data.data && !data.error && (
        <LoadingState label="Unfolding your family branches…" />
      )}

      {(!connected || data.data) && (
        <View
          style={{
            flexDirection: desktop ? 'row' : 'column',
            gap: desktop ? 30 : 26,
          }}
        >
          {/* Left Column: Living Botanical Tree Window + Tree-Ring Chronicle */}
          <View
            style={{ flex: desktop ? 1.22 : undefined, minWidth: 0, gap: 22 }}
          >
            <View
              style={{
                backgroundColor: c.surface,
                borderRadius: theme.borders.card,
                borderWidth: 1,
                borderColor: c.border,
                padding: tablet ? 20 : 14,
                gap: 14,
                ...theme.shadows.card,
              }}
            >
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: 8,
                }}
              >
                <View style={{ flex: 1, minWidth: 180, gap: 2 }}>
                  <Type
                    variant="display"
                    accessibilityRole="header"
                    style={{ fontSize: 27, lineHeight: 33 }}
                  >
                    The Living Family Tree
                  </Type>
                  <Type variant="detail" tone="muted">
                    Roots anchor ancestors below while curved boughs & leaves
                    grow upward.
                  </Type>
                </View>
                <ActionLink
                  href="/family-tree"
                  label="Full workspace →"
                  variant="secondary"
                  compact
                />
              </View>

              {people.length ? (
                <TreePreview
                  people={people}
                  connections={connections}
                  treeName={
                    connected
                      ? account?.treeName || 'Family history'
                      : snapshot.familyName
                  }
                />
              ) : (
                <View
                  style={{
                    backgroundColor: b.canopySky,
                    borderRadius: 16,
                    borderWidth: 1,
                    borderColor: c.border,
                    padding: 24,
                    gap: 12,
                  }}
                >
                  <Type variant="heading">
                    Plant the first seed of your family oak.
                  </Type>
                  <Type tone="muted">
                    Add a parent, grandparent, or yourself—or photograph a
                    hand-drawn family tree chart to grow branches automatically.
                  </Type>
                  <ActionLink
                    href="/family-tree"
                    label="Start your tree"
                    variant="primary"
                  />
                </View>
              )}
            </View>

            {/* Tree-Ring Chronicle on Home */}
            <View
              style={{
                backgroundColor: c.surface,
                borderRadius: theme.borders.card,
                borderWidth: 1,
                borderColor: c.border,
                padding: tablet ? 22 : 16,
                gap: 14,
                ...theme.shadows.card,
              }}
            >
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <View style={{ gap: 2 }}>
                  <Type
                    variant="display"
                    accessibilityRole="header"
                    style={{ fontSize: 26, lineHeight: 32 }}
                  >
                    Growth Rings in Time
                  </Type>
                  <Type variant="detail" tone="muted">
                    Generational milestones etched along your family stem
                  </Type>
                </View>
                <ActionLink
                  href="/timeline"
                  label="Full timeline →"
                  variant="quiet"
                />
              </View>

              {events.length ? (
                <View style={{ gap: 4, paddingTop: 4 }}>
                  {events.map((event, index) => (
                    <View
                      key={event.id}
                      style={{ flexDirection: 'row', gap: 14, minHeight: 54 }}
                    >
                      <Type
                        variant="label"
                        tone="accent"
                        style={{ width: 88, paddingTop: 2 }}
                      >
                        {event.date}
                      </Type>
                      <View style={{ alignItems: 'center', width: 18 }}>
                        <Svg width={18} height={18} viewBox="0 0 18 18">
                          <Circle
                            cx={9}
                            cy={9}
                            r={7}
                            fill={c.surface}
                            stroke={b.sapGold}
                            strokeWidth={2}
                          />
                          <Circle cx={9} cy={9} r={3} fill={c.primary} />
                        </Svg>
                        {index < events.length - 1 && (
                          <View
                            style={{
                              flex: 1,
                              width: 2,
                              backgroundColor: b.barkLight,
                              opacity: 0.45,
                            }}
                          />
                        )}
                      </View>
                      <View style={{ flex: 1, paddingBottom: 14 }}>
                        <Type style={{ fontWeight: '500' }}>{event.title}</Type>
                      </View>
                    </View>
                  ))}
                </View>
              ) : (
                <Type tone="muted">
                  Record births, marriages, and migrations to grow your family
                  chronicle.
                </Type>
              )}
            </View>
          </View>

          {/* Right Column: Heirloom Memory Mat, Canopy Relatives, Cloth-Bound Book */}
          <View
            style={{ flex: desktop ? 0.95 : undefined, minWidth: 0, gap: 22 }}
          >
            {/* Heirloom Memory Photograph Mat */}
            <View
              style={{
                backgroundColor: c.surface,
                borderRadius: theme.borders.card,
                borderWidth: 1,
                borderColor: c.border,
                padding: tablet ? 20 : 16,
                gap: 12,
                ...theme.shadows.card,
              }}
            >
              <View
                style={{
                  flexDirection: 'row',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                }}
              >
                <Type
                  variant="display"
                  accessibilityRole="header"
                  style={{ fontSize: 26, lineHeight: 32 }}
                >
                  Heirloom Memory
                </Type>
                <ActionLink
                  href="/family-archive"
                  label="Open archive →"
                  variant="quiet"
                />
              </View>

              {photo.data ? (
                <Link
                  href={{
                    pathname: '/family-archive/[itemId]',
                    params: { itemId: photo.data.item.id },
                  }}
                  asChild
                >
                  <LinkPressable
                    accessibilityRole="link"
                    accessibilityLabel={`Open archive item ${photo.data.item.title}`}
                    onFocus={() => setFocusedLink('archive')}
                    onBlur={() => setFocusedLink('')}
                    style={{
                      padding: 10,
                      borderRadius: 16,
                      backgroundColor: c.background,
                      borderWidth: 1,
                      borderColor: c.border,
                      gap: 10,
                      outlineStyle:
                        focusedLink === 'archive' ? 'solid' : undefined,
                      outlineWidth: 2,
                      outlineColor: c.focus,
                    }}
                  >
                    <Image
                      source={{ uri: photo.data.url }}
                      style={{
                        width: '100%',
                        height: desktop ? 290 : 230,
                        borderRadius: 10,
                        backgroundColor: c.subtle,
                      }}
                      resizeMode="cover"
                    />
                    <View style={{ paddingHorizontal: 4, gap: 4 }}>
                      <Type
                        variant="heading"
                        style={{ fontSize: 22, lineHeight: 28 }}
                      >
                        {photo.data.item.title}
                      </Type>
                      {photo.data.item.description && (
                        <Type tone="muted" numberOfLines={2}>
                          {photo.data.item.description}
                        </Type>
                      )}
                    </View>
                  </LinkPressable>
                </Link>
              ) : (
                <View
                  style={{
                    backgroundColor: b.canopySky,
                    borderRadius: 16,
                    borderWidth: 1,
                    borderColor: c.border,
                    padding: 22,
                    gap: 10,
                    minHeight: 168,
                    justifyContent: 'center',
                  }}
                >
                  <Svg width={42} height={32} viewBox="0 0 42 32" aria-hidden>
                    <Path
                      d="M4 26 C 14 18, 24 12, 38 6"
                      stroke={b.barkMid}
                      strokeWidth={2.4}
                      strokeLinecap="round"
                      fill="none"
                    />
                    <Path
                      d="M22 14 C 18 6, 23 1, 31 3 C 32 10, 27 14, 22 14 Z"
                      fill={b.leafMid}
                    />
                    <Path
                      d="M12 21 C 7 15, 10 9, 17 10 C 19 16, 16 20, 12 21 Z"
                      fill={b.sapGold}
                    />
                  </Svg>
                  <Type variant="heading">
                    Keep photographs & letters alive
                  </Type>
                  <Type tone="muted">
                    Pair portraits, handwritten tree pages, and scanned letters
                    directly with the relatives in your branches.
                  </Type>
                  {(!connected || data.data?.canEdit) && (
                    <ActionLink
                      href="/family-archive/upload"
                      icon="upload"
                      label="Upload a memory"
                      variant="secondary"
                      compact
                    />
                  )}
                </View>
              )}
              {photo.error && (
                <ErrorState message={photo.error} onRetry={photo.reload} />
              )}
            </View>

            {/* Relatives in Your Canopy */}
            <View
              style={{
                backgroundColor: c.surface,
                borderRadius: theme.borders.card,
                borderWidth: 1,
                borderColor: c.border,
                padding: tablet ? 20 : 16,
                gap: 10,
                ...theme.shadows.card,
              }}
            >
              <Type variant="heading" accessibilityRole="header">
                Branches & Relatives
              </Type>
              <View style={{ gap: 6 }}>
                {people.slice(0, 5).map((person) => (
                  <Link
                    key={person.id}
                    href={{
                      pathname: '/family-tree/[personId]',
                      params: { personId: person.id },
                    }}
                    asChild
                  >
                    <LinkPressable
                      accessibilityRole="link"
                      onFocus={() => setFocusedLink(person.id)}
                      onBlur={() => setFocusedLink('')}
                      style={{
                        outlineStyle:
                          focusedLink === person.id ? 'solid' : undefined,
                        outlineWidth: 2,
                        outlineColor: c.focus,
                        minHeight: 48,
                        paddingHorizontal: 12,
                        paddingVertical: 7,
                        borderRadius: 999,
                        backgroundColor: c.background,
                        borderWidth: 1,
                        borderColor: c.border,
                        flexDirection: 'row',
                        alignItems: 'center',
                      }}
                    >
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: 12,
                          width: '100%',
                        }}
                      >
                        <View
                          style={{
                            width: 32,
                            height: 32,
                            borderRadius: 16,
                            backgroundColor: b.leafTint,
                            borderWidth: 1,
                            borderColor: b.sapGold,
                            alignItems: 'center',
                            justifyContent: 'center',
                          }}
                        >
                          <Type
                            variant="label"
                            style={{
                              color: c.primary,
                              fontFamily: theme.typography.heading.fontFamily,
                            }}
                          >
                            {person.name.trim().charAt(0).toLocaleUpperCase()}
                          </Type>
                        </View>
                        <View style={{ flex: 1, minWidth: 0 }}>
                          <Type
                            numberOfLines={1}
                            style={{
                              fontFamily: theme.typography.heading.fontFamily,
                              fontWeight: '600',
                            }}
                          >
                            {person.name}
                          </Type>
                          {Boolean(person.lifespan) && (
                            <Type variant="detail" tone="muted">
                              {person.lifespan}
                            </Type>
                          )}
                        </View>
                        <Type tone="accent">→</Type>
                      </View>
                    </LinkPressable>
                  </Link>
                ))}
                {!people.length && (
                  <Type tone="muted">Relatives you add will appear here.</Type>
                )}
              </View>
            </View>

            {/* Cloth-Bound Family Chronicle Callout */}
            <View
              style={{
                backgroundColor: theme.brand.forest,
                borderRadius: theme.borders.card,
                borderLeftWidth: 6,
                borderLeftColor: b.sapGold,
                padding: 22,
                gap: 12,
                ...theme.shadows.card,
              }}
            >
              <Type
                variant="label"
                style={{
                  color: b.sapGold,
                  letterSpacing: 1.5,
                  fontSize: 11.5,
                }}
              >
                HEIRLOOM EDITION
              </Type>
              <Type
                variant="heading"
                accessibilityRole="header"
                style={{ color: '#FFFFFF', fontSize: 23, lineHeight: 29 }}
              >
                Bind your tree into a Family Book
              </Type>
              <Type
                style={{ color: 'rgba(247, 243, 234, 0.84)', fontSize: 14.5 }}
              >
                Weave biographies, branch lineages, and historical milestones
                into a printable heirloom volume.
              </Type>
              <View
                style={{
                  flexDirection: 'row',
                  flexWrap: 'wrap',
                  gap: 8,
                  paddingTop: 4,
                }}
              >
                <ActionLink
                  href="/my-books/create"
                  icon="book"
                  label="Create family book"
                  variant="hero"
                  compact
                />
                {connected && (
                  <>
                    <ActionLink
                      href="/collaboration"
                      label="Collaboration"
                      variant="hero"
                      compact
                    />
                    <ActionLink
                      href="/invitations"
                      label="Invite relatives"
                      variant="hero"
                      compact
                    />
                  </>
                )}
              </View>
            </View>
          </View>
        </View>
      )}
    </Screen>
  );
}

function TreePreview({
  people,
  connections,
  treeName,
}: {
  people: TreePerson[];
  connections: readonly Connection[];
  treeName?: string;
}) {
  const { theme } = useTheme();
  const reduced = useReducedMotion();
  const [width, setWidth] = useState(0);
  const [selected, setSelected] = useState<string>();
  const [transform, setTransform] = useState<TreeTransform>({
    x: 0,
    y: 0,
    scale: 0.85,
  });
  const currentRef = useRef(transform);
  currentRef.current = transform;

  const preview = useMemo(() => {
    const neighbors = new Map<string, string[]>();
    for (const connection of connections) {
      const [a, b] = endpoints(connection);
      neighbors.set(a, [...(neighbors.get(a) ?? []), b]);
      neighbors.set(b, [...(neighbors.get(b) ?? []), a]);
    }
    const available = new Map(people.map((person) => [person.id, person]));
    const start =
      people.find((person) => (neighbors.get(person.id)?.length ?? 0) >= 2) ??
      people.find((person) => neighbors.has(person.id)) ??
      people[0];
    const queue = start ? [start.id] : [];
    const visited = new Set<string>();
    const subset: TreePerson[] = [];
    for (let i = 0; i < queue.length && subset.length < 10; i++) {
      const id = queue[i];
      if (visited.has(id)) continue;
      visited.add(id);
      const person = available.get(id);
      if (!person) continue;
      subset.push(person);
      queue.push(...(neighbors.get(id) ?? []));
    }
    if (subset.length < 6) {
      for (const person of people) {
        if (subset.length === 10) break;
        if (!visited.has(person.id)) subset.push(person);
      }
    }
    const index = indexTree(subset, connections);
    return layoutTree(index, new Set(subset.map((person) => person.id)));
  }, [people, connections]);

  const height = 370;
  const frameRef = useRef<number | null>(null);

  const stopPreviewAnimation = useCallback(() => {
    if (frameRef.current !== null) {
      cancelAnimationFrame(frameRef.current);
      frameRef.current = null;
    }
  }, []);

  useEffect(() => () => stopPreviewAnimation(), [stopPreviewAnimation]);

  const fitPreview = useCallback(() => {
    if (!width) return;
    stopPreviewAnimation();
    const scale = Math.min(
      0.92,
      Math.max(
        0.28,
        Math.min((width - 28) / preview.width, (height - 28) / preview.height),
      ),
    );
    const target = centerOn(
      { x: 0, y: 0, scale },
      { width, height },
      { x: preview.width / 2, y: preview.height / 2 },
    );
    if (reduced) {
      setTransform(target);
      return;
    }
    const start = currentRef.current;
    const startedAt = Date.now();
    const step = () => {
      const p = Math.min(1, (Date.now() - startedAt) / 320);
      const e = 1 - (1 - p) ** 3;
      setTransform({
        x: start.x + (target.x - start.x) * e,
        y: start.y + (target.y - start.y) * e,
        scale: start.scale + (target.scale - start.scale) * e,
      });
      if (p < 1) {
        frameRef.current = requestAnimationFrame(step);
      } else {
        frameRef.current = null;
      }
    };
    frameRef.current = requestAnimationFrame(step);
  }, [height, preview, reduced, stopPreviewAnimation, width]);

  useEffect(() => {
    if (!width) return;
    stopPreviewAnimation();
    const scale = Math.min(
      0.92,
      Math.max(
        0.28,
        Math.min((width - 28) / preview.width, (height - 28) / preview.height),
      ),
    );
    setTransform(
      centerOn(
        { x: 0, y: 0, scale },
        { width, height },
        { x: preview.width / 2, y: preview.height / 2 },
      ),
    );
  }, [width, preview, stopPreviewAnimation]);

  return (
    <View style={{ gap: 10 }}>
      <View
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        style={{
          width: '100%',
          height,
          borderRadius: 18,
          overflow: 'hidden',
          borderWidth: 1,
          borderColor: theme.colors.border,
          position: 'relative',
        }}
      >
        {width > 0 && (
          <TreeCanvas
            layout={preview}
            viewport={{ width, height }}
            transform={transform}
            selected={selected}
            collapsed={new Set()}
            treeName={treeName}
            onSelect={setSelected}
            onChange={(next) => {
              stopPreviewAnimation();
              setTransform(next);
            }}
          />
        )}
        <View
          style={{
            position: 'absolute',
            right: 10,
            bottom: 10,
            flexDirection: 'row',
            gap: 4,
            padding: 4,
            borderRadius: 999,
            backgroundColor: theme.botanical.glass,
            borderWidth: 1,
            borderColor: theme.colors.border,
          }}
        >
          <Button
            label="−"
            accessibilityLabel="Zoom out"
            variant="quiet"
            compact
            onPress={() => {
              stopPreviewAnimation();
              setTransform((current) =>
                zoomAt(current, 0.8, { x: width / 2, y: height / 2 }),
              );
            }}
          />
          <Button
            label="Fit"
            accessibilityLabel="Reset tree preview"
            variant="quiet"
            compact
            onPress={fitPreview}
          />
          <Button
            label="+"
            accessibilityLabel="Zoom in"
            variant="quiet"
            compact
            onPress={() => {
              stopPreviewAnimation();
              setTransform((current) =>
                zoomAt(current, 1.25, { x: width / 2, y: height / 2 }),
              );
            }}
          />
        </View>
      </View>
      <Type variant="detail" tone="muted">
        {people.length > 10
          ? 'Interactive bough preview — drag, zoom, or tap a relative medallion, then open the full tree to explore every branch.'
          : 'Drag, zoom, or tap any relative medallion to trace their living branches.'}
      </Type>
    </View>
  );
}
