import { useCallback, useMemo, useState, type PropsWithChildren } from 'react';
import { Image, Platform, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';

import { ActionLink } from '@/components/ActionLink';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { ErrorState } from '@/components/ErrorState';
import { LoadingState } from '@/components/LoadingState';
import { Screen } from '@/components/Screen';
import { State } from '@/components/State';
import { TextField } from '@/components/TextField';
import { Type } from '@/components/Type';
import { HeirloomHeading } from '@/features/foundation/FamilyIllustration';
import { useLayout } from '@/hooks/useLayout';
import { useTheme } from '@/hooks/useTheme';
import { Choices } from '@/features/people/Choices';
import { formatHistoricalDate } from '@/features/people/personForm';
import { usePeopleQuery } from '@/features/people/usePeople';
import type { ArchiveRepository } from '@/services/archiveRepository';

import { ArchivePicker } from './ArchivePicker';

const kinds = [
  { value: 'all', label: 'All files' },
  { value: 'image', label: 'Photos' },
  { value: 'document', label: 'Documents' },
] as const;

export function ArchiveDirectory({
  repository,
  initialTree,
}: {
  repository: ArchiveRepository;
  initialTree: string;
}) {
  const { theme } = useTheme();
  const [filtersOpen, setFiltersOpen] = useState(false);
  const trees = usePeopleQuery(repository.trees);
  const [tree, setTree] = useState(initialTree);
  const read = useCallback(async () => {
    const [context, items] = await Promise.all([
      repository.context(tree),
      repository.items(tree),
    ]);
    return { context, items };
  }, [repository, tree]);
  const data = usePeopleQuery(read);
  const [search, setSearch] = useState('');
  const [kind, setKind] = useState<(typeof kinds)[number]['value']>('all');
  const [collection, setCollection] = useState('');
  const [person, setPerson] = useState('');
  const [event, setEvent] = useState('');
  const [limit, setLimit] = useState(18);
  const activeFilters = [kind !== 'all', collection, person, event].filter(
    Boolean,
  ).length;
  const query = search.trim().toLocaleLowerCase();
  const context = data.data?.context;
  const matching = useMemo(() => {
    const people = new Map(
      context?.people.map(({ id, display_name }) => [id, display_name]),
    );
    const events = new Map(context?.events.map(({ id, title }) => [id, title]));
    return (
      data.data?.items.filter(
        (item) =>
          (kind === 'all' ||
            item.mime_type.startsWith('image/') === (kind === 'image')) &&
          (!collection || item.collection === collection) &&
          (!person ||
            item.archive_item_people.some(
              (link) => link.person_id === person,
            )) &&
          (!event || item.event_id === event) &&
          (!query ||
            [
              item.title,
              item.file_name,
              item.description,
              item.location,
              item.collection,
              item.source_note,
              item.event_id && events.get(item.event_id),
              ...item.archive_item_people.map((link) =>
                people.get(link.person_id),
              ),
            ].some(
              (value) =>
                typeof value === 'string' &&
                value.toLocaleLowerCase().includes(query),
            )),
      ) ?? []
    );
  }, [collection, context, data.data, event, kind, person, query]);

  const paths = useMemo(
    () =>
      matching
        .slice(0, limit)
        .flatMap((item) => (item.thumbnail_path ? [item.thumbnail_path] : [])),
    [matching, limit],
  );
  const loadThumbs = useCallback(
    () => repository.thumbnails(paths),
    [repository, paths],
  );
  const thumbs = usePeopleQuery(loadThumbs);
  const collections = [
    ...new Set(
      data.data?.items.flatMap((item) =>
        item.collection ? [item.collection] : [],
      ),
    ),
  ].sort();

  return (
    <Screen>
      <HeirloomHeading
        title="Family Archive"
        description="Photographs, letters, and documents shared only with authorized tree members."
        action={
          context?.canEdit ? (
            <ActionLink
              href={{
                pathname: '/family-archive/upload',
                params: { treeId: tree },
              }}
              label="Upload Memory"
              icon="upload"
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
          value={tree}
          choices={
            trees.data?.map(({ id, name }) => ({ value: id, label: name })) ??
            []
          }
          onChange={(id) => {
            setTree(id);
            setPerson('');
            setEvent('');
            setCollection('');
            setLimit(18);
          }}
        />
      )}
      <Card style={{ padding: theme.spacing.md }}>
        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            alignItems: 'flex-end',
            gap: theme.spacing.md,
          }}
        >
          <View
            style={{ flexGrow: 1, flexShrink: 1, flexBasis: 220, minWidth: 0 }}
          >
            <TextField
              label="Search archive"
              value={search}
              onChangeText={(value) => {
                setSearch(value);
                setLimit(18);
              }}
            />
          </View>
          <Button
            label={
              filtersOpen
                ? 'Hide filters'
                : activeFilters
                  ? `Show filters (${activeFilters})`
                  : 'Show filters'
            }
            variant="secondary"
            aria-expanded={filtersOpen}
            onPress={() => setFiltersOpen(!filtersOpen)}
          />
        </View>
        {filtersOpen && (
          <>
            <Choices
              label="File type"
              choices={kinds}
              value={kind}
              onChange={(value) => {
                setKind(value);
                setLimit(18);
              }}
            />
            {collections.length > 0 && (
              <ArchivePicker
                label="Filter by collection"
                options={collections.map((value) => ({
                  id: value,
                  label: value,
                }))}
                selected={collection ? [collection] : []}
                onToggle={(id) => {
                  setCollection(collection === id ? '' : id);
                  setLimit(18);
                }}
              />
            )}
            {context && (
              <ArchivePicker
                label="Filter by person"
                options={context.people.map(({ id, display_name }) => ({
                  id,
                  label: display_name,
                }))}
                selected={person ? [person] : []}
                onToggle={(id) => {
                  setPerson(person === id ? '' : id);
                  setLimit(18);
                }}
              />
            )}
            {context && context.events.length > 0 && (
              <ArchivePicker
                label="Filter by event"
                options={context.events.map(({ id, title }) => ({
                  id,
                  label: title,
                }))}
                selected={event ? [event] : []}
                onToggle={(id) => {
                  setEvent(event === id ? '' : id);
                  setLimit(18);
                }}
              />
            )}
          </>
        )}
      </Card>
      {data.error ? (
        <ErrorState message={data.error} onRetry={data.reload} />
      ) : !data.data ? (
        <LoadingState label="Loading archive…" />
      ) : !matching.length ? (
        <Card>
          <State
            kind="empty"
            title={
              data.data.items.length
                ? 'No matching archive items'
                : 'Your archive is empty'
            }
            message={
              data.data.items.length
                ? 'Try a different search or remove a filter.'
                : 'Add a photograph, document, or letter to preserve it with the tree.'
            }
          />
        </Card>
      ) : (
        <>
          <ArchiveGallery>
            {matching.slice(0, limit).map((item) => {
              const uri = item.thumbnail_path
                ? thumbs.data?.get(item.thumbnail_path)
                : undefined;
              return (
                <ArchiveMat
                  key={item.id}
                  uri={uri}
                  imageLabel={`Thumbnail for ${item.title}`}
                >
                  <ActionLink
                    href={{
                      pathname: '/family-archive/[itemId]',
                      params: { itemId: item.id },
                    }}
                    label={item.title}
                    variant="quiet"
                  />
                  <Type variant="detail" tone="muted">
                    {item.file_name}
                  </Type>
                  <View
                    style={{
                      flexDirection: 'row',
                      flexWrap: 'wrap',
                      gap: theme.spacing.xs,
                    }}
                  >
                    {[
                      item.collection,
                      formatHistoricalDate(
                        item.recorded_on,
                        item.date_precision,
                      ),
                    ]
                      .filter(Boolean)
                      .map((tag, index) => (
                        <Type
                          key={index}
                          variant="detail"
                          tone="accent"
                          style={{
                            backgroundColor: theme.colors.subtle,
                            borderRadius: theme.borders.control,
                            paddingHorizontal: theme.spacing.sm,
                            paddingVertical: theme.spacing.xs,
                          }}
                        >
                          {tag}
                        </Type>
                      ))}
                  </View>
                </ArchiveMat>
              );
            })}
          </ArchiveGallery>
          {limit < matching.length && (
            <Button
              label="Show more items"
              variant="secondary"
              onPress={() => setLimit((previous) => previous + 18)}
            />
          )}
        </>
      )}
    </Screen>
  );
}

export function ArchiveGallery({ children }: PropsWithChildren) {
  const { tablet } = useLayout();
  const { theme } = useTheme();
  return (
    <View
      style={{
        flexDirection: tablet ? 'row' : 'column',
        flexWrap: 'wrap',
        marginHorizontal: -theme.spacing.sm,
      }}
    >
      {children}
    </View>
  );
}

export function ArchiveMat({
  children,
  uri,
  imageLabel,
  contain,
}: PropsWithChildren<{ uri?: string; imageLabel: string; contain?: boolean }>) {
  const { tablet, desktop } = useLayout();
  const { theme } = useTheme();
  const [failedUri, setFailedUri] = useState<string>();
  const { colors, spacing, borders } = theme;
  return (
    <View
      style={{
        width: desktop ? '33.333%' : tablet ? '50%' : '100%',
        paddingHorizontal: spacing.sm,
        paddingBottom: spacing.md,
      }}
    >
      <Card
        style={{
          flex: 1,
          padding: spacing.md,
          borderRadius: borders.control,
          gap: spacing.sm,
        }}
      >
        <View
          style={{
            aspectRatio: 4 / 3,
            backgroundColor: colors.subtle,
            borderColor: colors.border,
            borderWidth: borders.width,
            overflow: 'hidden',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {uri && uri !== failedUri ? (
            <Image
              source={{ uri }}
              accessibilityLabel={imageLabel}
              style={{ width: '100%', height: '100%' }}
              resizeMode={contain ? 'contain' : 'cover'}
              onError={() => setFailedUri(uri)}
            />
          ) : (
            <Svg
              width={92}
              height={92}
              viewBox="0 0 92 92"
              aria-hidden
              accessible={Platform.OS === 'web' ? undefined : false}
            >
              <Circle
                cx="46"
                cy="46"
                r="44"
                stroke={colors.accent}
                fill="none"
                strokeDasharray="1 3"
              />
              <Circle
                cx="46"
                cy="46"
                r="39"
                stroke={colors.border}
                fill="none"
              />
              <Path
                d="M29 22H53L64 33V70H29ZM53 22V34H64M35 61H57M35 65H57"
                fill={colors.surface}
                stroke={colors.accent}
                strokeLinejoin="round"
              />
              <Path
                d="M39 54Q46 52 50 42M45 50C38 50 35 46 36 42C42 42 46 45 45 50ZM47 48C46 41 50 38 56 37C56 43 53 47 47 48Z"
                fill={colors.primary}
                stroke={colors.primary}
              />
            </Svg>
          )}
        </View>
        {children}
      </Card>
    </View>
  );
}
