// Remembers, on this phone, which albums the app made, which suggestions the user unticked and which photos they moved.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { addIds, parseIds } from "../core/ownAlbums";
import { createCorrections } from "../phoneAi/learn";

export const corrections = createCorrections(AsyncStorage);

const OWN_ALBUMS = "ownAlbums.v1";
const KEPT = "kept.v1";

const loadIds = async (key: string): Promise<string[]> => parseIds(await AsyncStorage.getItem(key));

export const loadOwnAlbums = () => loadIds(OWN_ALBUMS);

export async function rememberAlbum(id: string): Promise<void> {
  await AsyncStorage.setItem(OWN_ALBUMS, JSON.stringify(addIds(await loadOwnAlbums(), [id])));
}

export const loadKept = () => loadIds(KEPT);

export const saveKept = (ids: Iterable<string>) => AsyncStorage.setItem(KEPT, JSON.stringify([...ids]));
