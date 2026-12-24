import { Linking, Platform, Text, View, type GestureResponderEvent } from 'react-native';
import { useTheme } from '../theme/useTheme';
import { font, radius, stroke } from '../theme/tokens';
import { themed } from '../theme/styles';
import { linkParts, linksIn, siteName } from '../lib/links';

/** A real link on the web (so it can be copied or opened in a new tab); anywhere else, a tap opens the browser. */
export const linkProps = (url: string) => (Platform.OS === 'web'
  ? {
    href: url, hrefAttrs: { target: '_blank', rel: 'noopener noreferrer' },
    onClick: (e: GestureResponderEvent) => e.stopPropagation(), // opening a link shouldn't also open the task
  } as object
  : { accessibilityRole: 'link' as const, onPress: () => { Linking.openURL(url).catch(() => {}); } });

/** Words with any links in them underlined and tappable. Goes inside a <Text>. */
export function LinkedWords({ children }: { children: string }) {
  const c = useTheme();
  return linkParts(children).map((p, i) => (p.url
    ? <Text key={i} {...linkProps(p.url)} style={{ color: c.violet, textDecorationLine: 'underline' }}>{p.text}</Text>
    : p.text));
}

/** While the words are being edited: a field can't hold a live link, so each one gets a button under it. */
export function OpenLinks({ text }: { text: string }) {
  const c = useTheme();
  const urls = linksIn(text).slice(0, 3);
  if (!urls.length) return null;
  return (
    <View style={styles.row}>
      {urls.map((url) => (
        <Text key={url} {...linkProps(url)}
          // pressing it mustn't blur the field first: that closes the editor, and the link with it
          {...(Platform.OS === 'web' ? ({ onMouseDown: (e: { preventDefault: () => void }) => e.preventDefault() } as object) : {})}
          accessibilityLabel={`Open ${siteName(url)}`} numberOfLines={1}
          style={[styles.link, { color: c.ink, borderColor: c.edge, backgroundColor: c.card }]}>
          Open {siteName(url)} ↗
        </Text>
      ))}
    </View>
  );
}

const styles = themed({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  link: { fontFamily: font.bold, fontSize: 13, lineHeight: 18, borderWidth: stroke, borderRadius: radius.pill, paddingHorizontal: 12, paddingVertical: 9, maxWidth: '100%', overflow: 'hidden' },
});
