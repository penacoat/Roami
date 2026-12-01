import { Directory, File, Paths } from 'expo-file-system';

// profile photos are saved to phone, based on user ID, others see initials

function photoFolder(userId: string) {
  return new Directory(Paths.document, 'profile-photos', encodeURIComponent(userId));
}

// the saved photo, or null if there isn't one
export function getProfilePhoto(userId: string): string | null {
  const folder = photoFolder(userId);
  if (!folder.exists) return null;
  const files = folder.list().filter((item): item is File => item instanceof File);
  return files.length > 0 ? files[0].uri : null;
}

// lets you pick a photo, saves it, and returns it
export async function pickProfilePhoto(userId: string): Promise<string | null> {
  const { launchImageLibraryAsync } = await import('expo-image-picker');
  const result = await launchImageLibraryAsync({
    mediaTypes: ['images'],
    allowsEditing: true,
    aspect: [1, 1],
    quality: 0.8,
  });
  if (result.canceled) return null;

  // replace any old photo with the new one
  const folder = photoFolder(userId);
  if (folder.exists) folder.delete();
  folder.create({ intermediates: true });
  const photo = new File(folder, `${Date.now()}.jpg`);
  await new File(result.assets[0].uri).copy(photo);
  return photo.uri;
}
