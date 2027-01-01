import Svg, { Circle, Path } from 'react-native-svg';
import { isLedger } from '../theme/look';

type P = { size?: number; color: string };

/** How lines are drawn: round and sturdy in Playful, fine with square ends in Ledger. */
const pen = (w: number, size: number) => (isLedger()
  ? { strokeWidth: Math.max(size < 18 ? 1.6 : 1.35, w - 0.5), strokeLinecap: 'square', strokeLinejoin: 'miter' } as const
  : { strokeWidth: w, strokeLinecap: 'round', strokeLinejoin: 'round' } as const);

/** Ledger's own drawings of the icons seen most. */
const FINE = {
  bag: 'M4 8h16v11.500H4zM9 8V4.500h6V8M4 13h16',
  bill: 'M3.500 6.500h17v11h-17zM12 6.500v11M6.500 12h2M15.500 12h2',
  bin: 'M5 7h14M9.500 7V4.500h5V7M6.500 7l1 13h9l1-13M10.500 11v5M13.500 11v5',
  cal: 'M4 6h16v14H4zM4 10.5h16M8 3.5V7M16 3.5V7',
  calc: 'M5.5 3.5h13v17h-13zM8.5 7h7v3h-7zM8.5 14h1M12 14h1M15 14h.5M8.5 17h1M12 17h1M15 17h.5',
  clock: 'M12 4a8 8 0 100 16 8 8 0 000-16zM12 8v4.500l3 1.500',
  docs: 'M3.5 6h6l2 2.5h9v11h-17z',
  exp: 'M14 4h6v6M10 20H4v-6M20 4l-7 7M4 20l7-7',
  house: 'M4 11l8-7 8 7M6 9.500v10.500h12V9.500M10 20v-5.500h4V20',
  mic: 'M9.500 4.500h5v9h-5zM6.500 11.500c0 7 11 7 11 0M12 17v3.500',
  note: 'M6 3.5h12v17H6zM9 8h6M9 12h6M9 16h3.5',
  pen: 'M4.500 19.500l1-4L16 5l3 3L8.500 18.500zM14 7l3 3',
  pin: 'M12 21c4.500-5 6.500-8 6.500-11a6.500 6.500 0 10-13 0c0 3 2 6 6.500 11zM12 12a2 2 0 100-4 2 2 0 000 4z',
  plus: 'M12 5v14M5 12h14',
  rec: 'M6 3.500h12v17l-2-1.500-2 1.500-2-1.500-2 1.500-2-1.500-2 1.500zM9 8h6M9 12h6',
  tasks: 'M4 6l1.5 1.5L8 5M4 12l1.5 1.5L8 11M4 18l1.5 1.5L8 17M12 6.5h8M12 12.5h8M12 18.5h8',
  theme: 'M4 4h7v16H4zM11 12l5-7 4.500 3.500L11 20M7.500 16.500v.5',
  user: 'M12 11.5a4 4 0 100-8 4 4 0 000 8zM4.5 20.5c.6-4 3.6-6 7.5-6s6.900 2 7.500 6',
};
function Fine({ d, size, color }: { d: string; size: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} {...pen(1.75, size)}>
      <Path d={d} />
    </Svg>
  );
}
export const Clock = ({ size = 15, color }: P) => <Fine d={FINE.clock} size={size} color={color} />;
/** A task's priority: filled for high, paler for low. */
export const Flag = ({ size = 18, color, filled, faint }: P & { filled?: boolean; faint?: boolean }) => (
  <Svg width={size} height={size} viewBox="0 0 24 24" fill={filled ? color : 'none'} stroke={color} opacity={faint ? 0.5 : 1} {...pen(1.75, size)}>
    <Path d="M6 20.500V4.500h11.500l-3 4 3 4H6" />
  </Svg>
);
export const Plus = ({ size = 20, color }: P) => <Fine d={FINE.plus} size={size} color={color} />;

/** Small stroke icons (24-unit grid) plus the GitHub and LinkedIn marks. */
export function Pencil({ size = 16, color }: P) {
  if (isLedger()) return <Fine d={FINE.pen} size={size} color={color} />;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} {...pen(1.75, size)}>
      <Path d="M4 20h4L18.5 9.5a2.83 2.83 0 0 0-4-4L4 16v4" />
      <Path d="M13.5 6.5l4 4" />
    </Svg>
  );
}

export function Check({ size = 16, color }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} {...pen(3, size)}>
      <Path d="M5 12.5l4.5 4.5L19 7.5" />
    </Svg>
  );
}

/** Two arrows chasing each other: get the newest. */
export function SyncIcon({ size = 16, color }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} {...pen(1.9, size)}>
      <Path d="M20 5v5h-5M4 19v-5h5M19.2 10A7.6 7.6 0 0 0 5.6 8M4.8 14a7.6 7.6 0 0 0 13.6 2" />
    </Svg>
  );
}

/** A picture with a sun and hills. */
export function PhotoIcon({ size = 18, color }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} {...pen(1.75, size)}>
      <Path d="M6 4h12a2.5 2.5 0 0 1 2.5 2.5v11A2.5 2.5 0 0 1 18 20H6a2.5 2.5 0 0 1-2.5-2.5v-11A2.5 2.5 0 0 1 6 4zM4 17l4.8-4.8a1.5 1.5 0 0 1 2.1 0L18 19.5M14.5 15.5l1.4-1.4a1.5 1.5 0 0 1 2.1 0l2 2" />
      <Circle cx={15.5} cy={8.7} r={1.4} />
    </Svg>
  );
}

export function Trash({ size = 16, color }: P) {
  if (isLedger()) return <Fine d={FINE.bin} size={size} color={color} />;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} {...pen(1.75, size)}>
      <Path d="M4 7h16M10 11v6M14 11v6M5 7l1 12a2 2 0 0 0 2 2h8a2 2 0 0 0 2-2l1-12M9 7V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v3" />
    </Svg>
  );
}

export function Mail({ size = 20, color }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M3 7a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7z" />
      <Path d="M3 7l9 6 9-6" />
    </Svg>
  );
}

export function ChevronUp({ size = 22, color }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} {...pen(2, size)}>
      <Path d="M6 15l6-6 6 6" />
    </Svg>
  );
}

export function GitHub({ size = 20, color }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill={color}>
      <Path d="M12 .3a12 12 0 0 0-3.8 23.4c.6.1.8-.3.8-.6v-2.2c-3.3.7-4-1.4-4-1.4-.6-1.4-1.4-1.8-1.4-1.8-1-.7.1-.7.1-.7 1.2.1 1.8 1.2 1.8 1.2 1 1.8 2.8 1.3 3.5 1 .1-.8.4-1.3.7-1.6-2.7-.3-5.5-1.3-5.5-6 0-1.2.5-2.3 1.3-3.1-.2-.4-.6-1.6.1-3.2 0 0 1-.3 3.3 1.2a11.5 11.5 0 0 1 6 0C17.3 4 18.3 4.3 18.3 4.3c.7 1.6.2 2.8.1 3.2.8.8 1.3 1.9 1.3 3.2 0 4.6-2.8 5.6-5.5 5.9.4.4.8 1.1.8 2.2v3.3c0 .3.2.7.8.6A12 12 0 0 0 12 .3" />
    </Svg>
  );
}

export function LinkedIn({ size = 20, color }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill={color}>
      <Path d="M20.45 20.45h-3.56v-5.57c0-1.33-.02-3.04-1.85-3.04-1.85 0-2.14 1.45-2.14 2.94v5.67H9.35V9h3.41v1.56h.05c.48-.9 1.64-1.85 3.37-1.85 3.6 0 4.27 2.37 4.27 5.46v6.28zM5.34 7.43a2.06 2.06 0 1 1 0-4.13 2.06 2.06 0 0 1 0 4.13zM7.12 20.45H3.56V9h3.56v11.45zM22.22 0H1.77C.79 0 0 .77 0 1.73v20.54C0 23.23.79 24 1.77 24h20.45c.98 0 1.78-.77 1.78-1.73V1.73C24 .77 23.2 0 22.22 0z" />
    </Svg>
  );
}

export function Bell({ size = 16, color }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} {...pen(1.75, size)}>
      <Path d="M10 5a2 2 0 1 1 4 0a7 7 0 0 1 4 6v3a4 4 0 0 0 2 3H4a4 4 0 0 0 2-3v-3a7 7 0 0 1 4-6" />
      <Path d="M9 17v1a3 3 0 0 0 6 0v-1" />
    </Svg>
  );
}

/** Music note: sound effects */
export function Note({ size = 16, color }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} {...pen(1.75, size)}>
      <Path d="M9 17V5l11-2v12M9 9l11-2" />
      <Circle cx={6.5} cy={17} r={2.5} />
      <Circle cx={17.5} cy={15} r={2.5} />
    </Svg>
  );
}

export function Moon({ size = 16, color }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} {...pen(1.75, size)}>
      <Path d="M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z" />
    </Svg>
  );
}

/** A screen with orbs on it: the screen saver */
export function Saver({ size = 16, color }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} {...pen(1.75, size)}>
      <Path d="M5.5 4h13A2.5 2.5 0 0 1 21 6.5v8a2.5 2.5 0 0 1-2.5 2.5h-13A2.5 2.5 0 0 1 3 14.5v-8A2.5 2.5 0 0 1 5.5 4zM9 21h6" />
      <Circle cx={9.3} cy={11.3} r={2.2} />
      <Circle cx={14.8} cy={8.8} r={1.4} />
    </Svg>
  );
}

export function Calc({ size = 16, color }: P) {
  if (isLedger()) return <Fine d={FINE.calc} size={size} color={color} />;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} {...pen(1.75, size)}>
      <Path d="M6 3h12a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2z" />
      <Path d="M8 7.5h8" />
      <Path d="M8.2 12h.01M12 12h.01M15.8 12h.01M8.2 16.2h.01M12 16.2h.01M15.8 16.2h.01" strokeWidth={2.4} />
    </Svg>
  );
}

export function ListCheck({ size = 16, color }: P) {
  if (isLedger()) return <Fine d={FINE.tasks} size={size} color={color} />;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} {...pen(1.75, size)}>
      <Path d="M3.5 5.5l1.5 1.5l2.5-2.5M3.5 11.5l1.5 1.5l2.5-2.5M3.5 17.5l1.5 1.5l2.5-2.5M11 6h9M11 12h9M11 18h9" />
    </Svg>
  );
}

/** Up and down arrows: swap the two currencies. */
export function Swap({ size = 18, color }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} {...pen(1.9, size)}>
      <Path d="M8 4v15M4 8l4-4l4 4M16 20V5M12 16l4 4l4-4" />
    </Svg>
  );
}

export function Palette({ size = 20, color, paint }: P & { /** the landing keeps its painter's palette */ paint?: boolean }) {
  if (isLedger() && !paint) return <Fine d={FINE.theme} size={size} color={color} />;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} {...(paint ? { strokeWidth: 1.7, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const } : pen(1.7, size))}>
      <Path d="M12 21a9 9 0 0 1 0-18c4.97 0 9 3.58 9 8c0 1.06-.47 2.08-1.32 2.83c-.84.75-1.98 1.17-3.18 1.17h-2.5a2 2 0 0 0-1 3.75a1.3 1.3 0 0 1-1 2.25" />
      <Path d="M7.5 10.5a1 1 0 1 0 2 0a1 1 0 1 0-2 0M11.5 7.5a1 1 0 1 0 2 0a1 1 0 1 0-2 0M15.5 10.5a1 1 0 1 0 2 0a1 1 0 1 0-2 0" />
    </Svg>
  );
}

export function Close({ size = 18, color }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} {...pen(1.9, size)}>
      <Path d="M6 6l12 12M18 6L6 18" />
    </Svg>
  );
}

export function Floppy({ size = 18, color }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} {...pen(1.75, size)}>
      <Path d="M6 4h10l4 4v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2" />
      <Path d="M10 14a2 2 0 1 0 4 0a2 2 0 1 0-4 0M14 4v4H8V4" />
    </Svg>
  );
}

export function Expand({ size = 16, color }: P) {
  if (isLedger()) return <Fine d={FINE.exp} size={size} color={color} />;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} {...pen(1.75, size)}>
      <Path d="M15 4h5v5M9 20H4v-5M20 4l-6 6M4 20l6-6" />
    </Svg>
  );
}

/** A small window in front of a bigger one */
export function PopOut({ size = 16, color }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} {...pen(1.75, size)}>
      <Path d="M20 9V6a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v10a2 2 0 0 0 2 2h4M13 13h7a1 1 0 0 1 1 1v5a1 1 0 0 1-1 1h-7a1 1 0 0 1-1-1v-5a1 1 0 0 1 1-1z" />
    </Svg>
  );
}

export function Collapse({ size = 16, color }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} {...pen(1.75, size)}>
      <Path d="M14 10h5M14 10V5M10 14H5M10 14v5M14 10l6-6M10 14l-6 6" />
    </Svg>
  );
}

export function User({ size = 20, color }: P) {
  if (isLedger()) return <Fine d={FINE.user} size={size} color={color} />;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} {...pen(1.75, size)}>
      <Path d="M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8z" />
      <Path d="M4.5 20a7.5 7.5 0 0 1 15 0" />
    </Svg>
  );
}

export function LogOut({ size = 18, color }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} {...pen(1.75, size)}>
      <Path d="M14 4h4a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-4" />
      <Path d="M9 16l-4-4 4-4M5 12h11" />
    </Svg>
  );
}

/** Google's "G" in its own colours, as Google's sign-in branding rules ask. */
export function GoogleG({ size = 18 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 48 48">
      <Path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <Path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <Path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <Path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </Svg>
  );
}

/** A wall calendar: a solid top with two rings, and days below, so it reads as one even when it's small. */
export function CalendarIcon({ size = 18, color }: P) {
  if (isLedger()) return <Fine d={FINE.cal} size={size} color={color} />;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} {...pen(1.75, size)}>
      <Path d="M5.5 5h13A1.5 1.5 0 0 1 20 6.5V10H4V6.5A1.5 1.5 0 0 1 5.5 5z" fill={color} />
      <Path d="M4 10v9.5A1.5 1.5 0 0 0 5.5 21h13a1.5 1.5 0 0 0 1.5-1.5V10M8 2.5V5M16 2.5V5" />
      <Path d="M8.5 14h.01M12 14h.01M15.5 14h.01M8.5 17.5h.01M12 17.5h.01" strokeWidth={2.4} />
    </Svg>
  );
}

/** Settings: two sliders. (A gear would look like the sun on the light and dark switch.) */
export function Sliders({ size = 18, color }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} {...pen(1.9, size)}>
      <Path d="M3 7.5h8M18 7.5h3M3 16.5h3M13 16.5h8" />
      <Path d="M11.5 7.5a3 3 0 1 0 6 0 3 3 0 1 0-6 0zM6.5 16.5a3 3 0 1 0 6 0 3 3 0 1 0-6 0z" />
    </Svg>
  );
}

export function Chevron({ size = 16, color, dir = 'right' }: P & { dir?: 'left' | 'right' }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} {...pen(2, size)}>
      <Path d={dir === 'right' ? 'M9 6l6 6-6 6' : 'M15 6l-6 6 6 6'} />
    </Svg>
  );
}

export function Grip({ size = 16, color }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill={color}>
      <Path d="M9 5.5a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0zM9 12a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0zM9 18.5a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0zM18 5.5a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0zM18 12a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0zM18 18.5a1.5 1.5 0 1 1-3 0 1.5 1.5 0 0 1 3 0z" />
    </Svg>
  );
}

export function Save({ size = 18, color }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} {...pen(1.75, size)}>
      <Path d="M5 4h11l4 4v11a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1zM8 4v5h7V4M8 20v-6h8v6" />
    </Svg>
  );
}

export function Download({ size = 18, color }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M12 4v11M7 10l5 5 5-5M5 20h14" />
    </Svg>
  );
}

export function AlignIcon({ size = 18, color, to }: P & { to: 'left' | 'center' | 'right' }) {
  const short = { left: 'M4 12h9', center: 'M7.5 12h9', right: 'M11 12h9' }[to];
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} {...pen(1.75, size)}>
      <Path d={`M4 6h16${short}M4 18h16`} />
    </Svg>
  );
}

export function HighlighterIcon({ size = 20, color, tip }: P & { tip: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} {...pen(1.7, size)}>
      <Path d="M3 21.5h18" stroke={tip} strokeWidth={4} />
      <Path d="M9 11l-3 3v3h4l3-3" />
      <Path d="M20 8l-6 6-5-5 6-6z" />
    </Svg>
  );
}

export function BackIcon({ size = 20, color }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} {...pen(1.9, size)}>
      <Path d="M15 5l-7 7 7 7" />
    </Svg>
  );
}

export function Dots({ size = 20, color }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill={color}>
      <Circle cx={5} cy={12} r={2.2} /><Circle cx={12} cy={12} r={2.2} /><Circle cx={19} cy={12} r={2.2} />
    </Svg>
  );
}

export function Mic({ size = 20, color }: P) {
  if (isLedger()) return <Fine d={FINE.mic} size={size} color={color} />;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} {...pen(1.75, size)}>
      <Path d="M12 3a3 3 0 0 1 3 3v5a3 3 0 0 1-6 0V6a3 3 0 0 1 3-3z" />
      <Path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21M8.5 21h7" />
    </Svg>
  );
}

export function Lock({ size = 18, color, open = false }: P & { open?: boolean }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} {...pen(1.75, size)}>
      <Path d="M7 11h10a2.5 2.5 0 0 1 2.5 2.5v5A2.5 2.5 0 0 1 17 21H7a2.5 2.5 0 0 1-2.5-2.5v-5A2.5 2.5 0 0 1 7 11zM12 15v2" />
      <Path d={open ? 'M8 11V7a4 4 0 0 1 7.7-1.5' : 'M8 11V7a4 4 0 0 1 8 0v4'} />
    </Svg>
  );
}

/** A place on a map. */
export function MapPin({ size = 18, color }: P) {
  if (isLedger()) return <Fine d={FINE.pin} size={size} color={color} />;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} {...pen(1.75, size)}>
      <Path d="M12 21s7-6.2 7-11.5a7 7 0 0 0-14 0C5 14.800 12 21 12 21zM12 12a2.500 2.500 0 1 0 0-5 2.500 2.500 0 0 0 0 5z" />
    </Svg>
  );
}

export function Pin({ size = 18, color }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} {...pen(1.75, size)}>
      <Path d="M9 3h6M10 3v6l-3.5 4v2h11v-2L14 9V3M12 15v6" />
    </Svg>
  );
}

export function Page({ size = 18, color }: P) {
  if (isLedger()) return <Fine d={FINE.note} size={size} color={color} />;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} {...pen(1.75, size)}>
      <Path d="M5 4h14v16H5zM9 9h6M9 13h6" />
    </Svg>
  );
}

export function Folder({ size = 18, color }: P) {
  if (isLedger()) return <Fine d={FINE.docs} size={size} color={color} />;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} {...pen(1.75, size)}>
      <Path d="M3 7a2 2 0 0 1 2-2h4l2.5 3H19a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
    </Svg>
  );
}

export function Suitcase({ size = 18, color }: P) {
  if (isLedger()) return <Fine d={FINE.bag} size={size} color={color} />;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} {...pen(1.75, size)}>
      <Path d="M4 8h16v11H4zM9 8V5h6v3M4 13h16" />
    </Svg>
  );
}

export function Receipt({ size = 18, color }: P) {
  if (isLedger()) return <Fine d={FINE.rec} size={size} color={color} />;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} {...pen(1.75, size)}>
      <Path d="M6 3h12v18l-3-2-3 2-3-2-3 2zM9 8h6M9 12h6" />
    </Svg>
  );
}

export function House({ size = 18, color }: P) {
  if (isLedger()) return <Fine d={FINE.house} size={size} color={color} />;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} {...pen(1.75, size)}>
      <Path d="M4 11l8-7 8 7v9H4zM10 20v-6h4v6" />
    </Svg>
  );
}

export function Bill({ size = 18, color }: P) {
  if (isLedger()) return <Fine d={FINE.bill} size={size} color={color} />;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} {...pen(1.75, size)}>
      <Path d="M4 7h16v10H4zM12 7v10M7 12h2M15 12h2" />
    </Svg>
  );
}

export function Place({ size = 18, color }: P) {
  if (isLedger()) return <Fine d={FINE.pin} size={size} color={color} />;
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} {...pen(1.75, size)}>
      <Path d="M12 21s7-6 7-11a7 7 0 0 0-14 0c0 5 7 11 7 11zM12 8v4" />
    </Svg>
  );
}

export function Books({ size = 18, color }: P) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} {...pen(1.75, size)}>
      <Path d="M5 4v16M9.5 4v16M14 5l4 15M3 20h18" />
    </Svg>
  );
}

const SKY = {
  sun: 'M12 8a4 4 0 1 0 0 8a4 4 0 1 0 0-8M12 2.500v2M12 19.500v2M2.5 12h2M19.5 12h2M5.3 5.300l1.4 1.400M17.3 17.300l1.4 1.400M18.7 5.300l-1.4 1.400M6.7 17.300l-1.4 1.4',
  partly: 'M8 3v1.500M3.7 4.700l1 1M2 9h1.500M12.3 4.700l-1 1M5.2 11.800A4 4 0 1 1 11.7 7.600M9 20a4 4 0 0 1-.3-8a5.2 5.2 0 0 1 10 1.200A3.5 3.5 0 0 1 18 20z',
  cloud: 'M7 18.500a4.2 4.2 0 0 1-.3-8.400a5.8 5.8 0 0 1 11.2 1.400A3.6 3.6 0 0 1 17.5 18.500z',
  fog: 'M7 14a4 4 0 0 1-.2-8a5.5 5.5 0 0 1 10.6 1.300A3.4 3.4 0 0 1 17 14M4 17.500h16M7 21h10',
  rain: 'M7 14.500a4 4 0 0 1-.2-8a5.5 5.5 0 0 1 10.6 1.300A3.4 3.4 0 0 1 17 14.500zM8 18l-1 3M12.5 18l-1 3M17 18l-1 3',
  snow: 'M7 14.500a4 4 0 0 1-.2-8a5.5 5.5 0 0 1 10.6 1.300A3.4 3.4 0 0 1 17 14.500zM8 18.500h.01M12 18.500h.01M16 18.500h.01M10 21.500h.01M14 21.500h.01',
  storm: 'M7 14.500a4 4 0 0 1-.2-8a5.5 5.5 0 0 1 10.6 1.300A3.4 3.4 0 0 1 17 14.500M13 11.500l-3 5h4l-3 5',
};
/** The weather: one icon for each sky in lib/weather. */
export function SkyIcon({ sky, size = 16, color }: P & { sky: keyof typeof SKY }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} {...pen(1.7, size)}>
      <Path d={SKY[sky]} />
    </Svg>
  );
}

export function Arrow({ size = 18, color, dir }: P & { dir: 'up' | 'down' }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} {...pen(2, size)}>
      <Path d={dir === 'up' ? 'M12 19V5M6 11l6-6 6 6' : 'M12 5v14M6 13l6 6 6-6'} />
    </Svg>
  );
}
