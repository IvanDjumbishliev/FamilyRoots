import { useLocalSearchParams } from 'expo-router';
import { useMemo } from 'react';
import { View } from 'react-native';

import { ActionLink } from '@/components/ActionLink';
import { PageHeading } from '@/components/PageHeading';
import { Screen } from '@/components/Screen';
import { Type } from '@/components/Type';
import { useFamily } from '@/features/family/useFamily';
import { PeopleDirectory } from '@/features/people/PeopleDirectory';
import { usePeople } from '@/features/people/usePeople';
import { demoTree } from '@/features/tree/demoTree';
import { TreeExplorer } from '@/features/tree/TreeExplorer';
import { isRecordId } from '@/services/peopleRepository';
import { useTheme } from '@/hooks/useTheme';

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
  const { theme } = useTheme();
  const { snapshot, workspace } = useFamily();
  const data = useMemo(
    () => demoTree(snapshot, workspace),
    [snapshot, workspace],
  );
  return (
    <Screen>
      <PageHeading
        title="Your family story"
        description={
          workspace === 'sample'
            ? 'Explore the branches, people, and stories that connect your family.'
            : 'Start with one person, then grow your family across generations.'
        }
      />
      <View
        style={{
          backgroundColor: theme.colors.primary,
          borderRadius: 24,
          padding: 22,
          gap: 12,
        }}
      >
        <Type
          variant="detail"
          style={{ color: theme.colors.onPrimary, opacity: 0.84 }}
        >
          FAMILY TREE
        </Type>
        <Type variant="heading" style={{ color: theme.colors.onPrimary }}>
          Every branch has a story.
        </Type>
        <Type style={{ color: theme.colors.onPrimary, opacity: 0.9 }}>
          Explore your people, preserve what you know, and discover the
          connections between generations.
        </Type>
        <ActionLink
          href="/family-tree/add"
          icon="add"
          label="Add a family member"
        />
      </View>
      <ActionLink
        href="/timeline"
        label="Explore family timeline"
        variant="secondary"
      />
      <TreeExplorer
        key={workspace}
        people={data.people}
        connections={data.connections}
        canEdit
        isDemo
      />
    </Screen>
  );
}
