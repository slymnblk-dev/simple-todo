/* Your profile photo: picked, cut square and made small (about 25 KB), so it's kept with your tasks and syncs like your name. */
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { launchImageLibraryAsync } from 'expo-image-picker';
import { PHOTO_MAX } from './logic';
import { update } from './store';

const SIZE = 320;
export type Picked = { uri: string; width: number; height: number };

// null: closed without choosing
export async function pickPhoto(): Promise<Picked | null> {
  const r = await launchImageLibraryAsync({ mediaTypes: ['images'], allowsEditing: true, aspect: [1, 1], shape: 'oval', quality: 1 }); // the phone lets you place the circle yourself
  return (!r.canceled && r.assets?.[0]) || null;
}
export async function usePicked({ uri, width, height }: Picked) {
  if (!width || !height) throw new Error('not a photo');
  // a browser doesn't let you place it: take the middle, in tall photos a bit higher, where faces are
  const side = Math.min(width, height), crop = { originX: Math.floor((width - side) / 2), originY: Math.floor((height - side) / 3), width: side, height: side };
  const image = await ImageManipulator.manipulate(uri).crop(crop).resize({ width: SIZE, height: SIZE }).renderAsync();
  for (const compress of [0.75, 0.5, 0.25]) {
    const { base64 } = await image.saveAsync({ base64: true, compress, format: SaveFormat.JPEG });
    const small = (base64 || '').replace(/^data:[^,]*,/, '').replace(/\s/g, '');
    if (small && small.length <= PHOTO_MAX) return update((s) => { s.photo = small; });
  }
  throw new Error('too big');
}
