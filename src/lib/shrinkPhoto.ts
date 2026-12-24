import { fit } from './photos';

/**
 * Web: redraws a picture at a sensible size as a new JPEG. Redrawing is also what removes everything hidden in the
 * original file, such as where it was taken. Throws "type" when the browser can't open it.
 */
export async function shrinkPhoto(file: Blob): Promise<{ blob: Blob; w: number; h: number }> {
  let pic: ImageBitmap;
  try { pic = await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { throw new Error('type'); }
  const { w, h } = fit(pic.width, pic.height);
  const canvas = document.createElement('canvas');
  canvas.width = w; canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('type');
  ctx.fillStyle = '#fff'; // see-through pictures would turn black
  ctx.fillRect(0, 0, w, h);
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(pic, 0, 0, w, h);
  pic.close();
  const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/jpeg', 0.84));
  canvas.width = 0; // frees the memory straight away, which phones are short of
  if (!blob) throw new Error('type');
  return { blob, w, h };
}
