import { StatusBar } from 'expo-status-bar';
import { hasChosenLang, loadLang, t, useLang } from './src/i18n';
import { LanguagePick } from './src/screens/LanguagePick';
import { useCallback, useEffect, useState, type ReactElement } from 'react';
import { ActivityIndicator, Alert, Pressable, Text, View } from 'react-native';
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
import { BikeLoader } from './src/components/BikeLoader';
import { Leagues } from './src/screens/Leagues';
import { Home } from './src/screens/Home';
import { RaceScreen } from './src/screens/RaceScreen';
import { MyBets } from './src/screens/MyBets';
import { LeagueScreen } from './src/screens/LeagueScreen';
import { Profile } from './src/screens/Profile';

type Tab = 'courses' | 'pronos' | 'ligue' | 'profil';

function Shell({ session, league, name, onLeague }: { session: Session; league: League; name: string; onLeague: (l: League) => void }) {
  const insets = useSafeAreaInsets();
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

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      {tab === 'courses' && (race
        ? <RaceScreen race={race} leagueId={league.id} userId={session.user.id} onBack={() => setRace(null)} />
        : <Home races={races} name={name} onOpen={setRace} loading={loading} onRefresh={loadRaces} leagueId={league.id} userId={session.user.id} ready={ready} />)}
      {tab === 'pronos' && <MyBets races={races} userId={session.user.id} leagueId={league.id} />}
      {tab === 'ligue' && <LeagueScreen league={league} userId={session.user.id} onRenamed={(n) => onLeague({ ...league, name: n })} />}
      {tab === 'profil' && <Profile name={name} email={session.user.email} league={league} />}

      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, flexDirection: 'row', justifyContent: 'space-around', backgroundColor: C.card, borderTopWidth: BORDER, borderTopColor: C.ink, paddingTop: 8, paddingBottom: insets.bottom + 6 }}>
        {tabs.map(([k, label, Icon]) => {
          const on = tab === k;
          return (
            <Pressable key={k} onPress={() => { if (k === 'courses' && on) setRace(null); setTab(k); }} accessibilityRole="tab" accessibilityState={{ selected: on }}
              style={{ alignItems: 'center', gap: 3, minWidth: 64, minHeight: 48, justifyContent: 'center' }}>
              <View style={{ width: 46, height: 30, borderRadius: 999, borderWidth: on ? BORDER : 0, borderColor: C.ink, backgroundColor: on ? accent : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                <Icon color={on ? C.ink : C.muted} />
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
  const [member, setMember] = useState<{ league: League; name: string } | null | undefined>(undefined);
  const lang = useLang();
  const [langLoaded, setLangLoaded] = useState(false);
  useEffect(() => { loadLang().then(() => setLangLoaded(true)); }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!session) { setMember(session === null ? null : undefined); return; }
    supabase.from('league_members').select('display_name, leagues(id,name,code,owner)').eq('user_id', session.user.id).limit(1)
      .then(({ data }) => {
        const m = data?.[0] as any;
        setMember(m?.leagues ? { league: m.leagues as League, name: m.display_name } : null);
      });
  }, [session]);

  let body;
  if (!fontsLoaded || !langLoaded || session === undefined || (session && member === undefined)) {
    body = <View style={{ flex: 1, backgroundColor: C.bg }}>{fontsLoaded ? <BikeLoader /> : <View style={{ flex: 1, justifyContent: 'center' }}><ActivityIndicator color={C.ink} /></View>}</View>;
  } else if (!hasChosenLang()) body = <LanguagePick />;
  else if (!session) body = <Login />;
  else if (!member) body = <Leagues onDone={(l, n) => setMember({ league: l, name: n })} />;
  else body = <Shell session={session} league={member.league} name={member.name || t('toi')} onLeague={(l) => setMember({ ...member, league: l })} />;

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      {/* changer de langue redessine toute l'app */}
      <View style={{ flex: 1, backgroundColor: C.bg }}><View key={lang} style={{ flex: 1, width: '100%', maxWidth: 520, alignSelf: 'center' }}>{body}</View></View>
    </SafeAreaProvider>
  );
}
