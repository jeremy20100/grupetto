import { Platform, useWindowDimensions } from 'react-native';

// Site sur ordi : menu à gauche + contenu centré. Mobile / app : plein écran.
export const SIDEBAR = 260;
export const CONTENT_MAX = 720;
export function useLayout() {
  const { width } = useWindowDimensions();
  const wide = Platform.OS === 'web' && width >= 900;
  const contentW = wide ? Math.min(width - SIDEBAR, CONTENT_MAX) : Math.min(width, 520);
  return { wide, contentW };
}
