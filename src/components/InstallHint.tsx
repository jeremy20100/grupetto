import { useEffect, useState } from 'react';
import { Platform, Pressable, Text, View } from 'react-native';
import { t } from '../i18n';
import { BORDER, C, F } from '../theme';

// Site web ouvert dans le navigateur du téléphone : propose d'installer le bouton « app » (jamais forcé)
const web = Platform.OS === 'web' && typeof window !== 'undefined';
const ua = web ? navigator.userAgent : '';
const isIOS = /iphone|ipad|ipod/i.test(ua);
const isAndroid = /android/i.test(ua);
const standalone = web && (window.matchMedia?.('(display-mode: standalone)').matches || (navigator as any).standalone === true);
export const canSuggestInstall = web && (isIOS || isAndroid) && !standalone;

// Chrome Android fournit une installation en un clic : on garde l'événement dès le chargement
let deferred: any = null;
const subs = new Set<() => void>();
if (web) {
  window.addEventListener('beforeinstallprompt', (e: any) => { e.preventDefault(); deferred = e; subs.forEach((f) => f()); });
  window.addEventListener('appinstalled', () => { deferred = null; subs.forEach((f) => f()); });
}

// Croix : caché pour toute la session du navigateur (revient à la prochaine ouverture de l'app)
const KEY = 'grupetto.installHidden';
let hiddenThisVisit = web && (() => { try { return sessionStorage.getItem(KEY) === '1'; } catch { return false; } })();
const hideForSession = () => { hiddenThisVisit = true; try { sessionStorage.setItem(KEY, '1'); } catch {} };

export function InstallHint({ style, bar }: { style?: any; bar?: boolean }) {
  const [, force] = useState(0);
  const [open, setOpen] = useState(false);
  const [hidden, setHidden] = useState(hiddenThisVisit);
  useEffect(() => { const f = () => force((n) => n + 1); subs.add(f); return () => { subs.delete(f); }; }, []);
  if (!canSuggestInstall || hidden) return null;

  // Chrome Android : installation en un clic. Sinon : la marche à suivre s'affiche sur une ligne, sans pop-up.
  const install = async () => {
    if (deferred) { deferred.prompt(); try { await deferred.userChoice; } catch {} deferred = null; force((n) => n + 1); }
    else setOpen((o) => !o);
  };
  const how = isIOS ? t('Partager ⬆︎ puis « Sur l\'écran d\'accueil »') : t('Menu ⋮ puis « Ajouter à l\'écran d\'accueil »');

  return (
    <View style={[bar
      ? { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.card, borderBottomWidth: BORDER, borderBottomColor: C.ink, paddingVertical: 10, paddingLeft: 14, paddingRight: 10 }
      : { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.card, borderWidth: BORDER, borderColor: C.ink, borderRadius: 14, paddingVertical: 12, paddingLeft: 14, paddingRight: 10 }, style]}>
      <Pressable onPress={install} accessibilityRole="button" style={{ flex: 1 }}>
        <Text style={{ fontFamily: F.bold, fontSize: 14, color: C.ink, textDecorationLine: 'underline' }}>📲 {t('Installer l\'app sur ton téléphone')}</Text>
        {open && <Text style={{ fontFamily: F.medium, fontSize: 13, color: C.muted, marginTop: 3 }}>{how}</Text>}
      </Pressable>
      <Pressable onPress={() => { hideForSession(); setHidden(true); }} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('Plus tard')} style={{ width: 24, alignItems: 'center' }}>
        <Text style={{ fontFamily: F.bold, fontSize: 18, color: C.muted }}>×</Text>
      </Pressable>
    </View>
  );
}
