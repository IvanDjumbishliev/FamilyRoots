import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { ActionLink } from '@/components/ActionLink';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { ErrorState } from '@/components/ErrorState';
import { LoadingState } from '@/components/LoadingState';
import { PageHeading } from '@/components/PageHeading';
import { Screen } from '@/components/Screen';
import { State } from '@/components/State';
import { TextField } from '@/components/TextField';
import { Type } from '@/components/Type';
import { Choices } from '@/features/people/Choices';
import { livingOptions } from '@/features/people/personForm';
import { usePeopleQuery } from '@/features/people/usePeople';
import { ConnectedTree } from '@/features/tree/ConnectedTree';
import { useTheme } from '@/hooks/useTheme';
import type { PeopleRepository } from '@/services/peopleRepository';

const recordOptions = [
  { value: 'active', label: 'Active' },
  { value: 'draft', label: 'Drafts' },
  { value: 'archived', label: 'Archived' },
] as const;
const livingFilter = [
  { value: 'all', label: 'All statuses' },
  ...livingOptions,
] as const;

export function PeopleDirectory({
  repository,
  initialTree,
}: {
  repository: PeopleRepository;
  initialTree: string;
}) {
  const { theme } = useTheme();
  const [tree, setTree] = useState(initialTree);
  const trees = usePeopleQuery(repository.trees);
  const [section, setSection] = useState<'tree' | 'directory'>('tree');
  const read = useCallback(
    async () =>
      section === 'directory'
        ? repository.directory(tree)
        : { ...(await repository.access(tree)), people: [] },
    [repository, section, tree],
  );
  const result = usePeopleQuery(read);
  const [search, setSearch] = useState('');
  const [record, setRecord] =
    useState<(typeof recordOptions)[number]['value']>('active');
  const [status, setStatus] =
    useState<(typeof livingFilter)[number]['value']>('all');
  const term = search.trim().toLocaleLowerCase();
  const people = result.data?.people.filter(
    (person) =>
      (person.archived_at
        ? 'archived'
        : person.is_draft
          ? 'draft'
          : 'active') === record &&
      (status === 'all' || person.living_status === status) &&
      (!term ||
        [
          person.display_name,
          person.birth_name,
          ...person.alternative_names,
        ].some((name) => name?.toLocaleLowerCase().includes(term))),
  );

  const switcher = (
    <View
      style={{
        flexDirection: 'row',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 6,
      }}
    >
      <View
        role="group"
        aria-label="Family tree workspace"
        style={{
          flexDirection: 'row',
          gap: 4,
          backgroundColor: theme.colors.subtle,
          padding: 3,
          borderRadius: 999,
        }}
      >
        <Button
          label="Living tree"
          icon="tree"
          variant={section === 'tree' ? 'primary' : 'quiet'}
          selected={section === 'tree'}
          compact
          onPress={() => setSection('tree')}
        />
        <Button
          label="Directory"
          icon="person"
          variant={section === 'directory' ? 'primary' : 'quiet'}
          selected={section === 'directory'}
          compact
          onPress={() => setSection('directory')}
        />
      </View>
      {result.data?.canEdit && (
        <>
          <ActionLink
            href={{ pathname: '/family-tree/add', params: { treeId: tree } }}
            icon="add"
            label="Add person"
            variant="secondary"
            compact
          />
          <ActionLink
            href={{
              pathname: '/family-tree/gedcom',
              params: { treeId: tree, mode: 'photos' },
            }}
            icon="upload"
            label="Photo import"
            variant="secondary"
            compact
          />
        </>
      )}
      {(trees.data?.length ?? 0) > 1 &&
        trees.data?.map((item) => (
          <Button
            key={item.id}
            label={item.name}
            variant="secondary"
            selected={tree === item.id}
            compact
            onPress={() => setTree(item.id)}
          />
        ))}
    </View>
  );

  return (
    <Screen immersive={section === 'tree'}>
      {trees.error && (
        <ErrorState message={trees.error} onRetry={trees.reload} />
      )}
      {section === 'tree' ? (
        <View style={{ flex: 1, minHeight: 0 }}>
          <ConnectedTree
            key={tree}
            treeId={tree}
            treeName={result.data?.name}
            canEdit={result.data?.canEdit ?? false}
            headerSlot={switcher}
          />
        </View>
      ) : (
        <>
          <View
            style={{
              flexDirection: 'row',
              flexWrap: 'wrap',
              justifyContent: 'space-between',
              alignItems: 'flex-end',
              gap: 14,
            }}
          >
            <PageHeading
              title="People in your family"
              description={
                result.data?.name ??
                'Browse every relative, import hand-drawn tree photos, or manage records.'
              }
            />
            {switcher}
          </View>

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            <ActionLink
              href={{ pathname: '/collaboration', params: { treeId: tree } }}
              label="Tree collaboration"
              variant="secondary"
              compact
            />
            <ActionLink
              href={{ pathname: '/timeline', params: { treeId: tree } }}
              label="Family timeline"
              variant="secondary"
              compact
            />
            {result.data?.canEdit && (
              <ActionLink
                href={{
                  pathname: '/family-tree/gedcom',
                  params: { treeId: tree },
                }}
                label="GEDCOM transfer"
                variant="secondary"
                compact
              />
            )}
          </View>

          <Card>
            <TextField
              label="Search people"
              value={search}
              onChangeText={setSearch}
              placeholder="Name, birth name, or alternative name"
            />
            <Choices
              label="Record status"
              choices={recordOptions}
              value={record}
              onChange={setRecord}
            />
            <Choices
              label="Living status"
              choices={livingFilter}
              value={status}
              onChange={setStatus}
            />
          </Card>

          {result.error ? (
            <ErrorState message={result.error} onRetry={result.reload} />
          ) : !people ? (
            <LoadingState label="Loading family members…" />
          ) : people.length ? (
            <View
              style={{
                flexDirection: 'row',
                flexWrap: 'wrap',
                gap: 12,
              }}
            >
              {people.map((person) => (
                <Card
                  key={person.id}
                  style={{
                    flexGrow: 1,
                    flexBasis: 260,
                    padding: 16,
                    gap: 8,
                    flexDirection: 'row',
                    alignItems: 'center',
                  }}
                >
                  <View
                    style={{
                      width: 44,
                      height: 44,
                      borderRadius: 22,
                      backgroundColor: theme.botanical.leafTint,
                      borderWidth: 1,
                      borderColor: theme.botanical.sapGold,
                      alignItems: 'center',
                      justifyContent: 'center',
                    }}
                  >
                    <Type
                      variant="label"
                      style={{
                        color: theme.colors.primary,
                        fontFamily: theme.typography.heading.fontFamily,
                      }}
                    >
                      {person.display_name.trim().charAt(0).toLocaleUpperCase()}
                    </Type>
                  </View>
                  <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
                    <ActionLink
                      href={{
                        pathname: '/family-tree/[personId]',
                        params: { personId: person.id },
                      }}
                      label={person.display_name}
                      variant="quiet"
                    />
                    <Type
                      variant="detail"
                      tone="muted"
                      style={{ paddingLeft: 12 }}
                    >
                      {
                        livingOptions.find(
                          (option) => option.value === person.living_status,
                        )?.label
                      }{' '}
                      · {verificationOptionsLabel(person.verification_status)}
                    </Type>
                  </View>
                </Card>
              ))}
            </View>
          ) : (
            <Card>
              <State
                kind="empty"
                title="No matching people"
                message={
                  record === 'active' && !term && status === 'all'
                    ? 'Active profiles will appear here. You can also check Drafts or Archived.'
                    : 'Try a different name or change the filters.'
                }
              />
            </Card>
          )}
        </>
      )}
    </Screen>
  );
}

function verificationOptionsLabel(value: string) {
  return value.charAt(0).toUpperCase() + value.slice(1);
}
