import { Text } from 'react-native';
import { Bouncy } from './Bouncy';
import { useTheme } from '../theme/useTheme';
import { font, radius, stroke } from '../theme/tokens';
import { themed } from '../theme/styles';
import { reminderLabel } from '../lib/emailReminders';
import { useEmailReminders } from '../store/emailReminders';

/** "Email me: off / when it's due / 1 hour before / 1 day before", for tasks with a due date. */
export function EmailMe({ taskId }: { taskId: string }) {
  const c = useTheme();
  const minutes = useEmailReminders((s) => s.byTask[taskId]);
  const available = useEmailReminders((s) => s.available);
  if (!available) return null;
  const on = minutes !== undefined;
  const label = reminderLabel(minutes);
  return (
    <Bouncy accessibilityRole="button" accessibilityLabel={`Email me: ${label}. Change`} onPress={() => { void useEmailReminders.getState().cycle(taskId); }}
      style={[styles.pill, { borderColor: c.edge, backgroundColor: on ? c.lime : c.card }]}>
      <Text style={[styles.text, { color: on ? c.onLime : c.ink }]}>{on ? `Email: ${label.toLowerCase()}` : 'Email me: off'}</Text>
    </Bouncy>
  );
}

const styles = themed({
  pill: { minHeight: 40, paddingHorizontal: 12, borderWidth: stroke, borderRadius: radius.pill, justifyContent: 'center', alignSelf: 'flex-start' },
  text: { fontFamily: font.bold, fontSize: 13 },
});
