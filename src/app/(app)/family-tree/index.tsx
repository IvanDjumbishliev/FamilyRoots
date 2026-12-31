import { useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { View } from 'react-native';

import { PageHeading } from '@/components/PageHeading';
import { Screen } from '@/components/Screen';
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
      <View style={{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: 8 }}>
        <PageHeading
          title="Your family tree"
          description={
            workspace === 'sample'
              ? 'A living atlas of the people and stories that connect your family.'
              : 'Start with one person, then grow your family across generations.'
          }
        />
      </View>
      <TreeExplorer
        key={workspace}
        people={data.people}
        connections={data.connections}
        canEdit
        isDemo
        workspace
      />
    </Screen>
  );
}
