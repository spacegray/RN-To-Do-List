/*
 * Web only: Google's own "Sign in with Google" button (Google Identity Services). Google hands the app an ID token in
 * a popup, and the app passes it to Supabase (signInWithIdToken). Nobody is sent through the Supabase project's
 * address, so Google's screen names the app's own site instead of "<project>.supabase.co".
 *
 * A one-time nonce ties each token to this page: Google gets its SHA-256 hash, Supabase gets the original and checks
 * that they match, so a token copied from elsewhere can't be replayed here.
 */

const SCRIPT = 'https://accounts.google.com/gsi/client';
export const googleClientId = process.env.EXPO_PUBLIC_GOOGLE_CLIENT_ID ?? '';

type Gsi = {
  accounts: {
    id: {
      initialize: (o: Record<string, unknown>) => void;
      renderButton: (el: HTMLElement, o: Record<string, unknown>) => void;
      cancel: () => void;
    };
  };
};
const gsi = () => (globalThis as unknown as { google?: Gsi }).google;

let loading: Promise<boolean> | null = null;

/** Loads Google's script once. Resolves false if it can't load (offline, blocked) within 8 seconds. */
export function loadGoogle(): Promise<boolean> {
  if (typeof document === 'undefined' || !googleClientId) return Promise.resolve(false);
  if (gsi()?.accounts?.id) return Promise.resolve(true);
  loading ??= new Promise<boolean>((done) => {
    const s = document.createElement('script');
    s.src = SCRIPT;
    s.async = true;
    const timer = setTimeout(() => done(false), 8000);
    s.onload = () => { clearTimeout(timer); done(!!gsi()?.accounts?.id); };
    s.onerror = () => { clearTimeout(timer); loading = null; done(false); };
    document.head.appendChild(s);
  });
  return loading;
}

/** A random nonce and its SHA-256 hex hash (Google gets the hash, Supabase the original). */
export async function makeNonce(): Promise<{ raw: string; hashed: string }> {
  const bytes = crypto.getRandomValues(new Uint8Array(32));
  const raw = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(raw));
  const hashed = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
  return { raw, hashed };
}

/**
 * Draws Google's button into `el`. `onToken` gets the ID token and the raw nonce when someone signs in.
 * Returns false when Google's script isn't available (the caller then shows the redirect button instead).
 */
export async function renderGoogleButton(
  el: HTMLElement,
  opts: { width: number; dark: boolean; square?: boolean; onToken: (token: string, nonce: string) => void },
): Promise<boolean> {
  if (!(await loadGoogle())) return false;
  const google = gsi();
  if (!google) return false;
  const nonce = await makeNonce();
  google.accounts.id.initialize({
    client_id: googleClientId,
    nonce: nonce.hashed,
    ux_mode: 'popup',
    use_fedcm_for_button: true,
    itp_support: true,
    callback: (r: { credential?: string }) => { if (r.credential) opts.onToken(r.credential, nonce.raw); },
  });
  el.innerHTML = '';
  google.accounts.id.renderButton(el, {
    type: 'standard', theme: opts.dark ? 'filled_black' : 'outline', size: 'large', shape: opts.square ? 'rectangular' : 'pill',
    text: 'continue_with', logo_alignment: 'left', width: Math.min(400, Math.max(200, Math.round(opts.width))),
  });
  return true;
}
