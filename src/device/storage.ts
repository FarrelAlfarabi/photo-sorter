// Remembers, on this phone, which albums the app made and which photos the user moved.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { createCorrections } from "../phoneAi/learn";
import { addAlbums, parseAlbumIds } from "../core/ownAlbums";

export const corrections = createCorrections(AsyncStorage);

const KEY = "ownAlbums.v1";

export async function loadOwnAlbums(): Promise<string[]> {
  return parseAlbumIds(await AsyncStorage.getItem(KEY));
}

export async function rememberAlbum(id: string): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(addAlbums(await loadOwnAlbums(), [id])));
}
