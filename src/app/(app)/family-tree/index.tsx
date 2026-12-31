import { useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { View } from 'react-native';

import { ActionLink } from '@/components/ActionLink';
import { Screen } from '@/components/Screen';
import { Type } from '@/components/Type';
import { useFamily } from '@/features/family/useFamily';
import { PeopleDirectory } from '@/features/people/PeopleDirectory';
import { usePeople } from '@/features/people/usePeople';
import { demoTree } from '@/features/tree/demoTree';
import { TreeExplorer } from '@/features/tree/TreeExplorer';
import { isRecordId } from '@/services/peopleRepository';

export default function TreeScreen() {
  const { repository, firstTree } = usePeople();
  const { treeId } = useLocalSearchParams<{ treeId?: string }>();
  const start = isRecordId(treeId) ? treeId : firstTree;
  if (repository && start)
    return (
      <PeopleDirectory
        key={start}
        repository={repository}
        initialTree={start}
      />
    );
  return <DemoTree />;
}

function DemoTree() {
  const { snapshot, workspace } = useFamily();
  const data = useMemo(
    () => demoTree(snapshot, workspace),
    [snapshot, workspace],
  );
  return (
    <Screen immersive>
      <TreeExplorer
        key={workspace}
        people={data.people}
        connections={data.connections}
        canEdit
        isDemo
        workspace
        arrangementKey={`familyroots:tree-order:demo:${workspace}`}
        treeName={snapshot.familyName}
        headerSlot={
          <View
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 10,
              flexWrap: 'wrap',
            }}
          >
            <Type
              variant="heading"
              accessibilityRole="header"
              aria-level={1}
              style={{ fontSize: 19, lineHeight: 24 }}
            >
              {snapshot.familyName || 'Living Family Tree'}
            </Type>
            <ActionLink
              href="/family-tree/add"
              icon="add"
              label="Add person"
              variant="secondary"
              compact
            />
          </View>
        }
      />
    </Screen>
  );
}
