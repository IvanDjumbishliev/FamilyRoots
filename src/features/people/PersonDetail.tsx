import { useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { Image, View } from 'react-native';
import { z } from 'zod';

import { ActionLink } from '@/components/ActionLink';
import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { Dialog } from '@/components/Dialog';
import { ErrorState } from '@/components/ErrorState';
import { LoadingState } from '@/components/LoadingState';
import { Screen } from '@/components/Screen';
import { TextField } from '@/components/TextField';
import { Type } from '@/components/Type';
import { BranchEngraving } from '@/features/foundation/FamilyIllustration';
import { useLayout } from '@/hooks/useLayout';
import { useTheme } from '@/hooks/useTheme';
import { MemoryFileField } from '@/features/family/MemoryFileField';
import type { MemoryFile } from '@/features/family/memoryFile';
import { CollaborationThread } from '@/features/collaboration/Thread';
import { ReviewProposal } from '@/features/collaboration/ReviewProposal';
import { useSave } from '@/features/family/useSave';
import {
  formatHistoricalDate,
  livingOptions,
  sourceForm,
  verificationOptions,
} from '@/features/people/personForm';
import { PersonRelationships } from '@/features/relationships/PersonRelationships';
import { usePeopleQuery } from '@/features/people/usePeople';
import type {
  ConnectedPerson,
  PeopleRepository,
} from '@/services/peopleRepository';

export function PersonDetail({
  repository,
  personId,
  addRelative,
}: {
  repository: PeopleRepository;
  personId: string;
  addRelative?: boolean;
}) {
  const router = useRouter();
  const read = useCallback(
    () => repository.person(personId),
    [repository, personId],
  );
  const result = usePeopleQuery(read);
  return (
    <Screen>
      <ActionLink
        href={
          result.data
            ? {
                pathname: '/family-tree',
                params: { treeId: result.data.person.tree_id },
              }
            : '/family-tree'
        }
        label="Back to Family Tree"
        variant="quiet"
        dismissTo
      />
      {result.error ? (
        <ErrorState message={result.error} onRetry={result.reload} />
      ) : result.data ? (
        <Profile
          key={result.data.person.id}
          person={result.data.person}
          canEdit={result.data.canEdit}
          repository={repository}
          reload={result.reload}
          addRelative={addRelative}
          clearAddRelative={() => router.setParams({ addRelative: undefined })}
        />
      ) : (
        <LoadingState label="Loading person…" />
      )}
    </Screen>
  );
}

function Profile({
  person,
  canEdit,
  repository,
  reload,
  addRelative,
  clearAddRelative,
}: {
  person: ConnectedPerson;
  canEdit: boolean;
  repository: PeopleRepository;
  reload: () => void;
  addRelative?: boolean;
  clearAddRelative: () => void;
}) {
  const { theme } = useTheme();
  const { tablet } = useLayout();
  const { spacing, colors, borders, typography } = theme;
  const read = useCallback(
    () => repository.details(person),
    [repository, person],
  );
  const details = usePeopleQuery(read);
  const [confirm, setConfirm] = useState(false);
  const [sourceDiscussion, setSourceDiscussion] = useState<string>();
  const [photoError, setPhotoError] = useState(false);
  const request = useSave();
  const editable = canEdit && !person.archived_at;
  const birthDate = formatHistoricalDate(
    person.birth_date,
    person.birth_date_precision,
  );
  const deathDate = formatHistoricalDate(
    person.death_date,
    person.death_date_precision,
  );
  const fields = [
    ['Given names', person.given_names],
    ['Surnames', person.surnames],
    ['Birth name', person.birth_name],
    ['Alternative names', person.alternative_names.join(', ')],
    ['Gender identity', person.gender_identity],
    [
      'Birth date',
      birthDate &&
        (person.birth_date_approximate ? `About ${birthDate}` : birthDate),
    ],
    ['Birth place', person.birth_place],
    [
      'Death date',
      deathDate &&
        (person.death_date_approximate ? `About ${deathDate}` : deathDate),
    ],
    ['Death place', person.death_place],
    ['Occupation', person.occupation],
    ['Nationality', person.nationality],
    ['Notes', person.notes],
  ];
  const status = livingOptions.find(
    (option) => option.value === person.living_status,
  )?.label;
  const verification = verificationOptions.find(
    (option) => option.value === person.verification_status,
  )?.label;
  const lifeDates = [birthDate, deathDate].filter(Boolean).join(' — ');

  return (
    <>
      <Card
        style={{
          padding: tablet ? spacing.xl : spacing.md,
          overflow: 'hidden',
        }}
      >
        <View
          pointerEvents="none"
          style={{
            position: 'absolute',
            right: 0,
            top: 0,
            width: 190,
            height: 130,
            opacity: 0.18,
          }}
        >
          <BranchEngraving color={colors.primary} />
        </View>
        <View
          style={{
            flexDirection: 'row',
            flexWrap: 'wrap',
            alignItems: 'center',
            gap: spacing.lg,
          }}
        >
          <View
            style={{
              width: tablet ? 140 : 104,
              aspectRatio: 0.8,
              borderRadius: 100,
              borderColor: colors.accent,
              borderWidth: borders.width,
              padding: spacing.xs,
            }}
          >
            <View
              style={{
                flex: 1,
                overflow: 'hidden',
                borderRadius: 100,
                borderColor: colors.border,
                borderWidth: borders.width,
                backgroundColor: colors.subtle,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {details.data?.photoUri && !photoError ? (
                <Image
                  source={{ uri: details.data.photoUri }}
                  accessibilityLabel={`Photograph of ${person.display_name}`}
                  resizeMode="cover"
                  style={{ width: '100%', height: '100%' }}
                  onError={() => setPhotoError(true)}
                />
              ) : (
                <Type variant="display" tone="muted">
                  {person.display_name.trim().charAt(0).toLocaleUpperCase()}
                </Type>
              )}
            </View>
          </View>
          <View
            style={{
              flexGrow: 1,
              flexShrink: 1,
              flexBasis: 148,
              minWidth: 0,
              gap: spacing.sm,
            }}
          >
            <Type variant="detail" tone="muted">
              Family member
            </Type>
            <Type
              variant="display"
              accessibilityRole="header"
              aria-level={1}
              style={
                tablet
                  ? undefined
                  : {
                      fontSize: typography.title.fontSize,
                      lineHeight: typography.title.lineHeight,
                    }
              }
            >
              {person.display_name}
            </Type>
            <View
              style={{
                flexDirection: 'row',
                flexWrap: 'wrap',
                gap: spacing.xs,
              }}
            >
              {[
                lifeDates,
                status,
                verification,
                person.archived_at
                  ? 'Archived'
                  : person.is_draft
                    ? 'Draft'
                    : undefined,
              ]
                .filter(Boolean)
                .map((label, index) => (
                  <Type
                    key={label}
                    variant="detail"
                    tone={lifeDates && index === 0 ? 'accent' : 'muted'}
                    style={{
                      backgroundColor: colors.subtle,
                      borderColor: colors.border,
                      borderWidth: borders.width,
                      borderRadius: borders.card,
                      paddingVertical: spacing.xs,
                      paddingHorizontal: spacing.sm,
                    }}
                  >
                    {label}
                  </Type>
                ))}
            </View>
          </View>
        </View>
      </Card>
      <View
        style={{
          flexDirection: tablet ? 'row' : 'column',
          alignItems: 'stretch',
          gap: spacing.md,
        }}
      >
        <View
          style={{ flex: tablet ? 1 : undefined, minWidth: 0, gap: spacing.md }}
        >
          <Card>
            <Type variant="heading">Life details</Type>
            {(details.data?.photoUnavailable || photoError) && (
              <ErrorState
                message="Couldn’t load the photograph."
                onRetry={() => {
                  setPhotoError(false);
                  details.reload();
                }}
              />
            )}
            <View
              style={{
                flexDirection: 'row',
                flexWrap: 'wrap',
                gap: spacing.md,
              }}
            >
              {fields
                .filter(([, value]) => Boolean(value))
                .map(([label, value]) => (
                  <View
                    key={label}
                    style={{
                      flexGrow: 1,
                      flexBasis: '45%',
                      minWidth: 0,
                      gap: spacing.xs,
                      borderTopColor: colors.border,
                      borderTopWidth: borders.width,
                      paddingTop: spacing.sm,
                    }}
                  >
                    <Type variant="label" tone="muted">
                      {label}
                    </Type>
                    <Type>{value}</Type>
                  </View>
                ))}
            </View>
            {person.biography && (
              <View
                style={{
                  borderLeftWidth: spacing.xs,
                  borderColor: colors.accent,
                  padding: spacing.md,
                  backgroundColor: colors.subtle,
                  gap: spacing.xs,
                }}
              >
                <Type variant="label" tone="accent">
                  Biography
                </Type>
                <Type style={{ fontFamily: typography.display.fontFamily }}>
                  {person.biography}
                </Type>
              </View>
            )}
            {editable && (
              <ActionLink
                href={{
                  pathname: '/family-tree/[personId]/edit',
                  params: { personId: person.id },
                }}
                label="Edit person"
              />
            )}
            {canEdit && (
              <Button
                label={person.archived_at ? 'Restore person' : 'Archive person'}
                variant="secondary"
                onPress={() => setConfirm(true)}
              />
            )}
            {request.error && (
              <ErrorState
                message="Couldn’t change archive status. Reload the person and try again."
                onRetry={reload}
              />
            )}
          </Card>

          <Card>
            <Type variant="heading">Sources</Type>
            {details.error ? (
              <ErrorState message={details.error} onRetry={details.reload} />
            ) : !details.data ? (
              <LoadingState label="Loading sources…" />
            ) : details.data.sources.length ? (
              details.data.sources.map((citation) => (
                <View
                  key={citation.id}
                  style={{
                    gap: spacing.xs,
                    padding: spacing.md,
                    backgroundColor: colors.subtle,
                    borderLeftWidth: borders.width,
                    borderColor: colors.accent,
                  }}
                >
                  <Type variant="label">{citation.sources?.title}</Type>
                  {citation.sources?.reference_url && (
                    <Type tone="muted">{citation.sources.reference_url}</Type>
                  )}
                  {citation.locator && (
                    <Type tone="muted">{citation.locator}</Type>
                  )}
                  {citation.sources && (
                    <>
                      <Button
                        label={
                          sourceDiscussion === citation.source_id
                            ? 'Hide source discussion'
                            : `Discuss ${citation.sources.title}`
                        }
                        variant="quiet"
                        onPress={() =>
                          setSourceDiscussion(
                            sourceDiscussion === citation.source_id
                              ? undefined
                              : citation.source_id,
                          )
                        }
                      />
                      {sourceDiscussion === citation.source_id && (
                        <CollaborationThread
                          treeId={person.tree_id}
                          target="source_id"
                          id={citation.source_id}
                          canEdit={editable}
                        />
                      )}
                    </>
                  )}
                </View>
              ))
            ) : (
              <Type tone="muted">No sources attached.</Type>
            )}
            {editable && (
              <SourceForm
                onSave={async (values) => {
                  await repository.addSource(person, values);
                  details.reload();
                }}
              />
            )}
          </Card>
        </View>
        <View
          style={{ flex: tablet ? 1 : undefined, minWidth: 0, gap: spacing.md }}
        >
          {editable && (
            <Card>
              <ReviewProposal
                treeId={person.tree_id}
                target="people"
                id={person.id}
              />
            </Card>
          )}
          <CollaborationThread
            treeId={person.tree_id}
            target="person_id"
            id={person.id}
            canEdit={editable}
          />

          <PersonRelationships
            personId={person.id}
            treeId={person.tree_id}
            canEdit={editable}
            addRelative={addRelative}
            clearAddRelative={clearAddRelative}
          />

          {editable && (
            <PhotoForm
              onSave={async (file) => {
                await repository.attachPhoto(person, {
                  name: file.name,
                  mimeType: file.mimeType,
                  bytes: await file.getBytes(),
                });
                setPhotoError(false);
                reload();
              }}
            />
          )}

          <Card>
            <Type variant="heading">Recent edits</Type>
            {details.data?.activity.length ? (
              details.data.activity.map((entry) => (
                <View key={entry.id} style={{ gap: 4 }}>
                  <Type variant="label">
                    {entry.operation === 'insert'
                      ? 'Person created'
                      : entry.changed_fields.includes('archived_at')
                        ? 'Archive status changed'
                        : 'Profile updated'}
                  </Type>
                  {entry.changed_fields.length > 0 && (
                    <Type variant="detail" tone="muted">
                      {entry.changed_fields
                        .map((field) => field.replaceAll('_', ' '))
                        .join(', ')}
                    </Type>
                  )}
                  <Type variant="detail" tone="muted">
                    {new Date(entry.created_at).toLocaleString()}
                  </Type>
                </View>
              ))
            ) : (
              <Type tone="muted">
                {details.data
                  ? 'No profile edits recorded yet.'
                  : 'Edit history loads with the profile.'}
              </Type>
            )}
          </Card>
        </View>
      </View>

      <Dialog
        open={confirm}
        title={
          person.archived_at ? 'Restore this person?' : 'Archive this person?'
        }
        onClose={() => setConfirm(false)}
      >
        <Type>
          {person.archived_at
            ? 'This profile will return to its previous list.'
            : 'This person will move out of the active or draft list. Their information, relationships, and sources will be kept.'}
        </Type>
        <Button
          label={
            request.saving
              ? 'Saving…'
              : person.archived_at
                ? 'Confirm restore'
                : 'Confirm archive'
          }
          disabled={request.saving}
          onPress={() => {
            void request.save(
              () => repository.setArchived(person, !person.archived_at),
              () => {
                setConfirm(false);
                reload();
              },
            );
          }}
        />
        {request.error && (
          <Type tone="danger" accessibilityRole="alert">
            Couldn’t save the change. Close this dialog and reload the profile.
          </Type>
        )}
      </Dialog>
    </>
  );
}

function PhotoForm({
  onSave,
}: {
  onSave: (file: MemoryFile) => Promise<void>;
}) {
  const [file, setFile] = useState<MemoryFile>();
  const [error, setError] = useState('');
  const request = useSave();
  return (
    <Card>
      <Type variant="heading">Profile photograph</Type>
      <Type tone="muted">
        JPEG, PNG, WebP, or GIF up to 10 MB. Only authorized tree members can
        view it in the app.
      </Type>
      <MemoryFileField
        imagesOnly
        file={file}
        onFile={(next) => {
          setFile(next);
          setError('');
        }}
        onError={(message) => {
          setFile(undefined);
          setError(message);
        }}
      />
      {(error || request.error) && (
        <Type tone="danger" accessibilityRole="alert">
          {error || 'Couldn’t attach the photograph. Try again.'}
        </Type>
      )}
      <Button
        label={request.saving ? 'Uploading…' : 'Attach photograph'}
        disabled={!file || request.saving}
        onPress={() => {
          if (file)
            void request.save(
              () => onSave(file),
              () => setFile(undefined),
            );
        }}
      />
    </Card>
  );
}

function SourceForm({
  onSave,
}: {
  onSave: (source: z.output<typeof sourceForm>) => Promise<void>;
}) {
  const [values, setValues] = useState({ title: '', url: '', locator: '' });
  const [submitted, setSubmitted] = useState(false);
  const request = useSave();
  const parsed = sourceForm.safeParse(values);
  const errors =
    submitted && !parsed.success
      ? z.flattenError(parsed.error).fieldErrors
      : {};
  function change(field: keyof typeof values, value: string) {
    setValues((previous) => ({ ...previous, [field]: value }));
  }

  return (
    <View style={{ gap: 10 }}>
      <TextField
        label="Source title"
        value={values.title}
        maxLength={255}
        onChangeText={(value) => change('title', value)}
        error={errors.title?.[0]}
      />
      <TextField
        label="Source URL (optional)"
        value={values.url}
        autoCapitalize="none"
        onChangeText={(value) => change('url', value)}
        error={errors.url?.[0]}
      />
      <TextField
        label="Page or reference (optional)"
        value={values.locator}
        maxLength={255}
        onChangeText={(value) => change('locator', value)}
        error={errors.locator?.[0]}
      />
      {request.error && (
        <Type tone="danger" accessibilityRole="alert">
          Couldn’t save this source. Try again.
        </Type>
      )}
      <Button
        label={request.saving ? 'Saving…' : 'Add source'}
        variant="secondary"
        disabled={request.saving}
        onPress={() => {
          setSubmitted(true);
          if (parsed.success)
            void request.save(
              () => onSave(parsed.data),
              () => {
                setValues({ title: '', url: '', locator: '' });
                setSubmitted(false);
              },
            );
        }}
      />
    </View>
  );
}
