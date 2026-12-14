/**
 * Fetch every row of a Supabase select, page by page.
 *
 * PostgREST caps each response at the project's "Max rows" setting (1000 by
 * default) and silently truncates the rest, so a plain select of the catalogue
 * stops at 1000 components. `build` must return a fresh query with a
 * deterministic order (end it with a unique column such as `id`), or rows can
 * repeat or go missing across pages.
 */
const PAGE_SIZE = 1000;

type PageResult<T> = PromiseLike<{ data: T[] | null; error: unknown }>;

export async function fetchAllRows<T>(
  build: (from: number, to: number) => PageResult<T>,
): Promise<T[]> {
  const rows: T[] = [];
  for (let from = 0; ; from += PAGE_SIZE) {
    const { data, error } = await build(from, from + PAGE_SIZE - 1);
    if (error) throw error;
    const page = data ?? [];
    rows.push(...page);
    if (page.length < PAGE_SIZE) return rows;
  }
}
