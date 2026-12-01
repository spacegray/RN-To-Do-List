import { Linking } from 'react-native';

/** The privacy policy and terms live on the website as plain pages (public/privacy.html, public/terms.html). */
export const SITE = 'https://daypad.vercel.app';
export const openLegal = (page: 'privacy' | 'terms') => { Linking.openURL(`${SITE}/${page}`).catch(() => {}); };
