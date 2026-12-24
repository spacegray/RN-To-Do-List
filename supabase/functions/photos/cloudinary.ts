/* Cloudinary's signatures and addresses, on their own so they can be tested. */

export type Account = { cloud: string; key: string; secret: string };

const sha1 = async (s: string) => new Uint8Array(await crypto.subtle.digest('SHA-1', new TextEncoder().encode(s)));

/** For the upload API: the parameters in alphabetical order, then the secret. */
export async function signParams(params: Record<string, string>, secret: string): Promise<string> {
  const line = Object.keys(params).sort().map((k) => `${k}=${params[k]}`).join('&');
  return [...await sha1(line + secret)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** For a private picture's address: what comes after the signature, then the secret. */
export async function signPath(path: string, secret: string): Promise<string> {
  return btoa(String.fromCharCode(...await sha1(path + secret))).replace(/\+/g, '-').replace(/\//g, '_').slice(0, 8);
}

const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
export const isId = (v: unknown): v is string => typeof v === 'string' && UUID.test(v);

/** Every person's photos sit under their own ID, so nobody can be handed a link to someone else's. */
export const publicId = (user: string, id: string) => `pandf/${user}/${id}`;

/** What the browser sends along with the file. The size limit is signed in, so it can't be left out. */
export async function uploadForm(a: Account, user: string, id: string, now = Date.now()): Promise<Record<string, string>> {
  const params = {
    allowed_formats: 'jpg', overwrite: 'false', public_id: publicId(user, id), timestamp: String(Math.floor(now / 1000)),
    transformation: 'c_limit,h_1600,w_1600', type: 'authenticated',
  };
  return { ...params, api_key: a.key, signature: await signParams(params, a.secret) };
}

export async function viewUrl(a: Account, user: string, id: string, base = 'https://res.cloudinary.com'): Promise<string> {
  const path = `${publicId(user, id)}.jpg`;
  return `${base}/${a.cloud}/image/authenticated/s--${await signPath(path, a.secret)}--/v1/${path}`;
}

export async function destroyForm(a: Account, user: string, id: string, now = Date.now()): Promise<Record<string, string>> {
  const params = { invalidate: 'true', public_id: publicId(user, id), timestamp: String(Math.floor(now / 1000)), type: 'authenticated' };
  return { ...params, api_key: a.key, signature: await signParams(params, a.secret) };
}
