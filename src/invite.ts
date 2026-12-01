import { Platform } from 'react-native';

// Lien d'invitation : …/grupetto/?ligue=CODE. Le code est gardé jusqu'à l'inscription,
// puis pré-remplit (et propose) la ligue à rejoindre.
export const SITE_URL = 'https://jeremy20100.github.io/grupetto/';
const KEY = 'grupetto.pendingLeague';
const web = Platform.OS === 'web' && typeof window !== 'undefined';

if (web) {
  try {
    const url = new URL(window.location.href);
    const c = (url.searchParams.get('ligue') || '').trim().toUpperCase();
    if (/^[A-Z0-9]{6}$/.test(c)) {
      localStorage.setItem(KEY, c);
      url.searchParams.delete('ligue');
      window.history.replaceState(null, '', url.pathname + (url.search || '') + url.hash);
    }
  } catch {}
}

export function getPendingLeague(): string | null {
  if (!web) return null;
  try { return localStorage.getItem(KEY); } catch { return null; }
}
export function clearPendingLeague() {
  if (!web) return;
  try { localStorage.removeItem(KEY); } catch {}
}
export const inviteUrl = (code: string) => `${SITE_URL}?ligue=${code}`;
