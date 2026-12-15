import type { Usage } from "./quota.ts";

/** Where each user's allowance lives. Supabase tables in production, memory in tests. */
export interface UsageStore {
  get(userId: string): Promise<Usage>;
  /** Atomically takes up to `count` photos from the allowance. Returns how many were granted and what is left. */
  consume(userId: string, count: number, month: string): Promise<{ granted: number; usage: Usage }>;
  /** Gives photos back (e.g. when the model failed). Returns them to the pack first if it was used, else to free. */
  refund(userId: string, count: number, month: string): Promise<Usage>;
  /** Counts one sort for today and returns today's total including this one. */
  countSort(userId: string, day: string): Promise<number>;
}
