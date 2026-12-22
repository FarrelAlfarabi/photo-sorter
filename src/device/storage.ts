// Remembers, on this phone, the last scan, which albums the app made, which suggestions the user unticked and which photos they moved.
import AsyncStorage from "@react-native-async-storage/async-storage";
import { parseMade, type MadeAlbums } from "../app/madeAlbums";
import { createSavedScan } from "../app/savedScan";
import { addIds, parseIds } from "../core/ownAlbums";
import { createCorrections } from "../phoneAi/learn";

export const corrections = createCorrections(AsyncStorage);
export const lastScan = createSavedScan(AsyncStorage);

const OWN_ALBUMS = "ownAlbums.v1";
const KEPT = "kept.v1";

const loadIds = async (key: string): Promise<string[]> => parseIds(await AsyncStorage.getItem(key));

export const loadOwnAlbums = () => loadIds(OWN_ALBUMS);

export async function rememberAlbum(id: string): Promise<void> {
  await AsyncStorage.setItem(OWN_ALBUMS, JSON.stringify(addIds(await loadOwnAlbums(), [id])));
}

export const loadKept = () => loadIds(KEPT);

export const saveKept = (ids: Iterable<string>) => AsyncStorage.setItem(KEPT, JSON.stringify([...ids]));

const NOT_TRIPS = "notTrips.v1";
export type TimeSpan = { start: number; end: number };

/** Trips the user said are not trips. */
export async function loadNotTrips(): Promise<TimeSpan[]> {
  try {
    const value: unknown = JSON.parse((await AsyncStorage.getItem(NOT_TRIPS)) ?? "[]");
    return Array.isArray(value) ? value.filter((t) => typeof t?.start === "number" && typeof t?.end === "number") : [];
  } catch {
    return [];
  }
}
export const saveNotTrips = (spans: TimeSpan[]) => AsyncStorage.setItem(NOT_TRIPS, JSON.stringify(spans));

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
