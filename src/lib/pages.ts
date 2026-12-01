/** The database API returns at most 1,000 rows per request, so read in pages until a short page comes back. */
export const PAGE = 1000;

/**
 * Pages by id instead of by offset, so a row deleted on another device while the pages are read can't shift the
 * offsets and push a live row out of the result. `page(after)` must filter `id > after` (when given) and order by id.
 */
export async function readAllById<T extends { id: string }>(page: (after: string | null) => PromiseLike<{ data: T[] | null; error: unknown }>, size = PAGE): Promise<T[]> {
  const out: T[] = [];
  let after: string | null = null;
  for (;;) {
    const { data, error } = await page(after);
    if (error) throw error;
    const rows = data ?? [];
    out.push(...rows);
    if (rows.length < size) return out;
    after = rows[rows.length - 1].id;
  }
}
