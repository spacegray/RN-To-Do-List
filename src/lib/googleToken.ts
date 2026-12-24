import { CALENDAR_SCOPE } from './googleCalendar.ts';
import { googleClientId, loadGoogle } from './googleSignIn';

/*
 * Web only: permission to read calendar events, asked for with Google's own popup and only when someone taps Connect.
 * It's separate from signing in. Google's permission lasts about an hour; it's held in memory and never saved.
 */
type Answer = { access_token?: string; expires_in?: number | string; scope?: string; error?: string };
type OAuth = {
  initTokenClient: (o: Record<string, unknown>) => { requestAccessToken: () => void };
  hasGrantedAllScopes: (r: Answer, scope: string) => boolean;
  revoke: (token: string, done: () => void) => void;
};
const oauth = () => (globalThis as unknown as { google?: { accounts?: { oauth2?: OAuth } } }).google?.accounts?.oauth2;

/** Off until the Google project is set up for it (docs/PHASE-1.md), so nobody meets a button that can't work. */
export const calendarOffered = process.env.EXPO_OS === 'web' && !!googleClientId && process.env.EXPO_PUBLIC_GOOGLE_CALENDAR === 'on';

export type Permission = { token: string; until: number };
export type Refusal = 'closed' | 'blocked' | 'declined' | 'failed';

/** Opens Google's popup. Call it from a tap, with `loadGoogle()` done beforehand, or the browser blocks the popup. */
export async function askGoogle(hint?: string | null): Promise<Permission | Refusal> {
  if (!oauth() && !(await loadGoogle())) return 'failed';
  const api = oauth();
  if (!api) return 'failed';
  return new Promise((done) => {
    api.initTokenClient({
      client_id: googleClientId, scope: CALENDAR_SCOPE, include_granted_scopes: false,
      // someone who already said yes isn't asked again
      ...(hint ? { login_hint: hint, prompt: '' } : {}),
      callback: (r: Answer) => {
        if (r.error || !r.access_token) return done(r.error === 'access_denied' ? 'declined' : 'failed');
        // Google lets people untick a permission and carry on
        if (!api.hasGrantedAllScopes(r, CALENDAR_SCOPE)) return done('declined');
        done({ token: r.access_token, until: Date.now() + (Number(r.expires_in) || 3600) * 1000 - 60000 });
      },
      error_callback: (e: { type?: string }) => done(e.type === 'popup_closed' ? 'closed' : e.type === 'popup_failed_to_open' ? 'blocked' : 'failed'),
    }).requestAccessToken();
  });
}

export const dropPermission = (token: string) => { try { oauth()?.revoke(token, () => {}); } catch { /* it runs out by itself */ } };
