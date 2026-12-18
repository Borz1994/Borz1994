import { Alert, Linking } from 'react-native';
import { THEMES } from '../data/themes';
import { findNextBlock } from './blocks';

export const INTERNAL_VOCAB = 'internal:vocab';

export function normalizeLink(raw) {
  const url = String(raw || '').trim();
  if (!url) return '';
  if (url.startsWith('internal:')) return url;
  // Hat schon ein Schema (https:, spotify:, whatsapp: …)? Sonst https:// davor.
  return /^[a-z][a-z0-9+.-]*:/i.test(url) ? url : `https://${url}`;
}

// Öffnet die verknüpfte App. "internal:vocab" springt direkt in den nächsten Vokabel-Block.
export async function openTaskLink(task, { navigation, learned, d }) {
  const url = normalizeLink(task.link);
  if (!url) return false;
  if (url === INTERNAL_VOCAB) {
    const next = findNextBlock(
      THEMES.map((theme) => theme.id),
      learned || {}
    );
    if (next) navigation.navigate('Flashcards', { themeId: next.themeId, blockIndex: next.blockIndex });
    else navigation.navigate('Tabs', { screen: 'Themen' });
    return true;
  }
  try {
    await Linking.openURL(url);
    return true;
  } catch (e) {
    Alert.alert(d.linkFailedTitle, d.linkFailedBody(url));
    return false;
  }
}
