/*
 * Installing the website as an app. Chrome and Edge can do it from a button; every other browser has its own menu for it,
 * so people get the steps for theirs. No React Native imports, so this runs under `node --test`.
 */
export type Steps = { where: string; steps: string[] };

/** `touch` is navigator.maxTouchPoints: an iPad says it's a Mac, but a Mac has no touch screen. */
export function installSteps(ua: string, touch: number): Steps {
  if (/iPhone|iPod|iPad/.test(ua) || (/Macintosh/.test(ua) && touch > 1)) {
    return { where: /iPhone|iPod/.test(ua) ? 'On your iPhone' : 'On your iPad', steps: ['Tap the Share button in your browser. In some versions it’s behind the ··· button.', 'Choose “Add to Home Screen”. You may need to scroll down to find it.', 'Tap “Add”.'] };
  }
  if (/Android/.test(ua)) {
    return { where: 'On your Android phone or tablet', steps: ['Open your browser’s menu.', 'Choose “Install app” or “Add to Home screen”.', 'Confirm to finish.'] };
  }
  if (/Firefox\//.test(ua)) {
    return { where: 'On your computer', steps: ['Open planandfigure.com in Chrome, Edge or Safari. Firefox may not be able to install it.', 'Choose “Download the app” there.'] };
  }
  if (/Macintosh/.test(ua) && /Safari\//.test(ua) && !/Chrome|Chromium|Edg\//.test(ua)) {
    return { where: 'In Safari on your Mac', steps: ['Open the File menu at the top of the screen.', 'Choose “Add to Dock”. It needs macOS Sonoma or newer.', 'Click “Add”.'] };
  }
  return { where: 'On your computer', steps: ['Look for the install icon at the right end of the address bar.', 'If it isn’t there, open the browser’s menu and look for “Install Plan & Figure”.', 'If you’ve installed it already, open it from your apps.'] };
}
