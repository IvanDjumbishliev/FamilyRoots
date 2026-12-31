import { useCallback, useMemo, useState } from 'react';
import { Platform, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { ActionLink } from '@/components/ActionLink';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { ErrorState } from '@/components/ErrorState';
import { LoadingState } from '@/components/LoadingState';
import { Screen } from '@/components/Screen';
import { State } from '@/components/State';
import { TextField } from '@/components/TextField';
import { Type } from '@/components/Type';
import { ArchivePicker } from '@/features/archive/ArchivePicker';
import { HeirloomHeading } from '@/features/foundation/FamilyIllustration';
import { Choices } from '@/features/people/Choices';
import { usePeopleQuery } from '@/features/people/usePeople';
import { indexTree, visiblePeople } from '@/features/tree/treeLayout';
import { useTheme } from '@/hooks/useTheme';
import type { TimelineRepository } from '@/services/timelineRepository';

import {
  eventDateLabel,
  eventTypes,
  filterTimeline,
  parseYearFilter,
  timelineForBook,
  type EventType,
  type TimelineEvent,
} from './timelineModel';

const grouping = [
  { value: 'decade', label: 'Decades' },
  { value: 'century', label: 'Centuries' },
] as const;
const typeChoices = [
  { value: 'all', label: 'All events' },
  ...eventTypes,
] as const;

export function ConnectedTimeline({
  repository,
  initialTree,
}: {
  repository: TimelineRepository;
  initialTree: string;
}) {
  const trees = usePeopleQuery(repository.trees);
  const [tree, setTree] = useState(initialTree);
  const read = useCallback(() => repository.read(tree), [repository, tree]);
  const result = usePeopleQuery(read);

  return (
    <Screen>
      <HeirloomHeading
        title="Family History Timeline"
        description={result.data?.name}
        action={
          result.data?.canEdit && !result.error ? (
            <ActionLink
              href={{ pathname: '/timeline/add', params: { treeId: tree } }}
              label="Add event"
              icon="add"
            />
          ) : undefined
        }
      />
      {trees.error && (
        <ErrorState message={trees.error} onRetry={trees.reload} />
      )}
      {(trees.data?.length ?? 0) > 1 && (
        <Choices
          label="Family tree"
          choices={
            trees.data?.map(({ id, name }) => ({ value: id, label: name })) ??
            []
          }
          value={tree}
          onChange={setTree}
        />
      )}
      {result.error ? (
        <ErrorState message={result.error} onRetry={result.reload} />
      ) : !result.data ? (
        <LoadingState label="Loading timeline…" />
      ) : (
        <TimelineContent key={tree} data={result.data} />
      )}
    </Screen>
  );
}

type ReadResult = Awaited<ReturnType<TimelineRepository['read']>>;

function TimelineContent({ data }: { data: ReadResult }) {
  const { theme } = useTheme();
  const [type, setType] = useState<'all' | EventType>('all');
  const [unit, setUnit] = useState<'decade' | 'century'>('decade');
  const [person, setPerson] = useState('');
  const [branch, setBranch] = useState('');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [showUndated, setShowUndated] = useState<boolean>();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [limit, setLimit] = useState(40);
  const years = parseYearFilter(from, to);
  const includeUndated = showUndated ?? (!from.trim() && !to.trim());
  const people = useMemo(
    () =>
      data.people.map((record) => ({
        id: record.id,
        label: record.display_name,
      })),
    [data.people],
  );
  const branchMembers = useMemo(() => {
    if (!branch) return;
    const tree = indexTree(
      data.people.map((record) => ({
        id: record.id,
        name: record.display_name,
        aliases: record.alternative_names,
      })),
      data.connections,
    );
    return visiblePeople(tree, 'descendants', branch, new Set());
  }, [branch, data.connections, data.people]);
  const shown = filterTimeline(data.events, {
    type: type === 'all' ? undefined : type,
    person: person || undefined,
    branch: branchMembers,
    from: years.from,
    to: years.to,
    includeUndated,
  });

  return (
    <>
      <Card style={{ padding: theme.spacing.md }}>
        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            alignItems: 'flex-end',
            gap: theme.spacing.md,
          }}
        >
          <Choices
            label="Group by"
            choices={grouping}
            value={unit}
            onChange={setUnit}
          />
          <Button
            label={filtersOpen ? 'Hide filters' : 'Show filters'}
            variant="secondary"
            aria-expanded={filtersOpen}
            onPress={() => setFiltersOpen(!filtersOpen)}
          />
        </View>
        {filtersOpen && (
          <>
            <Choices
              label="Event type"
              choices={typeChoices}
              value={type}
              onChange={setType}
            />
            <ArchivePicker
              label="Filter by person"
              options={people}
              selected={person ? [person] : []}
              onToggle={(id) => setPerson(person === id ? '' : id)}
            />
            <ArchivePicker
              label="Filter by family branch"
              options={people}
              selected={branch ? [branch] : []}
              onToggle={(id) => setBranch(branch === id ? '' : id)}
            />
            <Type variant="detail" tone="muted">
              A branch includes the selected person and descendants linked in
              the tree.
            </Type>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
              <View style={{ flexGrow: 1, flexBasis: 120 }}>
                <TextField
                  label="From year"
                  value={from}
                  onChangeText={setFrom}
                  inputMode="numeric"
                  maxLength={4}
                />
              </View>
              <View style={{ flexGrow: 1, flexBasis: 120 }}>
                <TextField
                  label="Through year"
                  value={to}
                  onChangeText={setTo}
                  inputMode="numeric"
                  maxLength={4}
                />
              </View>
            </View>
            <Button
              label="Include unknown dates"
              variant="secondary"
              accessibilityRole="checkbox"
              aria-checked={includeUndated}
              accessibilityState={{ checked: includeUndated }}
              selected={includeUndated}
              onPress={() => setShowUndated(!includeUndated)}
            />
          </>
        )}
      </Card>
      {years.error ? (
        <Type tone="danger" accessibilityRole="alert">
          {years.error}
        </Type>
      ) : shown.length ? (
        <>
          <TimelineEntries
            events={shown}
            unit={unit}
            linkEvents
            limit={limit}
          />
          {(shown.filter((event) => event.kind === 'family').length > limit ||
            shown.filter((event) => event.kind === 'context').length >
              limit) && (
            <Button
              label="Show more events"
              variant="secondary"
              onPress={() => setLimit((previous) => previous + 40)}
            />
          )}
        </>
      ) : (
        <Card>
          <State
            kind="empty"
            title={
              data.events.length
                ? 'No matching events'
                : 'No timeline events yet'
            }
            message={
              data.events.length
                ? 'Try changing the person, branch, event type, or years.'
                : 'Add a family milestone or a note about the historical context.'
            }
          />
        </Card>
      )}
    </>
  );
}

export function TimelineEntries({
  events,
  unit,
  linkEvents,
  limit = 40,
}: {
  events: readonly TimelineEvent[];
  unit: 'decade' | 'century';
  linkEvents?: boolean;
  limit?: number;
}) {
  const { theme } = useTheme();
  const { family, historicalContext } = timelineForBook(events, unit);
  return (
    <>
      {[
        { title: 'Family events', groups: family },
        { title: 'Historical context', groups: historicalContext },
      ]
        .filter(({ groups }) => groups.length)
        .map(({ title, groups }) => {
          let remaining = limit;
          return (
            <View key={title} style={{ gap: theme.spacing.md }}>
              <Type variant="heading" accessibilityRole="header">
                {title}
              </Type>
              <View style={{ position: 'relative', gap: theme.spacing.lg }}>
                <View
                  pointerEvents="none"
                  style={{
                    position: 'absolute',
                    top: 28,
                    bottom: 0,
                    left: 27,
                    borderLeftWidth: theme.borders.width,
                    borderColor: theme.colors.primary,
                    opacity: 0.6,
                  }}
                />
                {groups.flatMap(({ period, entries }) => {
                  if (!remaining) return [];
                  const subset = entries.slice(0, remaining);
                  remaining -= subset.length;
                  return [
                    <View key={period} style={{ gap: theme.spacing.sm }}>
                      <View
                        style={{
                          flexDirection: 'row',
                          alignItems: 'center',
                          gap: theme.spacing.sm,
                        }}
                      >
                        <GrowthRings />
                        <Type
                          variant="display"
                          accessibilityRole="header"
                          style={{
                            fontSize: theme.typography.heading.fontSize,
                            lineHeight: theme.typography.heading.lineHeight,
                            flexShrink: 1,
                          }}
                        >
                          {period}
                        </Type>
                      </View>
                      {subset.map((event) => (
                        <TimelineMilestone
                          key={event.id}
                          event={event}
                          linkEvents={linkEvents}
                        />
                      ))}
                    </View>,
                  ];
                })}
              </View>
            </View>
          );
        })}
    </>
  );
}

function GrowthRings() {
  const { theme } = useTheme();
  return (
    <Svg
      viewBox="0 0 56 56"
      width={56}
      height={56}
      aria-hidden
      accessible={Platform.OS === 'web' ? undefined : false}
    >
      <Path
        d="M27 1C40 1 54 11 55 27C57 42 46 53 31 55C16 57 4 48 2 34C-2 17 10 2 27 1Z"
        fill={theme.colors.subtle}
        stroke={theme.colors.primary}
      />
      <Path
        d="M29 6C40 6 49 15 50 27C51 40 43 48 31 50C18 51 9 44 7 32C5 20 15 7 29 6ZM28 12C38 11 44 20 45 29C46 37 39 44 30 45C21 46 15 40 13 32C11 24 20 13 28 12ZM30 18C36 17 40 23 39 29C39 36 34 39 28 39C22 39 19 34 19 29C19 24 25 19 30 18ZM29 24C34 23 36 30 32 33C27 36 23 33 25 28Z"
        stroke={theme.colors.accent}
        fill="none"
        opacity={0.78}
      />
    </Svg>
  );
}

function TimelineMilestone({
  event,
  linkEvents,
}: {
  event: TimelineEvent;
  linkEvents?: boolean;
}) {
  const { theme } = useTheme();
  const [hovered, setHovered] = useState(false);
  return (
    <View
      style={{
        flexDirection: 'row',
        alignItems: 'flex-start',
        gap: theme.spacing.sm,
      }}
    >
      <View
        pointerEvents="none"
        style={{
          width: 56,
          alignItems: 'center',
          paddingTop: theme.spacing.sm,
        }}
      >
        <Svg
          viewBox="0 0 20 20"
          width={20}
          height={20}
          aria-hidden
          accessible={Platform.OS === 'web' ? undefined : false}
        >
          <Path
            d="M4 16C1 8 8 3 18 2C19 12 13 18 4 16Z"
            fill={theme.colors.primary}
          />
          <Path d="M4 16L13 7" stroke={theme.colors.onPrimary} fill="none" />
        </Svg>
      </View>
      <View
        onPointerEnter={linkEvents ? () => setHovered(true) : undefined}
        onPointerLeave={linkEvents ? () => setHovered(false) : undefined}
        style={{
          flex: 1,
          minWidth: 0,
          padding: theme.spacing.sm,
          gap: theme.spacing.xs,
          borderRadius: theme.borders.control,
          backgroundColor:
            hovered && linkEvents ? theme.colors.subtle : undefined,
        }}
      >
        <Type variant="detail" tone="accent">
          {eventDateLabel(event)}
        </Type>
        {linkEvents ? (
          <ActionLink
            href={{
              pathname: '/timeline/[eventId]',
              params: { eventId: event.id },
            }}
            label={event.title}
            variant="quiet"
          />
        ) : (
          <Type variant="label">{event.title}</Type>
        )}
        <Type variant="detail" tone="muted">
          {eventTypes.find((option) => option.value === event.type)?.label}
          {event.kind === 'family'
            ? ` · ${event.verification}`
            : ' · Context note'}
        </Type>
      </View>
    </View>
  );
}
