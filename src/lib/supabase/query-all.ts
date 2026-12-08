import type { SupabaseClient } from '@supabase/supabase-js';

export async function fetchAllRows<T>(
  supabase: SupabaseClient,
  table: string,
  selectColumns: string,
  orderBy?: { column: string; ascending?: boolean }
): Promise<T[]> {
  const results: T[] = [];
  const pageSize = 1000;
  let from = 0;

  while (true) {
    let query = supabase
      .from(table)
      .select(selectColumns)
      .range(from, from + pageSize - 1);

    if (orderBy) {
      query = query.order(orderBy.column, { ascending: orderBy.ascending ?? true });
    }

    const { data, error } = await query;
    if (error) {
      throw new Error(`Query ${table} gagal: ${error.message}`);
    }
    const batch = (data ?? []) as T[];
    results.push(...batch);
    if (batch.length < pageSize) break;
    from += pageSize;
  }

  return results;
}
