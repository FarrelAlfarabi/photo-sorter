import type { VisionModel } from "./model.ts";
import { freeLeft, monthKey, remaining } from "./quota.ts";
import type { UsageStore } from "./store.ts";

export interface Deps {
  model: VisionModel;
  store: UsageStore;
  /** Returns the signed-in user's id from the request, or null. */
  userId(req: Request): Promise<string | null>;
  now(): number;
}

export const MAX_IMAGES_PER_CALL = 10;
/** About 300 KB of JPEG. A 512px preview is far smaller. */
export const MAX_IMAGE_BASE64 = 400_000;
export const MAX_REQUEST_CHARS = 300;
export const MAX_SORT_PHOTOS = 1000;
export const MAX_SORTS_PER_DAY = 50;

type Handler = (req: Request) => Promise<Response>;

const json = (body: unknown, status = 200) => Response.json(body, { status });
const fail = (status: number, error: string) => json({ error }, status);

function guard(method: "POST" | "GET", deps: Deps, inner: (req: Request, user: string) => Promise<Response>): Handler {
  return async (req) => {
    if (req.method !== method) return fail(405, `${method} only`);
    const user = await deps.userId(req);
    if (!user) return fail(401, "Sign in first");
    try {
      return await inner(req, user);
    } catch {
      // Never echo internal errors: they can carry keys or provider details.
      return fail(500, "Something went wrong");
    }
  };
}

async function readBody(req: Request): Promise<any> {
  try {
    return await req.json();
  } catch {
    return null;
  }
}

export function describeHandler(deps: Deps): Handler {
  return guard("POST", deps, async (req, user) => {
    const body = await readBody(req);
    const images = body?.images;
    if (!Array.isArray(images) || images.length === 0 || images.length > MAX_IMAGES_PER_CALL) {
      return fail(400, `Send 1 to ${MAX_IMAGES_PER_CALL} images`);
    }
    for (const im of images) {
      if (typeof im?.id !== "string" || typeof im?.base64 !== "string" || im.base64.length > MAX_IMAGE_BASE64) {
        return fail(400, "Each image needs an id and a small base64 preview");
      }
    }
    const month = monthKey(deps.now());
    const { granted, usage } = await deps.store.consume(user, images.length, month);
    if (granted === 0) return json({ error: "limit", remaining: remaining(usage, month) }, 402);

    const todo = images.slice(0, granted);
    const results = await Promise.all(
      todo.map(async (im: any) => {
        try {
          const d = await deps.model.describeImage(im.base64, typeof im.mimeType === "string" ? im.mimeType : "image/jpeg");
          return { id: im.id, description: d.description, tags: d.tags };
        } catch {
          return { id: im.id, error: "failed" as const };
        }
      }),
    );
    const failed = results.filter((r) => "error" in r).length;
    const after = failed ? await deps.store.refund(user, failed, month) : usage;
    return json({
      results,
      remaining: remaining(after, month),
      notDescribed: images.slice(granted).map((im: any) => im.id),
    });
  });
}

export function sortHandler(deps: Deps): Handler {
  return guard("POST", deps, async (req, user) => {
    const body = await readBody(req);
    const request = typeof body?.request === "string" ? body.request.trim() : "";
    if (!request || request.length > MAX_REQUEST_CHARS) return fail(400, `Request must be 1 to ${MAX_REQUEST_CHARS} characters`);
    const photos = body?.photos;
    if (!Array.isArray(photos) || photos.length === 0 || photos.length > MAX_SORT_PHOTOS) {
      return fail(400, `Send 1 to ${MAX_SORT_PHOTOS} photos`);
    }
    const clean = photos
      .filter((p: any) => typeof p?.id === "string" && typeof p?.description === "string")
      .map((p: any) => ({ id: p.id, description: p.description.slice(0, 300), tags: Array.isArray(p.tags) ? p.tags.map(String).slice(0, 10) : [] }));
    const day = new Date(deps.now()).toISOString().slice(0, 10);
    if ((await deps.store.countSort(user, day)) > MAX_SORTS_PER_DAY) return fail(429, "Too many sorts today. Try again tomorrow.");
    return json({ groups: await deps.model.sortByRequest(request, clean) });
  });
}

export function usageHandler(deps: Deps): Handler {
  return guard("GET", deps, async (_req, user) => {
    const month = monthKey(deps.now());
    const u = await deps.store.get(user);
    return json({ remaining: remaining(u, month), freeLeft: freeLeft(u, month), packPhotosLeft: u.packPhotosLeft, packsBought: u.packsBought, adsOff: u.packsBought > 0 });
  });
}
