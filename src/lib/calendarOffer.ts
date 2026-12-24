/*
 * Who is shown Google Calendar. "on" is everyone. "review" is only a browser that has opened the review link
 * (/?calendar=review): until Google approves the app, just 100 people in total can connect, but Google's reviewers and
 * the review video need it on the real site. The link isn't a secret or a lock; it only keeps the buttons out of sight.
 * No React Native imports, so this runs under `node --test`.
 */
export const REVIEW_KEY = 'daypad.calendarReview';
type Storage = Pick<globalThis.Storage, 'getItem' | 'setItem' | 'removeItem'>;

export function isOffered(setting: string | undefined, search: string, storage: Storage | null): boolean {
  if (setting === 'on') return true;
  if (setting !== 'review') return false;
  const asked = new URLSearchParams(search).get('calendar');
  try {
    if (asked === 'review') storage?.setItem(REVIEW_KEY, '1');
    if (asked === 'off') storage?.removeItem(REVIEW_KEY);
    return asked === 'review' || (asked !== 'off' && storage?.getItem(REVIEW_KEY) === '1');
  } catch { return asked === 'review'; } // storage blocked: it lasts until the page closes
}
