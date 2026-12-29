/** Where a picture goes so it fills a box, like CSS `object-fit: cover`. `fx` and `fy` (0 to 1) say which part stays in view. */
export function cover(box: { w: number; h: number }, pic: { w: number; h: number }, fx = 0.5, fy = 0.5) {
  const k = Math.max(box.w / pic.w, box.h / pic.h);
  const width = pic.w * k;
  const height = pic.h * k;
  return { width, height, left: (box.w - width) * fx, top: (box.h - height) * fy };
}
