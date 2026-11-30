import { useEffect, useState } from 'react';
import { Modal, Platform, Pressable, Text, View } from 'react-native';
import { t } from '../i18n';
import { BORDER, C, F, SHADOW } from '../theme';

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

  const install = async () => {
    if (deferred) { deferred.prompt(); try { await deferred.userChoice; } catch {} deferred = null; force((n) => n + 1); }
    else setOpen(true);
  };

  return (
    <>
      <View style={[bar
        ? { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.card, borderBottomWidth: BORDER, borderBottomColor: C.ink, paddingVertical: 8, paddingLeft: 14, paddingRight: 10 }
        : { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: C.card, borderWidth: BORDER, borderColor: C.ink, borderRadius: 14, paddingVertical: 10, paddingLeft: 12, paddingRight: 8 }, style]}>
        <PhoneIcon />
        <View style={{ flex: 1 }}>
          <Text style={{ fontFamily: F.bold, fontSize: 14, color: C.ink }}>{t('Installe Grupetto sur ton téléphone')}</Text>
          <Text style={{ fontFamily: F.medium, fontSize: 12, color: C.muted }}>{t('Un bouton sur l\'écran d\'accueil, en plein écran.')}</Text>
        </View>
        <Pressable onPress={install} accessibilityRole="button" style={{ height: 36, paddingHorizontal: 12, borderRadius: 10, borderWidth: BORDER, borderColor: C.ink, backgroundColor: '#FFD84D', justifyContent: 'center' }}>
          <Text style={{ fontFamily: F.bold, fontSize: 13, color: C.ink }}>{deferred ? t('Installer') : t('Comment ?')}</Text>
        </Pressable>
        <Pressable onPress={() => { hideForSession(); setHidden(true); }} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('Plus tard')} style={{ width: 24, alignItems: 'center' }}>
          <Text style={{ fontFamily: F.bold, fontSize: 18, color: C.muted }}>×</Text>
        </Pressable>
      </View>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <Pressable onPress={() => setOpen(false)} style={{ flex: 1, backgroundColor: 'rgba(17,17,17,0.45)', justifyContent: 'center', padding: 24 }}>
          <Pressable onPress={() => {}} style={{ maxWidth: 440, width: '100%', alignSelf: 'center' }}>
            <View style={{ marginRight: SHADOW, marginBottom: SHADOW }}>
              <View style={{ position: 'absolute', top: SHADOW, left: SHADOW, right: -SHADOW, bottom: -SHADOW, backgroundColor: C.ink, borderRadius: 20 }} />
              <View style={{ backgroundColor: C.bg, borderRadius: 20, borderWidth: BORDER, borderColor: C.ink, padding: 20, gap: 14 }}>
                <Text style={{ fontFamily: F.title, fontSize: 20, color: C.ink }}>{t('Le bouton « app » sur ton téléphone')}</Text>
                {[
                  { k: 'android', title: t('Android, avec Chrome'), body: t('Ouvre le lien, touche le menu ⋮, puis « Ajouter à l\'écran d\'accueil » ou « Installer l\'application ».') },
                  { k: 'ios', title: t('iPhone, avec Safari'), body: t('Ouvre le lien, touche le bouton Partager (carré avec flèche), puis « Sur l\'écran d\'accueil ».') },
                ].sort((a) => (a.k === 'ios') === isIOS ? -1 : 1).map((x, i) => (
                  <View key={x.k} style={{ borderWidth: BORDER, borderColor: C.ink, borderRadius: 14, padding: 12, backgroundColor: i === 0 ? '#FFF3C4' : C.card }}>
                    <Text style={{ fontFamily: F.bold, fontSize: 15, color: C.ink }}>{x.title}</Text>
                    <Text style={{ fontFamily: F.medium, fontSize: 14, color: '#444', marginTop: 4, lineHeight: 20 }}>{x.body}</Text>
                  </View>
                ))}
                <Pressable onPress={() => setOpen(false)} style={{ height: 46, borderRadius: 12, borderWidth: BORDER, borderColor: C.ink, backgroundColor: '#FFD84D', alignItems: 'center', justifyContent: 'center' }} accessibilityRole="button">
                  <Text style={{ fontFamily: F.bold, fontSize: 15, color: C.ink }}>{t('Compris')}</Text>
                </Pressable>
              </View>
            </View>
          </Pressable>
        </Pressable>
      </Modal>
    </>
  );
}

function PhoneIcon() {
  return (
    <View style={{ width: 26, height: 38, borderRadius: 6, borderWidth: BORDER, borderColor: C.ink, backgroundColor: '#E6F4D6', alignItems: 'center', justifyContent: 'center' }}>
      <View style={{ width: 12, height: 12, borderRadius: 3, borderWidth: 1.5, borderColor: C.ink, backgroundColor: '#FFD84D' }} />
    </View>
  );
}
