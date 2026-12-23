/**
 * iPhones and iPads: Safari opens a downloaded PDF in place of the app, with no button to keep it. Their share sheet has
 * "Save to Files" instead. (iPads call themselves Macs, but Macs have no touch screen.)
 */
export function isAppleTouch(nav: { userAgent: string; maxTouchPoints?: number } | undefined = typeof navigator === 'undefined' ? undefined : navigator): boolean {
  if (!nav?.userAgent) return false;
  return /iPhone|iPad|iPod/.test(nav.userAgent) || (/Macintosh/.test(nav.userAgent) && (nav.maxTouchPoints ?? 0) > 1);
}
