/** What a visit is counted as: the page alone. A reminder's link names a task and a sign-in link can hold a code, so nothing after the path is sent. */
export function pageOnly(url: string): string | null {
  try { const u = new URL(url); return `${u.origin}${u.pathname}`; } catch { return null; }
}
