import { StatusBar } from 'expo-status-bar';
import { loadLang, t, useLang } from './src/i18n';
import { SIDEBAR, useLayout } from './src/layout';
import { InstallHint } from './src/components/InstallHint';
import { useCallback, useEffect, useState, type ReactElement } from 'react';
import { Alert, Image, Pressable, Text, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFonts } from 'expo-font';
import { ArchivoBlack_400Regular } from '@expo-google-fonts/archivo-black';
import { Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold } from '@expo-google-fonts/inter';
import { SpaceGrotesk_700Bold } from '@expo-google-fonts/space-grotesk';
import type { Session } from '@supabase/supabase-js';
import { supabase, type League, type Race } from './src/lib';
import { BORDER, C, F } from './src/theme';
import { IconBike, IconCheckBox, IconTrophy, IconUser } from './src/components/Icons';
import { Login } from './src/screens/Login';
import { Landing } from './src/screens/Landing';
import { clearPendingLeague, getPendingLeague } from './src/invite';   // lit ?ligue=CODE dès l'ouverture
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Confirm } from './src/components/Confirm';
const LEAGUE_KEY = 'grupetto.league';
import { BikeLoader } from './src/components/BikeLoader';
import { Leagues } from './src/screens/Leagues';
import { Home } from './src/screens/Home';
import { RaceScreen } from './src/screens/RaceScreen';
import { MyBets } from './src/screens/MyBets';
import { LeagueScreen } from './src/screens/LeagueScreen';
import { Profile } from './src/screens/Profile';
import { RedDot, useNews, WhatsNewSlides } from './src/components/WhatsNew';

type Tab = 'courses' | 'pronos' | 'ligue' | 'profil';

function Shell({ session, league, name, onLeague, leagues, onSwitch, onJoined }: {
  session: Session; league: League; name: string; onLeague: (l: League) => void;
  leagues: { league: League; name: string }[]; onSwitch: (id: string) => void; onJoined: (l: League, n: string) => void;
}) {
  // ouvert depuis un lien d'invitation alors qu'on est déjà inscrit : on propose de rejoindre cette ligue en plus
  const [invite, setInvite] = useState<string | null>(() => {
    const c = getPendingLeague();
    if (c && leagues.some((m) => m.league.code === c)) { clearPendingLeague(); return null; }
    return c;
  });
  const [inviteErr, setInviteErr] = useState<string | null>(null);
  const acceptInvite = async () => {
    if (!invite) return;
    const { data: id, error } = await supabase.rpc('join_league', { p_code: invite, p_name: name });
    if (error) return setInviteErr(error.message.includes('inconnu') ? t('Code inconnu') : error.message);
    const { data } = await supabase.from('leagues').select('*').eq('id', id).single();
    clearPendingLeague(); setInvite(null);
    if (data) onJoined(data as League, name);
  };
  const inviteModal = (
    <Confirm visible={!!invite} title={t('Rejoindre une nouvelle ligue ?')} message={inviteErr ?? t('Tu as été invité dans une ligue de potes. Tu gardes tes autres ligues et tes pronos.')}
      confirmLabel={t('Rejoindre')} onConfirm={acceptInvite} onCancel={() => { clearPendingLeague(); setInvite(null); }} />
  );
  const insets = useSafeAreaInsets();
  const news = useNews(session.user.created_at);
  const newsModal = <WhatsNewSlides visible={news.popup} onClose={news.closePopup} />;
  const [tab, setTab] = useState<Tab>('courses');
  const [races, setRaces] = useState<Race[]>([]);
  const [race, setRace] = useState<Race | null>(null);
  const [loading, setLoading] = useState(false);
  const [ready, setReady] = useState(false);
  const loadRaces = useCallback(async () => {
    setLoading(true);
    const { data, error } = await supabase.from('races').select('*').order('first_start');
    if (error) Alert.alert(t('Courses introuvables'), error.message);
    setRaces((data as Race[]) ?? []); setLoading(false); setReady(true);
  }, []);
  useEffect(() => { loadRaces(); }, [loadRaces]);
  const accent = race?.accent ?? C.brand;

  const tabs: [Tab, string, (p: { color: string }) => ReactElement][] = [
    ['courses', t('Courses'), IconBike], ['pronos', t('Pronos'), IconCheckBox], ['ligue', t('Ligue'), IconTrophy], ['profil', t('Profil'), IconUser],
  ];

  const { wide } = useLayout();
  const go = (k: Tab) => { if (k === 'courses' && tab === k) setRace(null); setTab(k); };

  const screen = (
    <>
      {tab === 'courses' && (race
        ? <RaceScreen race={race} leagueId={league.id} userId={session.user.id} onBack={() => setRace(null)} />
        : <Home races={races} name={name} onOpen={setRace} loading={loading} onRefresh={loadRaces} leagueId={league.id} userId={session.user.id} ready={ready} />)}
      {tab === 'pronos' && <MyBets races={races} userId={session.user.id} leagueId={league.id} />}
      {tab === 'ligue' && <LeagueScreen league={league} userId={session.user.id} name={name} leagues={leagues} onSwitch={onSwitch} onJoined={onJoined} onRenamed={(n) => onLeague({ ...league, name: n })} />}
      {tab === 'profil' && <Profile name={name} email={session.user.email} league={league} />}
    </>
  );

  // Ordi : menu à gauche, contenu centré
  if (wide) return (
    <View style={{ flex: 1, flexDirection: 'row', backgroundColor: C.bg }}>
      <View style={{ width: SIDEBAR, backgroundColor: C.brandSoft, borderRightWidth: BORDER, borderRightColor: C.ink, paddingHorizontal: 16, paddingTop: 24, paddingBottom: 20 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 30, paddingHorizontal: 4 }}>
          <Image source={require('./assets/logo-mark.png')} style={{ width: 36, height: 36 }} resizeMode="contain" />
          <Text style={{ fontFamily: F.title, fontSize: 22, color: C.ink, letterSpacing: -0.5 }}>Grupetto</Text>
        </View>
        <View style={{ gap: 8 }}>
          {tabs.map(([k, label, Icon]) => {
            const on = tab === k;
            return (
              <Pressable key={k} onPress={() => go(k)} accessibilityRole="tab" accessibilityState={{ selected: on }}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 12, height: 50, paddingHorizontal: 12, borderRadius: 12, borderWidth: BORDER, borderColor: on ? C.ink : 'transparent', backgroundColor: on ? '#FFD84D' : 'transparent',
                  shadowColor: C.ink, shadowOffset: { width: 3, height: 3 }, shadowOpacity: on ? 1 : 0, shadowRadius: 0 }}>
                <View style={{ width: 32, height: 32, borderRadius: 16, borderWidth: 1.5, borderColor: C.ink, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center' }}>
                  <Icon color={C.ink} />
                  {k === 'profil' && news.badge && tab !== 'profil' && <RedDot />}
                </View>
                <Text style={{ fontFamily: on ? F.bold : F.semi, fontSize: 15, color: C.ink }}>{label}</Text>
              </Pressable>
            );
          })}
        </View>
        <View style={{ flex: 1 }} />
        <Pressable onPress={() => go('profil')} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 4 }}>
          <View style={{ width: 38, height: 38, borderRadius: 19, borderWidth: BORDER, borderColor: C.ink, backgroundColor: '#FFD84D', alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontFamily: F.title, fontSize: 14, color: C.ink }}>{name.slice(0, 2).toUpperCase()}</Text>
          </View>
          <Text style={{ fontFamily: F.semi, fontSize: 14, color: C.ink, flexShrink: 1 }} numberOfLines={1}>{name}</Text>
        </Pressable>
        <View style={{ alignSelf: 'flex-start', marginTop: 12, marginLeft: 4, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 8, borderWidth: BORDER, borderColor: C.ink, backgroundColor: C.card }}>
          <Text style={{ fontFamily: F.title, fontSize: 10, letterSpacing: 1, color: C.ink }} numberOfLines={1}>{league.name.toUpperCase()}</Text>
        </View>
      </View>
      <View style={{ flex: 1 }}>{screen}</View>
      {inviteModal}
      {newsModal}
    </View>
  );

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      {/* barre « installer l'app » en haut de tous les écrans (navigateur du téléphone, fermable) */}
      <InstallHint bar style={{ paddingTop: insets.top + 8 }} />
      <View style={{ flex: 1 }}>{screen}</View>
      {inviteModal}
      {newsModal}

      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', justifyContent: 'space-around', backgroundColor: C.card, borderTopWidth: BORDER, borderTopColor: C.ink, paddingTop: 8, paddingBottom: insets.bottom + 6 }}>
        {tabs.map(([k, label, Icon]) => {
          const on = tab === k;
          return (
            <Pressable key={k} onPress={() => go(k)} accessibilityRole="tab" accessibilityState={{ selected: on }}
              style={{ alignItems: 'center', gap: 3, minWidth: 64, minHeight: 48, justifyContent: 'center' }}>
              <View style={{ width: 46, height: 30, borderRadius: 999, borderWidth: on ? BORDER : 0, borderColor: C.ink, backgroundColor: on ? accent : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                <Icon color={on ? C.ink : C.muted} />
                {k === 'profil' && news.badge && !on && <RedDot style={{ top: -4, right: 2 }} />}
              </View>
              <Text style={{ fontSize: 11, fontFamily: on ? F.bold : F.semi, color: on ? C.ink : C.muted }}>{label}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export default function App() {
  const [fontsLoaded] = useFonts({ ArchivoBlack_400Regular, Inter_400Regular, Inter_500Medium, Inter_600SemiBold, Inter_700Bold, SpaceGrotesk_700Bold });
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  // Un joueur peut être dans plusieurs ligues : la ligue affichée est mémorisée sur l'appareil
  type Membership = { league: League; name: string };
  const [member, setMember] = useState<{ league: League; name: string; all: Membership[] } | null | undefined>(undefined);
  const pick = (all: Membership[], id?: string | null) => { const cur = all.find((m) => m.league.id === id) ?? all[0]; return { ...cur, all }; };
  const switchLeague = (id: string) => { setMember((m) => (m ? pick(m.all, id) : m)); AsyncStorage.setItem(LEAGUE_KEY, id).catch(() => {}); };
  const addLeague = (l: League, n: string) => { setMember((m) => pick([...(m?.all ?? []).filter((x) => x.league.id !== l.id), { league: l, name: n }], l.id)); AsyncStorage.setItem(LEAGUE_KEY, l.id).catch(() => {}); };
  const lang = useLang();
  const { wide } = useLayout();
  const [langLoaded, setLangLoaded] = useState(false);
  // non connecté : landing d'abord, puis connexion
  const [showLogin, setShowLogin] = useState(false);
  useEffect(() => { loadLang().then(() => setLangLoaded(true)); }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  // connecté : on oublie l'écran de connexion, donc après « Se déconnecter » on retombe sur la landing
  useEffect(() => { if (session) setShowLogin(false); }, [session]);

  useEffect(() => {
    if (!session) { setMember(session === null ? null : undefined); return; }
    supabase.from('league_members').select('display_name, leagues(id,name,code,owner)').eq('user_id', session.user.id)
      .then(async ({ data }) => {
        const rows = data as any[] | null;
        const all: Membership[] = (rows ?? []).filter((m) => m.leagues).map((m) => ({ league: m.leagues as League, name: m.display_name }));
        if (!all.length) return setMember(null);
        const saved = await AsyncStorage.getItem(LEAGUE_KEY).catch(() => null);
        setMember(pick(all, saved));
      });
  }, [session]);

  let body;
  if (!fontsLoaded || !langLoaded || session === undefined || (session && member === undefined)) {
    body = <View style={{ flex: 1, backgroundColor: C.bg }}><BikeLoader /></View>;
  } else if (!session) body = showLogin ? <Login onBack={() => setShowLogin(false)} /> : <Landing onLogin={() => setShowLogin(true)} onSignup={() => setShowLogin(true)} />;
  else if (!member) body = <Leagues onDone={addLeague} />;
  else body = <Shell session={session} league={member.league} name={member.name || t('toi')} leagues={member.all} onSwitch={switchLeague} onJoined={addLeague}
    onLeague={(l) => setMember({ ...member, league: l, all: member.all.map((x) => (x.league.id === l.id ? { ...x, league: l } : x)) })} />;

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      {/* changer de langue redessine toute l'app */}
      <View style={{ flex: 1, backgroundColor: C.bg }}><View key={lang} style={{ flex: 1, width: '100%', maxWidth: (wide && session && member) || (!session && !showLogin) ? undefined : 520, alignSelf: 'center' }}>{body}</View></View>
    </SafeAreaProvider>
  );
}
