// Draws Plan & Figure's brand assets as SVG and renders PNGs with headless Chrome (so the real fonts are used).
// Run: node scripts/render-brand.mjs   (needs Google Chrome installed; writes into assets/, public/ and assets/brand/)
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { glyphPath } from './glyph-path.mjs';

const ROOT = resolve(import.meta.dirname, '..');
const CHROME = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const FONTS = 'https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:wght@700;800&family=JetBrains+Mono:wght@400;600&display=block';

const INK = '#111111', PAPER = '#FFFDF6', LIME = '#D8F55B', CORAL = '#FF5E57', PINK = '#FFB3D1', NIGHT = '#0E0D14';
const VIOLET = '#4B2BFF', HOLE = '#D650C4', RULE = '#DCE6F2', CREAM = '#F4F1EA', SAGE = '#A3B8A2';

const grad = (id) => `<linearGradient id="${id}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${VIOLET}"/><stop offset=".55" stop-color="#B84AA8"/><stop offset="1" stop-color="${CORAL}"/></linearGradient>`;
const grid = (id, size, op = 0.07) => `<pattern id="${id}" width="${size}" height="${size}" patternUnits="userSpaceOnUse"><path d="M${size} 0H0V${size}" fill="none" stroke="${INK}" stroke-opacity="${op}" stroke-width="${size / 28}"/></pattern>`;
const bgGlow = (id) => `<radialGradient id="${id}" cx="1" cy="0" r="1.05"><stop offset="0" stop-color="#C7A5F2"/><stop offset=".45" stop-color="#E9C6E4" stop-opacity=".75"/><stop offset="1" stop-color="${SAGE}" stop-opacity="0"/></radialGradient>`;

// The brand's "&", taken from the font as a shape (so it needs no font to show), centred on (cx, cy) at height h.
const AMP = glyphPath(join(ROOT, 'node_modules/@expo-google-fonts/bricolage-grotesque/800ExtraBold/BricolageGrotesque_800ExtraBold.ttf'), '&');
function amp(cx, cy, h, fill = INK) {
  const { xMin, xMax, yMin, yMax } = AMP.box, k = h / (yMax - yMin);
  return `<path transform="translate(${cx} ${cy}) scale(${k}) translate(${-(xMin + xMax) / 2} ${(yMin + yMax) / 2})" d="${AMP.d}" fill="${fill}"/>`;
}

/** The primary mark: the "&" calculator key, a lime key with a black offset shadow (120-unit box). */
function markBody({ rounded = true } = {}) {
  if (!rounded) return `<rect width="120" height="120" fill="${LIME}"/>${amp(60, 60, 76)}`;
  return `<rect x="15" y="15" width="98" height="98" rx="24" fill="${INK}"/>
  <rect x="9" y="9" width="98" height="98" rx="24" fill="${LIME}" stroke="${INK}" stroke-width="6"/>${amp(58, 58, 62)}`;
}
const markSvg = (opts) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">${markBody(opts)}</svg>`;

/** The landing's cluster: notepad, calculator, sticky note and pencil coin (236 × 150 box, like the app). */
function cluster() {
  const sh = (x, y, w, h, r, rot, cx, cy, fill, inner = '') => `<g transform="rotate(${rot} ${cx} ${cy})">
    <rect x="${x + 3}" y="${y + 3}" width="${w}" height="${h}" rx="${r}" fill="${INK}"/>
    <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="${INK}" stroke-width="2"/>${inner}</g>`;
  const lines = Array.from({ length: 9 }, (_, k) => `<line x1="19" x2="113" y1="${30 + k * 11}" y2="${30 + k * 11}" stroke="${RULE}" stroke-width="1"/>`).join('');
  const holes = [0, 1, 2].map((k) => `<circle cx="${52 + k * 21}" cy="${17.5}" r="3.5" fill="${HOLE}" stroke="${INK}" stroke-width="1.5"/>`).join('');
  const notepad = sh(18, 8, 96, 120, 12, -10, 66, 68, PAPER, `${lines}<line x1="32" x2="32" y1="9" y2="127" stroke="${PINK}" stroke-width="2"/>${holes}`);
  const keys = Array.from({ length: 9 }, (_, k) => {
    const col = k % 3, row = Math.floor(k / 3);
    const x = 104 + col * 22, y = 37 + row * 18;
    const fill = k === 8 ? CORAL : col === 2 ? PINK : 'none';
    return `<rect x="${x}" y="${y}" width="18" height="14" rx="4" fill="${fill}" ${col === 2 ? '' : `stroke="${CREAM}" stroke-width="1.5"`}/>`;
  }).join('');
  const calc = sh(96, 0, 82, 110, 12, 9, 137, 55, NIGHT,
    `<rect x="104" y="8" width="66" height="22" rx="5" fill="none" stroke="${CREAM}" stroke-width="1.5"/>
     <text x="165" y="23.5" text-anchor="end" font-family="JetBrains Mono" font-weight="600" font-size="12" fill="${CREAM}">42</text>${keys}`);
  const sticky = sh(56, 82, 112, 62, 12, -4, 112, 113, LIME,
    `<text x="65" y="103" font-family="Bricolage Grotesque" font-weight="800" font-size="13" fill="${INK}">Water plants</text>
     <text x="65" y="120" font-family="JetBrains Mono" font-size="11" fill="${INK}">7:00 pm</text>`);
  const pencil = `<g transform="rotate(12 196 112)">
    <circle cx="199" cy="115" r="22" fill="${INK}"/><circle cx="196" cy="112" r="22" fill="${CORAL}" stroke="${INK}" stroke-width="2"/>
    <g transform="translate(186 102) scale(0.83)" fill="none" stroke="${INK}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M4 20h4L18.5 9.5a2.83 2.83 0 0 0-4-4L4 16v4"/><path d="M13.5 6.5l4 4"/></g></g>`;
  return notepad + calc + sticky + pencil;
}

/** App icon: the "&" key filling a lime square on a faint grid (full bleed; phones round the corners). */
function sceneIconSvg({ transparent = false, safe = 1 } = {}) {
  const bg = transparent ? '' : `<rect width="1024" height="1024" fill="${LIME}"/><rect width="1024" height="1024" fill="url(#gp)"/>`;
  const h = 600 * safe;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024"><defs>${grid('gp', 64, 0.08)}</defs>${bg}
    ${amp(512 + 0.05 * h, 512 + 0.05 * h, h, VIOLET)}${amp(512, 512, h)}</svg>`;
}

/** Favicon: the lime key with a bold "&", readable at 16 px. */
const miniSvg = () => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">
  <rect x="4" y="4" width="112" height="112" rx="28" fill="${LIME}" stroke="${INK}" stroke-width="8"/>${amp(60, 60, 78)}</svg>`;

/** Android monochrome icon: the "&" in one colour on transparent. */
const monoSvg = () => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 120 120">${amp(60, 60, 54, '#000')}</svg>`;

/** Link preview card, 1200 × 630, in the landing's style. */
function ogSvg() {
  const s = 2.15;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 630"><defs>${bgGlow('glow')}${grid('gp', 32, 0.06)}${grad('mg')}</defs>
  <rect width="1200" height="630" fill="${SAGE}"/><rect width="1200" height="630" fill="url(#glow)"/><rect width="1200" height="630" fill="url(#gp)"/>
  <text x="84" y="104" font-family="JetBrains Mono" font-size="22" letter-spacing="7" fill="#2B2B2B">TASKS · CALCULATOR · NOTES</text>
  <text x="74" y="290" font-family="Bricolage Grotesque" font-weight="800" font-size="190" letter-spacing="-9" fill="${INK}">Plan</text>
  <g transform="translate(84 330)"><rect x="8" y="8" width="128" height="128" rx="30" fill="${INK}"/><rect width="128" height="128" rx="30" fill="${LIME}" stroke="${INK}" stroke-width="5"/>${amp(64, 64, 90)}</g>
  <text x="240" y="458" font-family="Bricolage Grotesque" font-weight="800" font-size="150" letter-spacing="-7" fill="${VIOLET}">Figure.</text>
  <text x="84" y="566" font-family="Bricolage Grotesque" font-weight="700" font-size="25" fill="${INK}">Smart lists, a calculator tape, notes that remind you.</text>
  <g transform="translate(640 150) scale(${s})">${cluster()}</g>
  <g transform="translate(1062 34) scale(0.85)">${markBody()}</g>
  <rect x="902" y="540" width="252" height="50" rx="25" fill="${INK}"/><rect x="898" y="536" width="252" height="50" rx="25" fill="${CREAM}" stroke="${INK}" stroke-width="3"/>
  <text x="1024" y="569" text-anchor="middle" font-family="Bricolage Grotesque" font-weight="800" font-size="21" fill="${INK}">planandfigure.com</text></svg>`;
}

// ---- rendering ----------------------------------------------------------------------------------------------------

const work = mkdtempSync(join(tmpdir(), 'pf-brand-'));
function png(svg, out, w, h = w, transparent = false) {
  const html = join(work, `${out.replace(/[^a-z0-9]/gi, '_')}.html`);
  writeFileSync(html, `<!doctype html><html><head><link rel="stylesheet" href="${FONTS}"><style>html,body{margin:0;background:${transparent ? 'transparent' : '#fff'}}svg{display:block;width:${w}px;height:${h}px}</style></head><body>${svg}</body></html>`);
  const dest = join(ROOT, out);
  mkdirSync(resolve(dest, '..'), { recursive: true });
  execFileSync(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--force-device-scale-factor=1', `--window-size=${w},${h}`,
    '--virtual-time-budget=6000', ...(transparent ? ['--default-background-color=00000000'] : []), `--screenshot=${dest}`, `file://${html}`], { stdio: 'ignore' });
  console.log('wrote', out);
}
function file(text, out) { const dest = join(ROOT, out); mkdirSync(resolve(dest, '..'), { recursive: true }); writeFileSync(dest, text); console.log('wrote', out); }

// sources (kept so the art can be edited later)
file(markSvg(), 'assets/brand/mark.svg');
file(miniSvg(), 'assets/brand/favicon.svg');
file(sceneIconSvg(), 'assets/brand/app-icon.svg');
file(ogSvg(), 'assets/brand/share.svg');

// web
file(miniSvg(), 'public/favicon.svg');
png(miniSvg(), 'public/favicon-32.png', 32, 32, true);
png(sceneIconSvg(), 'public/apple-touch-icon.png', 180);
// public/og.png is now the three-phone share photo (2400 x 1260, made from app screenshots), not this drawing
png(ogSvg(), 'assets/brand/share-illustration.png', 1200, 630);
png(markSvg(), 'public/brand/mark-192.png', 192, 192, true);

// Google Auth Platform logo (square, 120 px; no transparency, so it sits on lime)
png(markSvg({ rounded: false }), 'assets/brand/google-logo-120.png', 120);

// app (Expo)
png(miniSvg(), 'assets/favicon.png', 48, 48, true);
png(sceneIconSvg(), 'assets/icon.png', 1024);
png(markSvg(), 'assets/splash-icon.png', 1024, 1024, true);
png(sceneIconSvg({ transparent: true, safe: 0.62 }), 'assets/android-icon-foreground.png', 1024, 1024, true);
png(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512"><defs>${grid('gp', 32, 0.08)}</defs><rect width="512" height="512" fill="${LIME}"/><rect width="512" height="512" fill="url(#gp)"/></svg>`, 'assets/android-icon-background.png', 512);
png(monoSvg(), 'assets/android-icon-monochrome.png', 432, 432, true);
