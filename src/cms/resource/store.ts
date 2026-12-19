import { getSupabaseClient } from "../../services/supabase";
import { upsertMediaAsset, type MediaAssetInput } from "../cmsApi";

export type Payload = Record<string, unknown>;

/**
 * The only data access ResourceEditor uses. The Supabase implementation is
 * the real one; tests and previews can pass an in-memory store instead.
 */
export interface Store {
  list<T>(table: string, select: string, orderBy: string): Promise<T[]>;
  insert(table: string, payload: Payload | Payload[]): Promise<void>;
  update(table: string, id: string, payload: Payload): Promise<void>;
  upsert(table: string, rows: Payload[], onConflict: string): Promise<void>;
  updateMany(table: string, ids: string[], patch: Payload): Promise<void>;
  remove(table: string, id: string): Promise<void>;
  /** delete every row whose `column` equals `value` (link tables) */
  removeWhere(table: string, column: string, value: string): Promise<void>;
  saveMedia(input: MediaAssetInput, existingId: string | null): Promise<string>;
}

function check(error: { message: string } | null) {
  if (error) throw Error(error.message);
}

export const supabaseStore: Store = {
  async list<T>(table: string, select: string, orderBy: string) {
    const { data, error } = await getSupabaseClient()
      .from(table)
      .select(select)
      .order(orderBy);
    check(error);
    return (data ?? []) as T[];
  },
  async insert(table, payload) {
    check((await getSupabaseClient().from(table).insert(payload)).error);
  },
  async update(table, id, payload) {
    check(
      (await getSupabaseClient().from(table).update(payload).eq("id", id))
        .error,
    );
  },
  async upsert(table, rows, onConflict) {
    check(
      (await getSupabaseClient().from(table).upsert(rows, { onConflict }))
        .error,
    );
  },
  async updateMany(table, ids, patch) {
    if (!ids.length) return;
    check(
      (await getSupabaseClient().from(table).update(patch).in("id", ids)).error,
    );
  },
  async remove(table, id) {
    check((await getSupabaseClient().from(table).delete().eq("id", id)).error);
  },
  async removeWhere(table, column, value) {
    check(
      (await getSupabaseClient().from(table).delete().eq(column, value)).error,
    );
  },
  saveMedia: (input, existingId) => upsertMediaAsset(input, existingId),
};
