import { useEffect, useState } from 'react';
import { Modal, Pressable, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { t } from '../i18n';
import { Button } from './ui';
import { BORDER, C, F, SHADOW } from '../theme';

// Nouveautés : changer NEWS_VERSION (et NEWS) à chaque lot de modifs pour réafficher la pop-up et le « 1 » sur Profil
export const NEWS_VERSION = '2027-01-02b';
const POPUP_KEY = 'grupetto.news.popup';
const PROFILE_KEY = 'grupetto.news.profile';

export const NEWS = () => [
  { icon: '🚴‍♀️', bg: '#F3E1F7', title: t('Les courses femmes'), text: t('Les élites femmes arrivent dans Grupetto. Filtre Mixte, Hommes ou Femmes sur l’accueil et dans le classement de ta ligue.') },
  { icon: '🎨', bg: '#F3E1F7', title: t('Choisis ta tête'), text: t('Chaque joueur a maintenant un avatar dans la ligue. Va dans Profil et touche le tien pour le changer.') },
  { icon: '⏱️', bg: '#FFD84D', title: t('Le compte à rebours'), text: t('Sur la prochaine course, tu vois l’heure de départ et le temps qu’il te reste pour parier. Et ton prono, avec la photo du coureur.') },
  { icon: '✅', bg: '#C8EFC0', title: t('Fait ou À faire'), text: t('Chaque course te dit si ton prono est fait. En orange, il t’en manque un.') },
  { icon: '📅', bg: '#DCEBFA', title: t('Un vrai calendrier'), text: t('Les courses sont rangées par semaine, avec la date bien visible. Un départ inhabituel est signalé en orange.') },
  { icon: '📬', bg: '#FFE1C2', title: t('La vraie liste de départ'), text: t('Avant la course, c’est le top 40 UCI. La liste officielle arrive 1 à 3 h avant. Demande un mail et on te prévient dès qu’elle est là.') },
  { icon: '😬', bg: '#F9D0D0', title: t('Ton coureur ne part pas ?'), text: t('Tu reçois un mail pour changer ton prono avant le départ. Fini les points perdus bêtement.') },
  { icon: '🥇', bg: '#FFF3C4', title: t('La place de ton coureur'), text: t('Dans Pronos, tu vois où ton coureur a fini. Or, argent, bronze, et ça se voit tout de suite.') },
  { icon: '💡', bg: '#E6F4D6', title: t('Le barème dans Profil'), text: t('Comment on gagne des points ? La réponse est maintenant dans Profil, rubrique Aide.') },
];

// Petit magasin partagé : pop-up vue, nouveautés vues dans Profil
let state = { popup: false, badge: false, loaded: false };
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());
async function load(isNewUser: boolean) {
  if (state.loaded) return;
  state.loaded = true;
  if (isNewUser) {                      // un nouveau joueur n'a rien à « revoir »
    await Promise.all([AsyncStorage.setItem(POPUP_KEY, NEWS_VERSION), AsyncStorage.setItem(PROFILE_KEY, NEWS_VERSION)]).catch(() => {});
    return;
  }
  const [p, b] = await Promise.all([AsyncStorage.getItem(POPUP_KEY), AsyncStorage.getItem(PROFILE_KEY)]).catch(() => [NEWS_VERSION, NEWS_VERSION]);
  state = { ...state, popup: p !== NEWS_VERSION, badge: b !== NEWS_VERSION };
  emit();
}
export function useNews(createdAt?: string) {
  const [, force] = useState(0);
  useEffect(() => {
    const f = () => force((x) => x + 1);
    subs.add(f);
    load(!!createdAt && createdAt.slice(0, 10) >= NEWS_VERSION);
    return () => { subs.delete(f); };
  }, [createdAt]);
  return {
    popup: state.popup, badge: state.badge,
    closePopup: () => { state = { ...state, popup: false }; emit(); AsyncStorage.setItem(POPUP_KEY, NEWS_VERSION).catch(() => {}); },
    seenInProfile: () => { if (!state.badge) return; state = { ...state, badge: false }; emit(); AsyncStorage.setItem(PROFILE_KEY, NEWS_VERSION).catch(() => {}); },
  };
}

// Pastille rouge « 1 »
export function RedDot({ style }: { style?: object }) {
  return (
    <View style={[{ position: 'absolute', top: -6, right: -8, minWidth: 18, height: 18, borderRadius: 9, backgroundColor: C.error, borderWidth: 2, borderColor: C.card, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3 }, style]}>
      <Text style={{ fontFamily: F.bold, fontSize: 10, color: '#fff', lineHeight: 12 }}>1</Text>
    </View>
  );
}

export const HELP = () => [
  { icon: '🏁', bg: '#FFD84D', title: t('Choisir ton coureur'), text: t('Ouvre une course et touche « Choisir mon vainqueur ». Tu peux changer d’avis jusqu’au départ.') },
  { icon: '⏱️', bg: '#DCEBFA', title: t('Quand parier'), text: t('Les paris ouvrent quelques jours avant la course et ferment au départ. Le compte à rebours est sur l’accueil.') },
  { icon: '📋', bg: '#FFE1C2', title: t('La liste de départ'), text: t('Avant la course, c’est le top 40 UCI. La liste officielle arrive 1 à 3 h avant. Si ton coureur ne part pas, tu reçois un mail.') },
  { icon: '🥇', bg: '#FFF3C4', title: t('Les points'), text: t('Ton coureur gagne, tu prends le max. Il finit sur le podium ou dans le top 10, tu marques quand même.') },
  { icon: '🎲', bg: '#E6F4D6', title: t('Le bonus rareté'), text: t('Moins ta ligue a choisi ton coureur, plus tu gagnes. Seul sur ton coureur, tes points sont presque doublés.') },
  { icon: '👥', bg: '#F3E1F7', title: t('Ta ligue'), text: t('Partage le code de ta ligue pour inviter tes potes. Tu peux être dans plusieurs ligues en même temps.') },
  { icon: '🏆', bg: '#C8EFC0', title: t('Le classement'), text: t('Dans Ligue, tu vois le classement et les pronos de chaque joueur. Touche un joueur pour voir le détail.') },
];

// Slides (nouveautés, aide) : une carte par sujet, points de pagination, suivant / précédent
export function WhatsNewSlides({ visible, onClose, slides = NEWS(), label = t('NOUVEAUTÉS'), extra }: {
  visible: boolean; onClose: () => void; slides?: { icon: string; bg: string; title: string; text: string }[]; label?: string;
  extra?: { label: string; onPress: () => void };
}) {
  const [i, setI] = useState(0);
  useEffect(() => { if (visible) setI(0); }, [visible]);
  const sl = slides[i], last = i === slides.length - 1;
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: 'rgba(17,17,17,0.5)', justifyContent: 'center', padding: 24 }}>
        <View style={{ width: '100%', maxWidth: 420, alignSelf: 'center', marginRight: SHADOW, marginBottom: SHADOW }}>
          <View style={{ position: 'absolute', top: SHADOW, left: SHADOW, right: -SHADOW, bottom: -SHADOW, backgroundColor: C.ink, borderRadius: 22 }} />
          <View style={{ backgroundColor: C.bg, borderRadius: 22, borderWidth: BORDER, borderColor: C.ink, overflow: 'hidden' }}>
            <View style={{ backgroundColor: sl.bg, borderBottomWidth: BORDER, borderColor: C.ink, paddingTop: 16, paddingBottom: 22, alignItems: 'center' }}>
              <View style={{ alignSelf: 'stretch', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16 }}>
                <Text style={{ fontFamily: F.bold, fontSize: 12, letterSpacing: 1.2, color: C.ink }}>{label} · {i + 1}/{slides.length}</Text>
                <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('Fermer')}>
                  <Text style={{ fontFamily: F.bold, fontSize: 18, color: C.ink }}>✕</Text>
                </Pressable>
              </View>
              <View style={{ width: 96, height: 96, borderRadius: 48, backgroundColor: C.card, borderWidth: BORDER, borderColor: C.ink, alignItems: 'center', justifyContent: 'center', marginTop: 10 }}>
                <Text style={{ fontSize: 48 }}>{sl.icon}</Text>
              </View>
            </View>
            <View style={{ padding: 22, gap: 10 }}>
              <Text style={{ fontFamily: F.title, fontSize: 22, color: C.ink, lineHeight: 28 }}>{sl.title}</Text>
              <Text style={{ fontFamily: F.medium, fontSize: 15, color: '#444', lineHeight: 22, minHeight: 66 }}>{sl.text}</Text>
              <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 6, marginVertical: 6 }}>
                {slides.map((_, k) => (
                  <Pressable key={k} onPress={() => setI(k)} hitSlop={6}
                    style={{ width: k === i ? 22 : 8, height: 8, borderRadius: 4, borderWidth: 1.5, borderColor: C.ink, backgroundColor: k === i ? C.ink : 'transparent' }} />
                ))}
              </View>
              <Button label={last ? t("C'est parti ! 🚴") : t('Suivant →')} onPress={() => (last ? onClose() : setI(i + 1))} bg="#FFD84D" />
              {last && extra && <Button label={extra.label} onPress={extra.onPress} bg={C.card} />}
              {i > 0 && (
                <Pressable onPress={() => setI(i - 1)} style={{ height: 36, alignItems: 'center', justifyContent: 'center' }} accessibilityRole="button">
                  <Text style={{ fontFamily: F.bold, fontSize: 14, color: C.ink, textDecorationLine: 'underline' }}>{t('← Précédent')}</Text>
                </Pressable>
              )}
            </View>
          </View>
        </View>
      </View>
    </Modal>
  );
}
