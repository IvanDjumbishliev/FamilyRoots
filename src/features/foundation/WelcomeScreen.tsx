import { Link } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Image, View } from 'react-native';

import { ActionLink } from '@/components/ActionLink';
import { Button } from '@/components/Button';
import { ErrorState } from '@/components/ErrorState';
import { LinkPressable } from '@/components/LinkPressable';
import { endpoints } from '@/features/relationships/relationshipGraph';
import { LoadingState } from '@/components/LoadingState';
import { Screen } from '@/components/Screen';
import { Type } from '@/components/Type';
import { useArchive } from '@/features/archive/useArchive';
import { useAuth } from '@/features/auth/AuthProvider';
import { summarizeFamily } from '@/features/family/familySummary';
import { useFamily } from '@/features/family/useFamily';
import { usePeopleQuery } from '@/features/people/usePeople';
import { useTimeline } from '@/features/timeline/useTimeline';
import { demoTree } from '@/features/tree/demoTree';
import { TreeCanvas } from '@/features/tree/TreeCanvas';
import {
  centerOn,
  indexTree,
  layoutTree,
  zoomAt,
  type TreePerson,
  type TreeTransform,
} from '@/features/tree/treeLayout';
import type { Connection } from '@/features/relationships/relationshipGraph';
import { useLayout } from '@/hooks/useLayout';
import { useTheme } from '@/hooks/useTheme';

export function WelcomeScreen() {
  const { theme } = useTheme();
  const [focusedLink, setFocusedLink] = useState('');
  const { desktop } = useLayout();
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
  return (
    <Screen>
      <View
        style={{
          gap: 14,
          paddingBottom: 8,
          borderBottomWidth: 1,
          borderColor: c.border,
        }}
      >
        <Type
          variant="label"
          tone="accent"
          style={{ letterSpacing: 1.5, fontSize: 12 }}
        >
          {connected ? 'YOUR FAMILY ARCHIVE' : 'DEMONSTRATION FAMILY'}
        </Type>
        <View
          style={{
            flexDirection: desktop ? 'row' : 'column',
            justifyContent: 'space-between',
            gap: 16,
            alignItems: desktop ? 'flex-end' : 'flex-start',
          }}
        >
          <View style={{ flex: desktop ? 1 : undefined, gap: 8 }}>
            <Type
              variant="display"
              accessibilityRole="header"
              aria-level={1}
              style={{
                fontSize: desktop ? 52 : 38,
                lineHeight: desktop ? 59 : 45,
              }}
            >
              {connected
                ? account?.treeName || 'Family history'
                : snapshot.familyName}
            </Type>
            <Type tone="muted">
              {connected
                ? 'The people, places and moments that connect your family.'
                : 'Explore a fictional family and see how your own history can grow.'}
            </Type>
          </View>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {(!connected || data.data?.canEdit) && (
              <ActionLink href="/family-tree/add" label="Add a person" />
            )}
            {(!connected || data.data?.canEdit) && (
              <ActionLink
                href="/family-archive/upload"
                label="Add a memory"
                variant="secondary"
              />
            )}
          </View>
        </View>
      </View>

      {connected && data.error && (
        <ErrorState message={data.error} onRetry={data.reload} />
      )}
      {connected && !data.data && !data.error && (
        <LoadingState label="Loading your family history…" />
      )}

      {(!connected || data.data) && (
        <View
          accessibilityLabel={`${people.length} people, ${connections.length} relationships, and ${allEvents.length} family moments`}
          style={{
            flexDirection: 'row',
            borderTopWidth: 1,
            borderBottomWidth: 1,
            borderColor: c.border,
            paddingVertical: 13,
            gap: 18,
          }}
        >
          {[
            { count: people.length, label: 'people' },
            { count: connections.length, label: 'connections' },
            { count: allEvents.length, label: 'family moments' },
          ].map((item) => (
            <View key={item.label} style={{ flex: 1, gap: 1 }}>
              <Type variant="display" style={{ fontSize: 24, lineHeight: 29 }}>
                {item.count}
              </Type>
              <Type variant="detail" tone="muted">
                {item.label}
              </Type>
            </View>
          ))}
        </View>
      )}

      {(!connected || data.data) && (
        <View
          style={{
            flexDirection: desktop ? 'row' : 'column',
            gap: desktop ? 32 : 28,
          }}
        >
          <View
            style={{ flex: desktop ? 1.15 : undefined, minWidth: 0, gap: 18 }}
          >
            <View
              style={{
                flexDirection: 'row',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: 8,
              }}
            >
              <View style={{ flex: 1, gap: 3 }}>
                <Type
                  variant="display"
                  accessibilityRole="header"
                  style={{ fontSize: 29, lineHeight: 36 }}
                >
                  Your family tree
                </Type>
                <Type variant="detail" tone="muted">
                  {people.length} {people.length === 1 ? 'person' : 'people'} ·{' '}
                  {connected ? 'Connected tree' : 'Sample tree'}
                </Type>
              </View>
              <ActionLink
                href="/family-tree"
                label="Open tree →"
                variant="quiet"
              />
            </View>
            {people.length ? (
              <TreePreview people={people} connections={connections} />
            ) : (
              <View style={{ backgroundColor: c.subtle, padding: 24, gap: 12 }}>
                <Type variant="heading">
                  Every family story starts somewhere.
                </Type>
                <Type tone="muted">
                  Add someone you know or import a handwritten tree.
                </Type>
                <ActionLink
                  href="/family-tree"
                  label="Start your tree"
                  variant="secondary"
                />
              </View>
            )}

            <View style={{ gap: 12, paddingTop: 10 }}>
              <View
                style={{
                  flexDirection: 'row',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                }}
              >
                <Type
                  variant="display"
                  accessibilityRole="header"
                  style={{ fontSize: 29, lineHeight: 36 }}
                >
                  Family timeline
                </Type>
                <ActionLink
                  href="/timeline"
                  label="View timeline →"
                  variant="quiet"
                />
              </View>
              {events.length ? (
                events.map((event) => (
                  <View
                    key={event.id}
                    style={{ flexDirection: 'row', gap: 16, minHeight: 52 }}
                  >
                    <Type variant="label" tone="accent" style={{ width: 90 }}>
                      {event.date}
                    </Type>
                    <View
                      style={{
                        borderLeftWidth: 2,
                        borderColor: c.primary,
                        paddingLeft: 18,
                        paddingBottom: 14,
                        flex: 1,
                      }}
                    >
                      <Type>{event.title}</Type>
                    </View>
                  </View>
                ))
              ) : (
                <Type tone="muted">
                  Add an event to begin your family timeline.
                </Type>
              )}
            </View>
          </View>

          <View style={{ flex: desktop ? 1 : undefined, minWidth: 0, gap: 24 }}>
            <View style={{ gap: 12 }}>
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
                  style={{ fontSize: 29, lineHeight: 36 }}
                >
                  A family memory
                </Type>
                <ActionLink
                  href="/family-archive"
                  label="View all →"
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
                      gap: 8,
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
                        height: desktop ? 340 : 260,
                        backgroundColor: c.subtle,
                      }}
                      resizeMode="cover"
                    />
                    <Type
                      variant="display"
                      style={{ fontSize: 28, lineHeight: 34 }}
                    >
                      {photo.data.item.title}
                    </Type>
                    {photo.data.item.description && (
                      <Type tone="muted" numberOfLines={2}>
                        {photo.data.item.description}
                      </Type>
                    )}
                  </LinkPressable>
                </Link>
              ) : (
                <View
                  style={{
                    backgroundColor: c.subtle,
                    padding: 24,
                    gap: 10,
                    minHeight: 160,
                    justifyContent: 'center',
                  }}
                >
                  <Type variant="heading">A place for your memories</Type>
                  <Type tone="muted">
                    Keep photographs, documents and the stories behind them
                    together.
                  </Type>
                  {(!connected || data.data?.canEdit) && (
                    <ActionLink
                      href="/family-archive/upload"
                      label="Add a memory →"
                      variant="quiet"
                    />
                  )}
                </View>
              )}
              {photo.error && (
                <ErrorState message={photo.error} onRetry={photo.reload} />
              )}
            </View>

            <View
              style={{
                borderTopWidth: 1,
                borderColor: c.border,
                paddingTop: 20,
                gap: 8,
              }}
            >
              <Type variant="heading" accessibilityRole="header">
                People in your story
              </Type>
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
                      minHeight: 44,
                      flexDirection: 'row',
                      alignItems: 'center',
                      borderBottomWidth: 1,
                      borderColor: c.border,
                      gap: 12,
                    }}
                  >
                    <Type
                      tone="accent"
                      style={{ width: 28, textAlign: 'center' }}
                    >
                      {person.name.charAt(0)}
                    </Type>
                    <Type style={{ flex: 1 }}>{person.name}</Type>
                    <Type tone="muted">→</Type>
                  </LinkPressable>
                </Link>
              ))}
              {!people.length && (
                <Type tone="muted">People you add will appear here.</Type>
              )}
            </View>

            <View
              style={{
                borderTopWidth: 1,
                borderColor: c.border,
                paddingTop: 20,
                gap: 8,
              }}
            >
              <Type variant="heading" accessibilityRole="header">
                Continue your story
              </Type>
              <ActionLink
                href="/my-books/create"
                label="Create a family book →"
                variant="quiet"
              />
              {connected && (
                <>
                  <ActionLink
                    href="/collaboration"
                    label="Family collaboration →"
                    variant="quiet"
                  />
                  <ActionLink
                    href="/invitations"
                    label="Tree invitations →"
                    variant="quiet"
                  />
                  <ActionLink
                    href="/settings"
                    label="Connected family trees →"
                    variant="quiet"
                  />
                </>
              )}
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
}: {
  people: TreePerson[];
  connections: readonly Connection[];
}) {
  const [width, setWidth] = useState(0);
  const [selected, setSelected] = useState<string>();
  const [transform, setTransform] = useState<TreeTransform>({
    x: 0,
    y: 0,
    scale: 1,
  });
  const preview = useMemo(() => {
    const neighbors = new Map<string, string[]>();
    for (const connection of connections) {
      const [a, b] = endpoints(connection);
      neighbors.set(a, [...(neighbors.get(a) ?? []), b]);
      neighbors.set(b, [...(neighbors.get(b) ?? []), a]);
    }
    const available = new Map(people.map((person) => [person.id, person]));
    const start =
      people.find((person) => neighbors.has(person.id)) ?? people[0];
    const queue = start ? [start.id] : [];
    const visited = new Set<string>();
    const subset: TreePerson[] = [];
    for (let i = 0; i < queue.length && subset.length < 18; i++) {
      const id = queue[i];
      if (visited.has(id)) continue;
      visited.add(id);
      const person = available.get(id);
      if (!person) continue;
      subset.push(person);
      queue.push(...(neighbors.get(id) ?? []));
    }
    if (subset.length < 18) {
      for (const person of people) {
        if (subset.length === 18) break;
        if (!visited.has(person.id)) subset.push(person);
      }
    }
    const index = indexTree(subset, connections);
    return layoutTree(index, new Set(subset.map((person) => person.id)));
  }, [people, connections]);
  const height = 300;
  useEffect(() => {
    if (!width) return;
    const scale = Math.min(
      1,
      Math.max(
        0.65,
        Math.min((width - 32) / preview.width, (height - 32) / preview.height),
      ),
    );
    setTransform(
      centerOn(
        { x: 0, y: 0, scale },
        { width, height },
        { x: preview.width / 2, y: preview.height / 2 },
      ),
    );
  }, [width, preview]);
  return (
    <View style={{ gap: 8 }}>
      <View
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        style={{ width: '100%', height }}
      >
        {width > 0 && (
          <TreeCanvas
            layout={preview}
            viewport={{ width, height }}
            transform={transform}
            selected={selected}
            collapsed={new Set()}
            onSelect={setSelected}
            onChange={setTransform}
          />
        )}
      </View>
      <View
        style={{
          flexDirection: 'row',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: 4,
        }}
      >
        <Type variant="detail" tone="muted" style={{ flex: 1, minWidth: 170 }}>
          {people.length > 18
            ? 'Showing part of the tree. Open it to see everyone.'
            : 'Drag to explore the tree.'}
        </Type>
        <Button
          label="−"
          accessibilityLabel="Zoom out"
          variant="secondary"
          onPress={() =>
            setTransform((current) =>
              zoomAt(current, 0.8, { x: width / 2, y: height / 2 }),
            )
          }
        />
        <Button
          label="+"
          accessibilityLabel="Zoom in"
          variant="secondary"
          onPress={() =>
            setTransform((current) =>
              zoomAt(current, 1.25, { x: width / 2, y: height / 2 }),
            )
          }
        />
      </View>
    </View>
  );
}
