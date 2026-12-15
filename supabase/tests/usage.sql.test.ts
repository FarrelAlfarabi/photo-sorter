// Runs the real migration in an in-memory Postgres (PGlite), so the SQL rules are tested like the TypeScript ones.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { beforeEach, describe, expect, it } from "vitest";

const DIR = join(__dirname, "../migrations");
const U = "00000000-0000-0000-0000-000000000001";

// Stand-ins for what Supabase already provides.
const SUPABASE_STUBS = `
  create role anon; create role authenticated; create role service_role;
  create schema auth;
  create table auth.users (id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
`;

let db: PGlite;
beforeEach(async () => {
  db = new PGlite();
  await db.exec(SUPABASE_STUBS);
  for (const f of readdirSync(DIR).filter((f) => f.endsWith(".sql")).sort()) await db.exec(readFileSync(join(DIR, f), "utf8"));
  await db.query(`insert into auth.users (id) values ($1)`, [U]);
});

const consume = async (n: number, month = "2026-12") =>
  (await db.query<any>(`select * from public.consume_ai_photos($1, $2, $3, 100)`, [U, n, month])).rows[0];

describe("consume_ai_photos", () => {
  it("grants free photos up to 100 a month", async () => {
    expect((await consume(60)).granted).toBe(60);
    const second = await consume(60);
    expect(second.granted).toBe(40);
    expect(second.free_used).toBe(100);
  });

  it("resets free photos in a new month", async () => {
    await consume(100, "2026-11");
    expect((await consume(10, "2026-12")).granted).toBe(10);
  });

  it("uses trip pack photos after the free ones", async () => {
    await db.query(`select public.add_trip_pack($1, 'token-1', 'trip_pack', 2000)`, [U]);
    await consume(100);
    const r = await consume(50);
    expect(r.granted).toBe(50);
    expect(r.pack_photos_left).toBe(1950);
  });
});

describe("add_trip_pack", () => {
  it("counts each purchase token once, even if sent twice", async () => {
    await db.query(`select public.add_trip_pack($1, 'token-1', 'trip_pack', 2000)`, [U]);
    await db.query(`select public.add_trip_pack($1, 'token-1', 'trip_pack', 2000)`, [U]);
    const row = (await db.query<any>(`select pack_photos_left, packs_bought from public.ai_usage where user_id = $1`, [U])).rows[0];
    expect(row).toEqual({ pack_photos_left: 2000, packs_bought: 1 });
  });
});

describe("refund_ai_photos", () => {
  it("gives photos back to this month's free count", async () => {
    await consume(10);
    const r = (await db.query<any>(`select * from public.refund_ai_photos($1, 3, '2026-12')`, [U])).rows[0];
    expect(r.free_used).toBe(7);
  });
});

describe("count_sort", () => {
  it("counts sorts per day", async () => {
    await db.query(`select public.count_sort($1, '2026-12-15')`, [U]);
    const n = (await db.query<any>(`select public.count_sort($1, '2026-12-15') as n`, [U])).rows[0].n;
    expect(n).toBe(2);
    const other = (await db.query<any>(`select public.count_sort($1, '2026-12-16') as n`, [U])).rows[0].n;
    expect(other).toBe(1);
  });
});

describe("security", () => {
  it("turns on row level security for every table", async () => {
    const rows = (await db.query<any>(`select relname, relrowsecurity from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r'`)).rows;
    expect(rows.length).toBeGreaterThan(0);
    for (const r of rows) expect(r.relrowsecurity, r.relname).toBe(true);
  });

  it("phones cannot call the allowance functions directly", async () => {
    const r = (await db.query<any>(`select has_function_privilege('authenticated', 'public.consume_ai_photos(uuid,int,text,int)', 'execute') as ok`)).rows[0];
    expect(r.ok).toBe(false);
    const a = (await db.query<any>(`select has_function_privilege('anon', 'public.add_trip_pack(uuid,text,text,int)', 'execute') as ok`)).rows[0];
    expect(a.ok).toBe(false);
  });
});
