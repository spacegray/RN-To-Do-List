import { useState } from 'react';
import { dayKey, readDay } from '../lib/calendar';
import { round } from '../theme/styles';
import { font } from '../theme/tokens';
import { useTheme } from '../theme/useTheme';

/** The browser's own date picker, dressed as one of the app's fields. */
export function DayField({ day, onDay }: { day: number; onDay: (day: number) => void }) {
  const c = useTheme();
  const saved = dayKey(day);
  // a date is half-written while someone types it, so what's typed is kept until it's a whole one
  const [typed, setTyped] = useState<string | null>(null);
  return (
    <input
      type="date"
      aria-label="Day"
      value={typed ?? saved}
      onChange={(e) => { setTyped(e.target.value); const d = readDay(e.target.value); if (d !== null) onDay(d); }}
      onBlur={() => setTyped(null)}
      style={{ height: 42, minWidth: 150, boxSizing: 'border-box', padding: '0 12px', border: `2px solid ${c.edge}`, borderRadius: round(42), background: c.card, color: c.ink, colorScheme: c.mode, fontFamily: font.medium, fontSize: 16 }}
    />
  );
}
