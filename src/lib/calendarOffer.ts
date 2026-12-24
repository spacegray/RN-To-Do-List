/*
 * Who is shown Google Calendar. "on" is everyone. "pending" is everyone too, with a note about Google's "unverified
 * app" warning, for while Google reviews the app; until it's approved, 100 people in total can connect. "review" is only
 * a browser that has opened /?calendar=review, to pull it back from the public without losing it for reviewers. The link
 * isn't a secret or a lock; it only keeps the buttons out of sight.
 * No React Native imports, so this runs under `node --test`.
 */
export const REVIEW_KEY = 'daypad.calendarReview';
type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem' | 'removeItem'>;

export function isOffered(setting: string | undefined, search: string, storage: Storage | null): boolean {
  if (setting === 'on' || setting === 'pending') return true;
  if (setting !== 'review') return false;
  const asked = new URLSearchParams(search).get('calendar');
  try {
    if (asked === 'review') storage?.setItem(REVIEW_KEY, '1');
    if (asked === 'off') storage?.removeItem(REVIEW_KEY);
    return asked === 'review' || (asked !== 'off' && storage?.getItem(REVIEW_KEY) === '1');
  } catch { return asked === 'review'; } // storage blocked: it lasts until the page closes
}
