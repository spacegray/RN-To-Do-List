import test from 'node:test';
import assert from 'node:assert/strict';
import { fit, maskRatio, MAX_PHOTOS, photoProblem, readPhotos } from '../src/lib/photos.ts';
import { applyPull, fillNote, keepNoteDevice, noteToRow, rowToNote, type LocalNote } from '../src/lib/sync.ts';
import { destroyForm, isId, publicId, signParams, signPath, uploadForm, viewUrl } from '../supabase/functions/photos/cloudinary.ts';

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const user = id(900);
const photo = (n: number) => ({ id: id(n), w: 1600, h: 1200, frame: 'tape' as const });
const note = (over: Partial<LocalNote> = {}): LocalNote => ({ id: id(500), title: 'Trip', body: '', calc: null, reminder: null, pinned: false, updatedAt: 1000, createdAt: 1000, changedAt: 1000, notifId: null, fired: false, ...over });

test('photos are read back safely: bad ones are left out, repeats and extras too', () => {
  assert.equal(readPhotos(null), null);
  assert.equal(readPhotos([]), null);
  assert.equal(readPhotos({ id: id(1) }), null);
  assert.equal(readPhotos([{ ...photo(1), id: '../other/1' }, { ...photo(2), w: 0 }, null, 'x']), null);
  assert.deepEqual(readPhotos([photo(1), photo(1)]), [photo(1)]);
  assert.equal(readPhotos(Array.from({ length: 14 }, (_, i) => photo(i)))!.length, MAX_PHOTOS);
  assert.equal(readPhotos([{ ...photo(1), frame: 'huge' }])![0].frame, 'tape');
  assert.equal(readPhotos([{ ...photo(1), caption: '  ' }])![0].caption, undefined);
  const long = readPhotos([{ ...photo(1), caption: '🌴'.repeat(130) }])![0].caption!;
  assert.equal(long, '🌴'.repeat(120));
});

test('pictures shrink to 1600 on the long side and never grow', () => {
  assert.deepEqual(fit(4032, 3024), { w: 1600, h: 1200 });
  assert.deepEqual(fit(3024, 4032), { w: 1200, h: 1600 });
  assert.deepEqual(fit(800, 600), { w: 800, h: 600 });
  assert.deepEqual(fit(20000, 3), { w: 1600, h: 1 });
});

test('frames keep a photo close to its own shape, within limits', () => {
  assert.equal(maskRatio({ w: 4, h: 3, frame: 'tape' }), 4 / 3);
  assert.equal(maskRatio({ w: 1, h: 9, frame: 'round' }), 3 / 4);
  assert.equal(maskRatio({ w: 9, h: 1, frame: 'full' }), 21 / 9);
});

test('photos sync with their note', () => {
  const row = noteToRow(note({ photos: [photo(1)] }), user);
  assert.deepEqual(row.photos, [photo(1)]);
  assert.deepEqual(rowToNote(row).item.photos, [photo(1)]);
  assert.equal(noteToRow(note(), user).photos, null);
  const newer = { ...note({ photos: [photo(1)] }), changedAt: 2000, updatedAt: 2000 };
  assert.equal(keepNoteDevice(newer, note()).updatedAt, 2000, 'a new photo counts as an edit');
});

test('a note saved by an older app gets its photos back; ones removed here stay removed', () => {
  const pull = (mine: LocalNote) => applyPull([mine], [{ item: note({ photos: [photo(1)] }), deleted: false }], {}, keepNoteDevice, fillNote);
  assert.deepEqual(pull(note()).items[0].photos, [photo(1)]);
  assert.equal(pull(note({ photos: null })).items[0].photos, null);
  assert.equal(pull(note({ changedAt: 5000, photos: null })).items[0].photos, null);
});

test("signatures match Cloudinary's own worked examples", async () => {
  assert.equal(await signPath('c_fill,w_300,h_250/e_grayscale/sample-authenticated.png', 'abcd'), 'iDy_JeBq');
  assert.equal(await signParams({ timestamp: '1315060510', public_id: 'sample_image', eager: 'w_400,h_300,c_pad|w_260,h_200,c_crop' }, 'abcd'), 'bfd09f95f331f558cbd1320e67aa8d488770583e');
});

test('uploads are private, sized and tied to the person; the secret never leaves', async () => {
  const a = { cloud: 'demo', key: '123', secret: 'very-secret' };
  const form = await uploadForm(a, user, id(1), 1_700_000_000_000);
  assert.equal(form.type, 'authenticated');
  assert.equal(form.public_id, `pandf/${user}/${id(1)}`);
  assert.equal(form.overwrite, 'false');
  assert.equal(form.transformation, 'c_limit,h_1600,w_1600');
  const url = await viewUrl(a, user, id(1));
  assert.match(url, /^https:\/\/res\.cloudinary\.com\/demo\/image\/authenticated\/s--[\w-]{8}--\/v1\/pandf\//);
  assert.notEqual(url, await viewUrl(a, id(901), id(1)));
  assert.ok(!JSON.stringify([form, url, await destroyForm(a, user, id(1))]).includes('very-secret'));
  assert.ok(isId(id(1)) && !isId(`${id(1)}/../x`) && !isId(5));
  assert.equal(publicId('a', 'b'), 'pandf/a/b');
});

test('every reason has something to say', () => {
  for (const why of ['type', 'today', 'full', 'closed', 'not set up', 'signin', '', 'offline']) assert.match(photoProblem(why), /\.$/);
});
