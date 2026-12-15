import type { Description } from "../core/describePlan";
import { type DescribedPhoto, type Group, localSort } from "../core/localSort";

export interface PreviewImage {
  id: string;
  base64: string;
  mimeType: string;
}

export type DescribeResult = ({ id: string } & Description) | { id: string; error: "failed" };

export interface DescribeResponse {
  results: DescribeResult[];
  remaining: number;
  notDescribed: string[];
}

export interface UsageInfo {
  remaining: number;
  freeLeft: number;
  packPhotosLeft: number;
  packsBought: number;
  adsOff: boolean;
}

/** Everything the app asks of the AI server. Swap in demoAiClient() when no server is set up. */
export interface AiClient {
  isDemo: boolean;
  describe(images: PreviewImage[]): Promise<DescribeResponse>;
  sort(request: string, photos: DescribedPhoto[]): Promise<Group[]>;
  usage(): Promise<UsageInfo>;
}

export class AiError extends Error {}
export class AiLimitError extends AiError {
  constructor(public remaining: number) {
    super("You have used all your AI photos for now");
  }
}
export class AiRateLimitError extends AiError {
  constructor() {
    super("Too many sorts today. Try again tomorrow.");
  }
}

export interface AiClientOptions {
  /** Supabase project URL, e.g. https://abc.supabase.co */
  baseUrl: string;
  /** Supabase publishable (anon) key. Public by design; the real AI key never leaves the server. */
  publishableKey: string;
  getAccessToken(): Promise<string>;
  fetchFn?: typeof fetch;
}

export function createAiClient(opts: AiClientOptions): AiClient {
  const fetchFn = opts.fetchFn ?? fetch;

  async function call<T>(fn: string, method: "GET" | "POST", body?: unknown): Promise<T> {
    const res = await fetchFn(`${opts.baseUrl}/functions/v1/${fn}`, {
      method,
      headers: {
        Authorization: `Bearer ${await opts.getAccessToken()}`,
        apikey: opts.publishableKey,
        "Content-Type": "application/json",
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    if (res.status === 402) {
      const j = await res.json().catch(() => ({}));
      throw new AiLimitError(Number(j?.remaining ?? 0));
    }
    if (res.status === 429) throw new AiRateLimitError();
    if (!res.ok) throw new AiError(`AI server answered ${res.status}`);
    return (await res.json()) as T;
  }

  return {
    isDemo: false,
    describe: (images) => call<DescribeResponse>("describe", "POST", { images }),
    sort: async (request, photos) => (await call<{ groups: Group[] }>("sort", "POST", { request, photos })).groups,
    usage: () => call<UsageInfo>("usage", "GET"),
  };
}

const DEMO_TAGS = [["food"], ["view"], ["selfie"], ["people"], ["building"], ["outfit"]];

const hash = (s: string) => [...s].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);

/** No server, no key, no upload. Fake but stable labels so the whole flow can be tried. */
export function demoAiClient(): AiClient {
  return {
    isDemo: true,
    async describe(images) {
      return {
        results: images.map((im) => {
          const tags = DEMO_TAGS[hash(im.id) % DEMO_TAGS.length];
          return { id: im.id, description: `Demo label: ${tags[0]} (no AI used)`, tags };
        }),
        remaining: 999,
        notDescribed: [],
      };
    },
    async sort(request, photos) {
      return localSort(request, photos);
    },
    async usage() {
      return { remaining: 999, freeLeft: 100, packPhotosLeft: 0, packsBought: 0, adsOff: false };
    },
  };
}
