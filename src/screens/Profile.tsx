import { Image as XImage } from 'expo-image';
import { CENTER } from '../layout';
import { useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Brut, Button, PressCard } from '../components/ui';
import { ScoringExplainer } from '../components/Scoring';
import { IconArrow } from '../components/Icons';
import { ContactButton } from '../components/Contact';
import { PlayerAvatar, avatarUrl, setMyAvatar, useAvatars } from '../components/PlayerAvatar';
import { HELP, NEWS, useNews, WhatsNewSlides } from '../components/WhatsNew';
import { useEffect } from 'react';
import { supabase, type League } from '../lib';
import { setLang, t, useLang, type Lang } from '../i18n';
import { BORDER, C, F } from '../theme';
import { s } from '../styles';

export function Profile({ name, email, league, userId }: { name: string; email?: string; league: League; userId: string }) {
  const insets = useSafeAreaInsets();
  const lang = useLang();
  const [help, setHelp] = useState(false);
  const [helpSlides, setHelpSlides] = useState(false);
  const [news, setNews] = useState(false);
  const { seenInProfile } = useNews();
  const avatarOf = useAvatars(league.id);
  const [picker, setPicker] = useState(false);
  const [seeds, setSeeds] = useState<string[]>([]);
  const [saving, setSaving] = useState<string | null>(null);
  const [avErr, setAvErr] = useState(false);
  const roll = () => setSeeds(Array.from({ length: 12 }, () => Math.random().toString(36).slice(2, 10)));
  const choose = async (seed: string) => {
    setSaving(seed); setAvErr(false);
    const err = await setMyAvatar(seed, league.id);
    setSaving(null);
    if (err) setAvErr(true); else setPicker(false);
  };
  useEffect(() => { seenInProfile(); }, []);
  return (
    <ScrollView style={s.screen} contentContainerStyle={[CENTER, { paddingTop: insets.top + 12, paddingHorizontal: 20, paddingBottom: 120, gap: 16 }]}>
      <Text style={s.h1}>{t('Profil')}</Text>
      <Brut>
        <View style={[s.row, { gap: 14 }]}>
          <Pressable onPress={() => { roll(); setPicker(true); }} accessibilityRole="button" accessibilityLabel={t('Changer mon avatar')}>
            <PlayerAvatar seed={avatarOf(userId)} size={72} />
            <View style={{ position: 'absolute', right: -4, bottom: -4, width: 28, height: 28, borderRadius: 14, borderWidth: BORDER, borderColor: C.ink, backgroundColor: '#FFD84D', alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontSize: 13 }}>✏️</Text>
            </View>
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={s.label}>{t('PSEUDO')}</Text>
            <Text style={[s.h2, { marginTop: 4 }]}>{name}</Text>
            <Text style={[s.muted, { marginTop: 6 }]} numberOfLines={1}>{email}</Text>
          </View>
        </View>
      </Brut>
      <Modal visible={picker} transparent animationType="fade" onRequestClose={() => setPicker(false)} statusBarTranslucent>
        <Pressable onPress={() => setPicker(false)} style={{ flex: 1, backgroundColor: 'rgba(17,17,17,0.5)', justifyContent: 'center', padding: 20 }}>
          <Pressable onPress={() => {}} style={{ width: '100%', maxWidth: 440, alignSelf: 'center', backgroundColor: C.bg, borderRadius: 20, borderWidth: BORDER, borderColor: C.ink, padding: 18 }}>
            <View style={[s.row, { justifyContent: 'space-between' }]}>
              <Text style={s.h2}>{t('Choisis ta tête 🎨')}</Text>
              <Pressable onPress={() => setPicker(false)} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('Fermer')}>
                <Text style={{ fontFamily: F.bold, fontSize: 18, color: C.ink }}>✕</Text>
              </Pressable>
            </View>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 14, justifyContent: 'center' }}>
              {seeds.map((sd) => (
                <Pressable key={sd} onPress={() => choose(sd)} disabled={!!saving} style={{ opacity: saving && saving !== sd ? 0.4 : 1 }}>
                  <View style={{ width: 84, height: 84, borderRadius: 42, borderWidth: BORDER, borderColor: C.ink, overflow: 'hidden', backgroundColor: C.card }}>
                    <XImage source={{ uri: avatarUrl(sd) }} style={{ width: '100%', height: '100%' }} contentFit="cover" transition={150} />
                  </View>
                </Pressable>
              ))}
            </View>
            {avErr && <Text style={{ fontFamily: F.semi, fontSize: 13, color: C.error, marginTop: 10, textAlign: 'center' }}>{t("L'avatar n'a pas pu être enregistré. Réessaie dans un instant.")}</Text>}
            <View style={{ marginTop: 14 }}>
              <Button label={t('🎲 Au hasard')} onPress={roll} bg="#FFD84D" />
            </View>
          </Pressable>
        </Pressable>
      </Modal>
      <Brut bg={C.brandSoft}>
        <Text style={s.label}>{t('LIGUE')}</Text>
        <Text style={[s.h3, { marginTop: 4 }]}>{league.name}</Text>
        <Text style={{ fontFamily: F.num, fontSize: 18, letterSpacing: 3, marginTop: 4 }}>{league.code}</Text>
      </Brut>
      {/* Nouveautés : résumé + slides à revoir */}
      <Brut bg="#FFF3C4">
        <Text style={s.label}>{t('NOUVEAUTÉS')}</Text>
        <Text style={[s.h2, { marginTop: 4 }]}>{t('Quoi de neuf ? ✨')}</Text>
        <View style={{ gap: 6, marginTop: 10 }}>
          {NEWS().map((n) => (
            <Text key={n.title} style={{ fontFamily: F.semi, fontSize: 14, color: C.ink }}>{n.icon}  {n.title}</Text>
          ))}
        </View>
        <View style={{ marginTop: 14 }}>
          <Button label={t('Voir les modifs 👀')} onPress={() => setNews(true)} bg="#FFD84D" />
        </View>
      </Brut>
      <WhatsNewSlides visible={news} onClose={() => setNews(false)} />
      {/* Langue de l'app */}
      <Brut>
        <Text style={s.label}>{t('LANGUE')}</Text>
        <View style={[s.row, { gap: 10, marginTop: 10 }]}>
          {([['fr', 'Français'], ['en', 'English']] as [Lang, string][]).map(([k, label]) => (
            <Pressable key={k} onPress={() => setLang(k)} accessibilityRole="radio" accessibilityState={{ selected: lang === k }}
              style={{ flex: 1, height: 46, borderRadius: 12, borderWidth: BORDER, borderColor: C.ink, alignItems: 'center', justifyContent: 'center', backgroundColor: lang === k ? '#FFD84D' : C.card }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                <XImage source={{ uri: `https://flagcdn.com/w80/${k === 'fr' ? 'fr' : 'gb'}.png` }} style={{ width: 26, height: 18, borderRadius: 3, borderWidth: 1.5, borderColor: C.ink }} contentFit="cover" cachePolicy="memory-disk" />
                <Text style={{ fontFamily: lang === k ? F.bold : F.semi, fontSize: 15, color: C.ink }}>{label}</Text>
              </View>
            </Pressable>
          ))}
        </View>
      </Brut>
      {/* Aide : comment on marque des points */}
      <View style={{ gap: 8 }}>
        <Text style={s.label}>{t('AIDE')}</Text>
        <PressCard onPress={() => setHelpSlides(true)}>
          <View style={[s.row, { justifyContent: 'space-between', gap: 10 }]}>
            <Text style={[s.h3, { flexShrink: 1 }]}>{t('Comment battre tout le monde ? 😈')}</Text>
            <IconArrow size={16} />
          </View>
        </PressCard>
      </View>
      <WhatsNewSlides visible={helpSlides} onClose={() => setHelpSlides(false)} slides={HELP()} label={t('AIDE')}
        extra={{ label: t('Voir le barème détaillé'), onPress: () => { setHelpSlides(false); setHelp(true); } }} />
      <Modal visible={help} animationType="slide" onRequestClose={() => setHelp(false)} statusBarTranslucent>
        <ScrollView style={s.screen} contentContainerStyle={[CENTER, { paddingTop: insets.top + 12, paddingHorizontal: 20, paddingBottom: 60, gap: 12 }]}>
          <View style={[s.row, { justifyContent: 'space-between', gap: 10 }]}>
            <Text style={s.h1}>{t('Aide')}</Text>
            <Pressable onPress={() => setHelp(false)} accessibilityRole="button" accessibilityLabel={t('Fermer')} hitSlop={8}
              style={{ width: 40, height: 40, borderRadius: 12, borderWidth: BORDER, borderColor: C.ink, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontFamily: F.bold, fontSize: 18, color: C.ink }}>✕</Text>
            </Pressable>
          </View>
          <ScoringExplainer />
        </ScrollView>
      </Modal>
      <View style={{ marginTop: 8 }}>
        <Button label={t('Se déconnecter')} ghost onPress={() => supabase.auth.signOut()} />
      </View>
      <ContactButton name={name} block />
    </ScrollView>
  );
}
