import { useCallback, useMemo, type ReactNode } from 'react';
import { View } from 'react-native';

import { Card } from '@/components/Card';
import { ErrorState } from '@/components/ErrorState';
import { LoadingState } from '@/components/LoadingState';
import { useAuth } from '@/features/auth/AuthProvider';
import { usePeopleQuery } from '@/features/people/usePeople';
import { createRelationshipRepository } from '@/services/relationshipRepository';

import { TreeExplorer } from './TreeExplorer';

export function ConnectedTree({
  treeId,
  treeName,
  canEdit,
  headerSlot,
}: {
  treeId: string;
  treeName?: string;
  canEdit: boolean;
  headerSlot?: ReactNode;
}) {
  const auth = useAuth();
  const client = auth.kind === 'ready' ? auth.client : undefined;
  const repository = useMemo(
    () => client && createRelationshipRepository(client),
    [client],
  );
  const read = useCallback(async () => {
    if (!repository) throw new Error('A connected tree is required.');
    return repository.read(treeId);
  }, [repository, treeId]);
  const query = usePeopleQuery(read);
  const people = useMemo(
    () =>
      query.data?.people
        .filter((person) => !person.archived_at && !person.is_draft)
        .map((person) => ({
          id: person.id,
          name: person.display_name,
          aliases: [
            ...person.alternative_names,
            ...(person.birth_name ? [person.birth_name] : []),
          ],
          lifespan: [
            person.birth_date?.slice(0, 4),
            person.death_date?.slice(0, 4),
          ]
            .filter(Boolean)
            .join(' — '),
        }))
        .sort((a, b) => a.name.localeCompare(b.name)) ?? [],
    [query.data],
  );
  if (query.error)
    return (
      <View style={{ padding: 16 }}>
        <Card>
          <ErrorState message={query.error} onRetry={query.reload} />
        </Card>
      </View>
    );
  if (!query.data)
    return (
      <View style={{ padding: 16 }}>
        <Card>
          <LoadingState label="Growing your family tree…" />
        </Card>
      </View>
    );
  return (
    <TreeExplorer
      people={people}
      connections={query.data.connections}
      canEdit={canEdit}
      workspace
      arrangementKey={`familyroots:tree-order:${auth.kind === 'ready' ? auth.session?.user.id : ''}:${treeId}`}
      treeName={treeName ?? auth.account?.treeName}
      headerSlot={headerSlot}
    />
  );
}
