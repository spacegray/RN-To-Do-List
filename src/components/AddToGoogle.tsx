import { Text } from 'react-native';
import { Bouncy } from './Bouncy';
import { linkProps } from './Links';
import { useTheme } from '../theme/useTheme';
import { font, radius, stroke } from '../theme/tokens';
import { themed } from '../theme/styles';
import { addLink } from '../lib/googleCalendar';
import { useGoogleCalendar } from '../store/googleCalendar';

/** Opens Google's new-event page with a dated task filled in. Hidden while tasks are sent by themselves: it would be there twice. */
export function AddToGoogle({ id, title, due }: { id: string; title: string; due: number }) {
  const c = useTheme();
  const owner = useGoogleCalendar((s) => s.owner);
  const sending = useGoogleCalendar((s) => s.sending);
  if (sending) return null;
  return (
    <Bouncy {...linkProps(addLink({ id, title, due }, owner))} accessibilityLabel={`Add ${title} to Google Calendar`}
      style={[styles.pill, { borderColor: c.edge, backgroundColor: c.card }]}>
      <Text style={[styles.text, { color: c.ink }]}>Add to Google Calendar</Text>
    </Bouncy>
  );
}

const styles = themed({
  pill: { minHeight: 40, paddingHorizontal: 12, borderWidth: stroke, borderRadius: radius.pill, justifyContent: 'center', alignSelf: 'flex-start' },
  text: { fontFamily: font.bold, fontSize: 13 },
});
