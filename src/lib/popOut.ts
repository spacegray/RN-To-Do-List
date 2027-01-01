/* What the pop-out window needs to know. Pure functions: they run under `node --test`. */

import { isBlank } from './noteForm.ts';

/** Only a plain, unlocked note pops out: a template needs more room, and a locked one mustn't stay on top of everything. */
export const canPopOut = (n: { locked?: unknown; form?: unknown } | null | undefined): boolean => !!n && !n.locked && (!n.form || isBlank(n.form));

/** Font rules with full addresses, since the new window has no address of its own to work them out from. */
export const withFullUrls = (css: string, base: string): string =>
  css.replace(/url\(\s*(["']?)([^"')]+)\1\s*\)/g, (_all, _quote, url: string) => `url("${/^data:/i.test(url) ? url : new URL(url, base).href}")`);
