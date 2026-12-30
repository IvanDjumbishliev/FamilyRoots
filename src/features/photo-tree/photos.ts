import { getDocumentAsync } from 'expo-document-picker';
import { File } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { Image, Platform } from 'react-native';

export type SelectedPhoto = {
  name: string;
  mime: 'image/jpeg';
  base64: string;
};

function removeCache(uri: string) {
  if (Platform.OS === 'web') {
    if (uri.startsWith('blob:')) URL.revokeObjectURL(uri);
  } else {
    try {
      const file = new File(uri);
      if (file.exists) file.delete();
    } catch {
      // The picker cache can be cleared by the OS.
    }
  }
}

async function preparePhoto(uri: string) {
  const { width, height } = await new Promise<{
    width: number;
    height: number;
  }>((resolve, reject) => {
    Image.getSize(uri, (width, height) => resolve({ width, height }), reject);
  });
  const longest = Math.max(width, height);
  if (!width || !height || longest > 12000 || width * height > 40_000_000)
    throw new Error('Choose photos up to 40 megapixels.');
  const context = ImageManipulator.manipulate(uri);
  try {
    if (longest > 2600) {
      context.resize(width >= height ? { width: 2600 } : { height: 2600 });
    }
    const image = await context.renderAsync();
    try {
      const saved = await image.saveAsync({
        base64: true,
        compress: 0.9,
        format: SaveFormat.JPEG,
      });
      removeCache(saved.uri);
      if (!saved.base64)
        throw new Error('Could not prepare the selected photo.');
      return saved.base64;
    } finally {
      image.release();
    }
  } finally {
    context.release();
  }
}

export async function pickTreePhotos() {
  const selection = await getDocumentAsync({
    type: ['image/png', 'image/jpeg'],
    multiple: true,
    copyToCacheDirectory: true,
    base64: false,
  });
  if (selection.canceled) return;
  const { assets } = selection;
  try {
    if (!assets.length || assets.length > 4)
      throw new Error('Choose one to four photos together.');
    let total = 0;
    for (const asset of assets) {
      const size =
        asset.size ??
        (Platform.OS === 'web' ? asset.file?.size : new File(asset.uri).size) ??
        0;
      total += size;
      if (size <= 0 || size > 6 * 1024 * 1024 || total > 12 * 1024 * 1024)
        throw new Error(
          'Choose non-empty photos up to 6 MiB each and 12 MiB together.',
        );
      if (!/\.(png|jpe?g)$/i.test(asset.name))
        throw new Error('Choose JPEG or PNG photos.');
    }
    const photos: SelectedPhoto[] = [];
    for (const asset of assets) {
      photos.push({
        name: asset.name,
        mime: 'image/jpeg',
        base64: await preparePhoto(asset.uri),
      });
    }
    return photos;
  } finally {
    for (const asset of assets) removeCache(asset.uri);
  }
}
