// Remembers, on this phone, the last scan, which albums the app made, which suggestions the user unticked and which photos they moved.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { parseMade, type MadeAlbums } from "../app/madeAlbums";
import { parseMoments } from "../app/savedMoments";
import { createSavedScan } from "../app/savedScan";
import type { SavedMoment } from "../core/moments";
import { addIds, parseIds } from "../core/ownAlbums";
import { createCorrections } from "../phoneAi/learn";

export const corrections = createCorrections(AsyncStorage);
export const lastScan = createSavedScan(AsyncStorage);
/** The junk of the whole gallery, apart from the last scan. */
export const lastJunk = createSavedScan(AsyncStorage, "junk");

const OWN_ALBUMS = "ownAlbums.v1";
const KEPT = "kept.v1";

const loadIds = async (key: string): Promise<string[]> => parseIds(await AsyncStorage.getItem(key));

export const loadOwnAlbums = () => loadIds(OWN_ALBUMS);

export async function rememberAlbum(id: string): Promise<void> {
  await AsyncStorage.setItem(OWN_ALBUMS, JSON.stringify(addIds(await loadOwnAlbums(), [id])));
}

export async function dropOwnAlbums(ids: string[]): Promise<void> {
  const own = await loadOwnAlbums();
  await AsyncStorage.setItem(OWN_ALBUMS, JSON.stringify(own.filter((id) => !ids.includes(id))));
}

export const loadKept = () => loadIds(KEPT);

export const saveKept = (ids: Iterable<string>) => AsyncStorage.setItem(KEPT, JSON.stringify([...ids]));

const MOMENTS = "moments.v1";
export const loadMoments = async () => parseMoments(await AsyncStorage.getItem(MOMENTS));
export const saveMoments = (list: SavedMoment[]) => AsyncStorage.setItem(MOMENTS, JSON.stringify(list));

const FIND_MOMENTS = "findMoments.v1";
export const loadFindMoments = async () => (await AsyncStorage.getItem(FIND_MOMENTS)) === "yes";
export const saveFindMoments = (on: boolean) => AsyncStorage.setItem(FIND_MOMENTS, on ? "yes" : "no");

const MADE_ALBUMS = "madeAlbums.v1";
export const loadMade = async () => parseMade(await AsyncStorage.getItem(MADE_ALBUMS));
export const saveMade = (made: MadeAlbums | null) => (made ? AsyncStorage.setItem(MADE_ALBUMS, JSON.stringify(made)) : AsyncStorage.removeItem(MADE_ALBUMS));

const SCAN_SPEED = "msPerPhoto.v1";
const FIRST_GUESS_MS = 150;

/** How long this phone needed per photo in the last scan. */
export async function loadScanSpeed(): Promise<number> {
  return Number(await AsyncStorage.getItem(SCAN_SPEED)) || FIRST_GUESS_MS;
}
export const saveScanSpeed = (ms: number) => AsyncStorage.setItem(SCAN_SPEED, String(ms));
