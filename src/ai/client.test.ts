import { describe, expect, it, vi } from "vitest";
import { AiLimitError, AiRateLimitError, createAiClient, demoAiClient } from "./client";

const ok = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });

function setup(res: Response) {
  const fetchFn = vi.fn().mockResolvedValue(res);
  const client = createAiClient({
    baseUrl: "https://proj.supabase.co",
    publishableKey: "pk",
    getAccessToken: async () => "tok",
    fetchFn: fetchFn as unknown as typeof fetch,
  });
  return { client, fetchFn };
}

describe("createAiClient", () => {
  it("calls the describe function with the user's token and the publishable key", async () => {
    const { client, fetchFn } = setup(ok({ results: [], remaining: 5, notDescribed: [] }));
    await client.describe([{ id: "a", base64: "AAAA", mimeType: "image/jpeg" }]);
    const [url, init] = fetchFn.mock.calls[0];
    expect(url).toBe("https://proj.supabase.co/functions/v1/describe");
    expect(init.method).toBe("POST");
    expect(init.headers).toMatchObject({ Authorization: "Bearer tok", apikey: "pk" });
    expect(JSON.parse(init.body).images[0].id).toBe("a");
  });

  it("turns 402 into a limit error with what is left", async () => {
    const { client } = setup(ok({ error: "limit", remaining: 0 }, 402));
    const err = await client.describe([{ id: "a", base64: "A", mimeType: "image/jpeg" }]).catch((e) => e);
    expect(err).toBeInstanceOf(AiLimitError);
  });

  it("turns 429 into a rate limit error", async () => {
    const { client } = setup(ok({ error: "Too many" }, 429));
    await expect(client.sort("food", [{ id: "a", description: "x", tags: [] }])).rejects.toBeInstanceOf(AiRateLimitError);
  });

  it("returns groups from sort", async () => {
    const { client } = setup(ok({ groups: [{ name: "Food", photoIds: ["a"] }] }));
    expect(await client.sort("food", [{ id: "a", description: "x", tags: [] }])).toEqual([{ name: "Food", photoIds: ["a"] }]);
  });

  it("reads usage with GET", async () => {
    const { client, fetchFn } = setup(ok({ remaining: 90, freeLeft: 90, packPhotosLeft: 0, packsBought: 0, adsOff: false }));
    expect((await client.usage()).remaining).toBe(90);
    expect(fetchFn.mock.calls[0][1].method).toBe("GET");
  });

  it("gives a plain error when the server is down", async () => {
    const { client } = setup(new Response("bad", { status: 500 }));
    await expect(client.usage()).rejects.toThrow(/500/);
  });
});

describe("demoAiClient", () => {
  it("works with no server and labels its output as demo", async () => {
    const c = demoAiClient();
    const out = await c.describe([{ id: "a", base64: "", mimeType: "image/jpeg" }]);
    expect(out.results[0]).toMatchObject({ id: "a" });
    expect((out.results[0] as any).description).toMatch(/demo/i);
    expect(c.isDemo).toBe(true);
  });

  it("gives the same fake tags to the same photo every time", async () => {
    const c = demoAiClient();
    const a = await c.describe([{ id: "x1", base64: "", mimeType: "image/jpeg" }]);
    const b = await c.describe([{ id: "x1", base64: "", mimeType: "image/jpeg" }]);
    expect(a.results).toEqual(b.results);
  });

  it("sorts offline using the request words", async () => {
    const groups = await demoAiClient().sort("food", [{ id: "a", description: "x", tags: ["food"] }]);
    expect(groups[0]).toEqual({ name: "food", photoIds: ["a"] });
  });
});
