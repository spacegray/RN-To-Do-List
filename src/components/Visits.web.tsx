import { Analytics } from '@vercel/analytics/react';
import { pageOnly } from '../lib/visits';

/** Counts visits with Vercel Web Analytics: no cookies, and nothing about the person or what they write. Off while developing. */
export function Visits() {
  if (process.env.NODE_ENV !== 'production') return null;
  return <Analytics beforeSend={before} />;
}
const before = (e: { type: 'pageview' | 'event'; url: string }) => { const url = pageOnly(e.url); return url ? { ...e, url } : null; };
