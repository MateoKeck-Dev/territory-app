import { File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';

/** Photos are shown small: 512 px is plenty and keeps uploads quick. */
const PHOTO_SIZE = 512;

/**
 * Lets the player pick a photo of their dog, squares and shrinks it, and
 * keeps it in the app's own folder. Returns its uri, or null if cancelled.
 *
 * Re-encoding the picture drops its metadata, including where it was taken,
 * so a photo shot at home doesn't carry the home's location to friends.
 */
export async function pickDogPhoto(): Promise<string | null> {
  const picked = await ImagePicker.launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect: [1, 1],
    quality: 1,
    exif: false,
  });
  if (picked.canceled || !picked.assets[0]) return null;

  const image = await ImageManipulator.manipulate(picked.assets[0].uri)
    .resize({ width: PHOTO_SIZE, height: PHOTO_SIZE })
    .renderAsync();
  const saved = await image.saveAsync({ format: SaveFormat.JPEG, compress: 0.8 });

  // The result is in the cache folder, which the phone may clear.
  const kept = new File(Paths.document, `dog-photo-${Date.now()}.jpg`);
  new File(saved.uri).moveSync(kept);
  return kept.uri;
}

/** Deletes a photo this app saved. Never throws. */
export function deleteDogPhoto(uri: string | undefined): void {
  if (!uri) return;
  try {
    const file = new File(uri);
    if (file.exists) file.delete();
  } catch {
    // Already gone.
  }
}

export async function photoBytes(uri: string): Promise<ArrayBuffer> {
  return new File(uri).arrayBuffer();
}
