import { FunctionsHttpError } from '@supabase/supabase-js';
import { randomUUID } from 'expo-crypto';
import { useState } from 'react';
import { Image } from 'react-native';

import { Button } from '@/components/Button';
import { Card } from '@/components/Card';
import { ErrorState } from '@/components/ErrorState';
import { Type } from '@/components/Type';
import { ImportPreview } from '@/features/gedcom/GedcomWorkspace';
import { Choices } from '@/features/people/Choices';
import type { BackendClient } from '@/lib/supabase';
import {
  transferError,
  type Candidate,
  type GedcomRepository,
} from '@/services/gedcomRepository';

import { photoTransfer, type PhotoDraft } from './model';
import { pickTreePhotos, type SelectedPhoto } from './photos';

export function PhotoImport({
  client,
  repository,
  tree,
}: {
  client: BackendClient;
  repository: GedcomRepository;
  tree: string;
}) {
  const [photos, setPhotos] = useState<SelectedPhoto[]>([]);
  const [photo, setPhoto] = useState('0');
  const currentPhoto = photos[Number(photo)];
  const [review, setReview] = useState<{
    draft: PhotoDraft;
    candidates: Candidate[];
    batch: string;
  }>();
  const [busy, setBusy] = useState(false);
  const [issue, setIssue] = useState('');

  async function pick() {
    setIssue('');
    setBusy(true);
    try {
      const selected = await pickTreePhotos();
      if (selected) {
        setPhotos(selected);
        setPhoto('0');
      }
    } catch (error) {
      setIssue(transferError(error));
    } finally {
      setBusy(false);
    }
  }

  async function analyze() {
    setBusy(true);
    setIssue('');
    try {
      const candidates = await repository.candidates(tree);
      const { data, error } = await client.functions.invoke<PhotoDraft>(
        'photo-tree-import',
        {
          body: {
            tree,
            consent: true,
            images: photos.map(({ mime, base64 }) => ({ mime, base64 })),
          },
          timeout: 115000,
        },
      );
      if (error instanceof FunctionsHttpError) {
        const response: unknown = await error.context
          .json()
          .catch(() => undefined);
        if (
          response &&
          typeof response === 'object' &&
          'error' in response &&
          typeof response.error === 'string'
        )
          throw new Error(response.error);
      }
      if (error || !data)
        throw new Error('Could not prepare the photo draft. Try again.');
      setReview({ draft: data, candidates, batch: randomUUID().slice(0, 8) });
    } catch (error) {
      setIssue(transferError(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      {!review && (
        <Card>
          <Type>
            Choose up to four JPEG or PNG photos of a handwritten family tree.
            Use clear crops of the writing, up to 6 MiB each and 12 MiB
            together.
          </Type>
          <Button
            label={photos.length ? 'Replace photos' : 'Choose photos'}
            variant="secondary"
            disabled={busy}
            onPress={() => void pick()}
          />
          {photos.length > 0 && (
            <>
              <Type tone="muted">
                The recognition button sends these images to OpenAI. Continue if
                you have permission to share the family information shown.
              </Type>
              <Button
                label={busy ? 'Working…' : 'Send to OpenAI and recognize tree'}
                disabled={busy}
                onPress={() => void analyze()}
              />
            </>
          )}
        </Card>
      )}
      {issue && <ErrorState message={issue} />}
      {currentPhoto && (
        <Card>
          {photos.length > 1 && (
            <Choices
              label="Source photos"
              value={photo}
              onChange={setPhoto}
              choices={photos.map((_, index) => ({
                value: String(index),
                label: `Photo ${index + 1}`,
              }))}
            />
          )}
          <Type>{currentPhoto.name}</Type>
          <Image
            accessibilityLabel={`Source photo ${Number(photo) + 1}`}
            source={{
              uri: `data:${currentPhoto.mime};base64,${currentPhoto.base64}`,
            }}
            style={{ height: 280, width: '100%' }}
            resizeMode="contain"
          />
        </Card>
      )}
      {review && (
        <ImportPreview
          key={review.batch}
          photoTree={tree}
          preview={{
            data: photoTransfer(review.draft, photos, review.batch),
            name: 'handwritten tree',
            version: '',
            candidates: review.candidates,
            warnings: review.draft.notices.map((message, index) => ({
              line: index + 1,
              message,
              original: '',
            })),
          }}
          onClose={() => {
            setReview(undefined);
            setPhotos([]);
          }}
          commit={(data, choices, request) =>
            repository.commit(tree, data, choices, request)
          }
        />
      )}
    </>
  );
}
