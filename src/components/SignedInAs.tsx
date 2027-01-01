import { Text, type StyleProp, type TextStyle } from 'react-native';
import { useAuth } from '../store/auth';
import { leaveAccount } from '../store/account';

/** Under the landing's buttons: whose account this is, and a way to sign in with another. Leaving is the same as signing
    out in the account sheet: changes are saved first, then this device is cleared and the ways in come back. */
export function SignedInAs({ style, linkStyle }: { style: StyleProp<TextStyle>; linkStyle: StyleProp<TextStyle> }) {
  const email = useAuth((s) => s.session?.user.email);
  const here = useAuth((s) => !!s.session);
  const busy = useAuth((s) => s.busy);
  if (!here) return null;
  return (
    <Text style={style}>
      {email ? <>Signed in as {email}{'\n'}</> : null}
      <Text accessibilityRole="button" aria-disabled={busy} onPress={() => { if (!useAuth.getState().busy) void leaveAccount(false, true); }} style={linkStyle}>
        {busy ? 'Signing out…' : 'Use a different account'}
      </Text>
    </Text>
  );
}
