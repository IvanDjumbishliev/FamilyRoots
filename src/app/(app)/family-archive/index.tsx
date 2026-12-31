import { useLocalSearchParams } from 'expo-router';

import { ActionLink } from '@/components/ActionLink';
import { Card } from '@/components/Card';
import { HeirloomHeading } from '@/features/foundation/FamilyIllustration';
import { Screen } from '@/components/Screen';
import { State } from '@/components/State';
import { Type } from '@/components/Type';
import { useFamily } from '@/features/family/useFamily';

import {
  ArchiveDirectory,
  ArchiveGallery,
  ArchiveMat,
} from '@/features/archive/ArchiveDirectory';
import { useArchive } from '@/features/archive/useArchive';
import { isRecordId } from '@/services/peopleRepository';

export default function ArchiveScreen() {
  const { repository, treeId: firstTree } = useArchive();
  const { treeId } = useLocalSearchParams<{ treeId?: string }>();
  const tree = isRecordId(treeId) ? treeId : firstTree;
  return repository && tree ? (
    <ArchiveDirectory key={tree} repository={repository} initialTree={tree} />
  ) : (
    <DemoArchive />
  );
}

function DemoArchive() {
  const { snapshot } = useFamily();

  return (
    <Screen>
      <HeirloomHeading
        title="Family Archive"
        description="Photos, documents, and recordings you’ve added."
        action={
          <ActionLink
            href="/family-archive/upload"
            icon="upload"
            label="Upload Memory"
          />
        }
      />
      {snapshot.memories.length ? (
        <ArchiveGallery>
          {snapshot.memories.map((memory) => (
            <ArchiveMat
              key={memory.id}
              uri={
                memory.mimeType.startsWith('image/') ? memory.uri : undefined
              }
              imageLabel={memory.name}
              contain
            >
              <Type variant="heading" accessibilityRole="header">
                {memory.name}
              </Type>
              <Type variant="detail" tone="muted">
                {memory.mimeType}
              </Type>
            </ArchiveMat>
          ))}
        </ArchiveGallery>
      ) : (
        <Card>
          <State
            kind="empty"
            title="No memories yet"
            message="Start with a family photo, a scanned letter, or a recording."
          />
        </Card>
      )}
    </Screen>
  );
}
