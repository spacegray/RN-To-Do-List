import test from 'node:test';
import assert from 'node:assert/strict';
import { cleanCode, createKey, envelopeOf, envelopes, newCode, openWithPassword, readLocked, resetPassword, seal, unseal, withStray, type Secret } from '../src/lib/noteLock.ts';
import { fingerprint } from '../src/lib/noteFormat.ts';
import { newForm, readForm } from '../src/lib/noteForm.ts';
import { keepNoteDevice, noteToRow, rowToNote, type LocalNote } from '../src/lib/sync.ts';
import { toMarkdown, toJSON, buildExport } from '../src/lib/exportData.ts';

const body = 'Flights 420 ✈️\nhotel 610';
const secret: Secret = { body, format: { v: 1, h: fingerprint(body), lines: [{ n: 0, s: [{ f: 0, t: 7, b: 1 }] }] }, calc: [{ expr: '420 + 610', result: '1,030' }], form: null };

test('a locked note opens with its password and with nothing else', async () => {
  const { env, key } = await createKey('correct horse');
  const locked = await seal(key, env, secret);
  assert.ok(!/Flights|hotel|1,030|correct/.test(JSON.stringify(locked)), 'nothing readable is saved');
  assert.equal(await openWithPassword(envelopeOf(locked), 'correct hors'), null);
  const again = await openWithPassword(envelopeOf(locked), 'correct horse');
  assert.deepEqual(await unseal(again!, locked), secret);
  const other = await createKey('correct horse');
  assert.equal(await unseal(other.key, locked), null, 'the same password on another key opens nothing');
});

test('a changed or cut-off note is refused, not shown wrong', async () => {
  const { env, key } = await createKey('correct horse');
  const locked = await seal(key, env, secret);
  assert.equal(await unseal(key, { ...locked, d: (locked.d[0] === 'A' ? 'B' : 'A') + locked.d.slice(1) }), null);
  assert.equal(await unseal(key, { ...locked, d: locked.d.slice(0, 40) }), null);
  assert.equal(await unseal(key, { ...locked, d: '***' }), null);
});

test('the recovery code sets a new password; the old password and code stop working', async () => {
  const first = await createKey('old password', 1000);
  const locked = await seal(first.key, first.env, secret);
  assert.equal(await resetPassword(first.env, newCode(), 'new password'), null);
  const next = (await resetPassword(first.env, first.code.toLowerCase().replaceAll('-', ' '), 'new password', 2000))!;
  assert.equal(next.env.kid, first.env.kid);
  assert.notEqual(next.code, first.code);
  assert.equal(await openWithPassword(next.env, 'old password'), null);
  assert.equal(await resetPassword(next.env, first.code, 'x'.repeat(8)), null);
  assert.deepEqual(await unseal((await openWithPassword(next.env, 'new password'))!, locked), secret, 'the note itself did not need changing');
  // a note still carrying the old password (from a device that was offline) doesn't bring it back
  const found = envelopes([{ locked }, { locked: { ...locked, ...next.env } }, { locked: null }, {}]);
  assert.deepEqual(found, [next.env]);
});

test('recovery codes are six groups of four and forgive how they are typed', () => {
  const code = newCode();
  assert.match(code, /^([0-9A-HJKMNP-TV-Z]{4}-){5}[0-9A-HJKMNP-TV-Z]{4}$/);
  assert.notEqual(newCode(), code);
  assert.equal(cleanCode(' o1il-2222-3333-4444-5555-6666 '), '011122223333444455556666');
  assert.equal(cleanCode('K7MP-3XWD'), null);
  assert.equal(cleanCode('U222-2222-3333-4444-5555-6666'), null);
});

const local = (extra: Partial<LocalNote>): LocalNote => ({
  id: '11111111-1111-4111-8111-111111111111', title: 'Trip budget', body: '', format: null, calc: null, reminder: null, pinned: false,
  createdAt: 1000, updatedAt: 2000, changedAt: 3000, notifId: null, fired: false, ...extra,
});

test('locked notes sync as they are, and unlocking one clears it on the server', async () => {
  const { env, key } = await createKey('correct horse');
  const locked = await seal(key, env, secret);
  const row = noteToRow(local({ locked }), 'user');
  assert.ok(!/Flights|1,030/.test(JSON.stringify(row)));
  const back = rowToNote(JSON.parse(JSON.stringify(row))).item;
  assert.deepEqual(await unseal(key, back.locked!), secret);
  assert.equal(noteToRow(local({}), 'user').locked, null);
  // a new password isn't an edit; new text is
  assert.equal(keepNoteDevice(local({ locked: { ...locked, at: 9 }, updatedAt: 9000 }), local({ locked })).updatedAt, 2000);
  assert.equal(keepNoteDevice(local({ locked: await seal(key, env, secret), updatedAt: 9000 }), local({ locked })).updatedAt, 9000);
});

test('damaged lock data is not treated as a locked note', async () => {
  const { env, key } = await createKey('correct horse');
  const locked = await seal(key, env, secret);
  assert.deepEqual(readLocked(locked), locked);
  for (const bad of [null, undefined, 'x', [], {}, { ...locked, v: 2 }, { ...locked, d: 1 }, { ...locked, pw: null }, { ...locked, pw: { ...locked.pw, n: 1e12 } }]) assert.equal(readLocked(bad), null);
});

test('text an older app added beside a locked note is kept', () => {
  assert.equal(withStray(secret, { body: '', calc: null }), secret);
  assert.equal(withStray(secret, { body: 'late idea', calc: null }).body, `${body}\n\nlate idea`);
});

test('downloads say a note is locked instead of showing it empty', () => {
  const note = { title: 'Trip budget', body: '', calc: null, locked: true, reminder: null, pinned: false, createdAt: 1, changedAt: 2 };
  const d = buildExport({ lists: [], tasks: [], notes: [note], settings: {}, account: null, from: 'device' });
  assert.match(toMarkdown(d), /This note is locked/);
  assert.equal(JSON.parse(toJSON(d)).notes[0].locked, true);
});

test('a locked template keeps its boxes, and text added beside it goes under Notes', async () => {
  const { env, key } = await createKey('correct horse');
  const made = newForm('split');
  const locked = await seal(key, env, { ...made, format: null, calc: null });
  assert.ok(!JSON.stringify(locked).includes('person pays') && !JSON.stringify(locked).includes('"split"'));
  const secret = (await unseal(key, locked))!;
  assert.deepEqual(secret.form, made.form);
  const both = withStray(secret, { body: 'from an older app', calc: null });
  assert.equal(both.form!.notes, 'from an older app');
  assert.deepEqual(readForm(both.form, both.body), both.form);
  assert.equal(withStray({ body: 'a', format: null, calc: null }, { body: 'b', calc: null }).form, null);
});
