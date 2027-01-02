import { useEffect, useRef, useState } from 'react';
import { CENTER, useLayout } from '../layout';
import { getLang, locale, t } from '../i18n';
import { Animated, Image, RefreshControl, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BikeLoader } from '../components/BikeLoader';
import { IconArrow, IconNotebook, IconTap, IconWave } from '../components/Icons';
import { Pill, PressCard } from '../components/ui';
import { countdown, raceAccessible, supabase, type Race } from '../lib';
import { Avatar } from '../components/Avatar';
import { flagUrl } from '../flags';
import { Mud } from '../components/Mud';
import { ContactButton } from '../components/Contact';
import { Image as XImage } from 'expo-image';
import { C, F } from '../theme';
import { s } from '../styles';

// « Aujourd'hui · 15h10 », « Demain · 15h10 », « mer. 17 déc. · 15h10 » (sans l'année)
const fmtWhen = (r: Race) => {
  const d = new Date(r.first_start), now = new Date();
  const dayKey = (x: Date) => x.toLocaleDateString('en-CA', { timeZone: r.tz || 'Europe/Brussels' });
  const tomorrow = new Date(now.getTime() + 864e5);
  const day = dayKey(d) === dayKey(now) ? t("Aujourd'hui") : dayKey(d) === dayKey(tomorrow) ? t('Demain')
    : d.toLocaleDateString(locale(), { weekday: 'short', day: 'numeric', month: 'short', timeZone: r.tz || 'Europe/Brussels' });
  const hour = d.toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit', timeZone: r.tz || 'Europe/Brussels' });
  return `${day.charAt(0).toUpperCase()}${day.slice(1)} · ${getLang() === 'fr' ? hour.replace(':', 'h') : hour}`;
};
// Semaine (lundi → dimanche) : « Cette semaine », « La semaine prochaine », « Semaine du 12 janv. »
const mondayOf = (x: Date) => { const d = new Date(x); d.setHours(0, 0, 0, 0); d.setDate(d.getDate() - ((d.getDay() + 6) % 7)); return d; };
const weekLabel = (iso: string) => {
  const m = mondayOf(new Date(iso)).getTime(), cur = mondayOf(new Date()).getTime();
  if (m <= cur) return t('Cette semaine');
  if (m - cur < 8 * 864e5) return t('La semaine prochaine');
  return t('Semaine du {d}', { d: new Date(m).toLocaleDateString(locale(), { day: 'numeric', month: 'short' }) });
};

export function Home({ races, name, onOpen, loading, onRefresh, leagueId, userId, ready }: {
  races: Race[]; name: string; onOpen: (r: Race) => void; loading: boolean; onRefresh: () => void; leagueId: string; userId: string; ready: boolean;
}) {
  const insets = useSafeAreaInsets();
  const [me, setMe] = useState<{ pts: number; rank: number; total: number } | null>(null);
  useEffect(() => {
    supabase.rpc('leaderboard', { p_league: leagueId }).then(({ data }) => {
      const rows = (data as { user_id: string; points: number }[]) ?? [];
      const i = rows.findIndex((r) => r.user_id === userId);
      if (i >= 0) setMe({ pts: Number(rows[i].points), rank: i + 1, total: rows.length });
    });
  }, [leagueId, userId, loading]);
  // Logos des séries (table « series ») : chargés une fois
  const [logos, setLogos] = useState<Record<string, string>>({});
  const [logosReady, setLogosReady] = useState(false);
  // Courses sur lesquelles j'ai déjà un prono → carte jaune avec une coupe
  const [betOn, setBetOn] = useState<Set<string>>(new Set());
  const [myPick, setMyPick] = useState<Record<string, { first_name: string; last_name: string; photo_url: string | null; slug: string }>>({});
  useEffect(() => {
    supabase.from('bets').select('race_id,target,rider_slug').eq('user_id', userId).then(async ({ data }) => {
      const rows = (data ?? []) as { race_id: string; target: string; rider_slug: string }[];
      setBetOn(new Set(rows.map((x) => x.race_id)));
      const slugs = [...new Set(rows.map((x) => x.rider_slug))];
      if (!slugs.length) return;
      const { data: rd } = await supabase.from('riders').select('slug,first_name,last_name,photo_url').in('slug', slugs);
      const by = new Map(((rd ?? []) as any[]).map((r) => [r.slug, r]));
      setMyPick(Object.fromEntries(rows.filter((x) => by.has(x.rider_slug)).map((x) => [x.race_id, by.get(x.rider_slug)])));
    });
  }, [userId, loading]);
  useEffect(() => {
    supabase.from('series').select('key,logo_url').then(({ data }) => {
      setLogos(Object.fromEntries((data ?? []).filter((x: any) => x.logo_url).map((x: any) => [x.key, x.logo_url])));
      setLogosReady(true);
    });
  }, []);
  // Cyclo-cross : logo de la série si on l'a, sinon drapeau du pays ; route : abréviation
  const badge = (r: Race) => {
    if (r.discipline === 'cx' && !logosReady) return null;          // on attend de savoir s'il y a un logo : pas de drapeau qui clignote
    const logo = r.discipline === 'cx' && r.series_key ? logos[r.series_key] : undefined;
    const nat = r.country ?? r.location?.match(/\(([A-Z]{3})\)$/)?.[1];
    const flag = r.discipline === 'cx' ? flagUrl(nat) : null;
    if (logo) return <XImage source={{ uri: logo }} style={{ width: 36, height: 36 }} contentFit="contain" transition={250} cachePolicy="memory-disk" />;
    if (flag) return <XImage source={{ uri: flag.replace('/w40/', '/w160/') }} style={{ width: '100%', height: '100%' }} contentFit="cover" transition={250} cachePolicy="memory-disk" />;
    return <Text style={{ fontFamily: F.title, fontSize: 13, color: C.ink }}>{r.short}</Text>;
  };
  const now = new Date();
  const DAY = 864e5;
  const startMs = (r: Race) => new Date(r.first_start).getTime();
  // Fin estimée : 4 h après le départ pour une course d'un jour, ~23 jours pour un Grand Tour
  const finished = (r: Race) => startMs(r) + (r.kind === 'stage_race' ? 23 * DAY : 4 * 3600e3) < now.getTime();
  // Liste : courses des 4 prochaines semaines (et celles en cours), puis les terminées des 4 dernières semaines en dernier
  const upcoming = races.filter((r) => !finished(r) && startMs(r) <= now.getTime() + 28 * DAY).sort((a, b) => startMs(a) - startMs(b));
  const done = races.filter((r) => finished(r) && startMs(r) >= now.getTime() - 28 * DAY).sort((a, b) => startMs(b) - startMs(a));
  const list = [...upcoming, ...done];
  const status = (r: Race) => {
    if (!raceAccessible(r, now)) return { t: t('Ouvre le {d}', { d: new Date(r.access_from!).toLocaleDateString(locale(), { day: 'numeric', month: 'short' }) }), bg: C.card };
    if (finished(r)) return { t: t('Terminé'), bg: C.locked };
    return betOn.has(r.id) ? { t: t('Fait ✓'), bg: C.ok, color: C.ink } : { t: t('À faire'), bg: '#FF9F1C', color: C.ink };
  };
  const [toast, setToast] = useState<string | null>(null);
  const fade = useRef(new Animated.Value(0)).current;
  const showToast = (msg: string) => {
    setToast(msg);
    fade.stopAnimation();
    Animated.sequence([
      Animated.timing(fade, { toValue: 1, duration: 220, useNativeDriver: true }),
      Animated.delay(1800),
      Animated.timing(fade, { toValue: 0, duration: 420, useNativeDriver: true }),
    ]).start(({ finished }) => finished && setToast(null));
  };
  const { wide } = useLayout();
  if (!ready) return <View style={[s.screen, { paddingBottom: 80 }]}><BikeLoader /></View>;
  const next = upcoming.find((r) => raceAccessible(r, now));

  return (
    <View style={s.screen}>
    <ScrollView style={s.screen} contentContainerStyle={[CENTER, { paddingTop: insets.top + 12, paddingHorizontal: 20, paddingBottom: 120 }]}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={onRefresh} tintColor={C.ink} />}>
      {/* sur ordi, le logo est déjà dans le menu latéral */}
      {!wide && (
        <View style={[s.row, { gap: 6, marginBottom: 14, minHeight: 44 }]}>
          <Image source={require('../../assets/logo-mark.png')} style={{ width: 44, height: 44 }} resizeMode="contain" />
          <Text style={[s.h1, { fontSize: 30, flexShrink: 1 }]}>Grupetto</Text>
          <View style={{ flex: 1 }} />
          <ContactButton name={name} />
        </View>
      )}
      <View style={[s.row, { gap: 8, flexWrap: 'wrap' }]}>
        <IconWave size={28} />
        <Text style={{ fontFamily: F.title, fontSize: 22, color: C.ink }}>{t('Salut {name}', { name })}</Text>
        {me && (
          <View style={[s.row, { gap: 6, backgroundColor: C.card, borderWidth: 2, borderColor: C.ink, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 }]}>
            <Text style={{ fontFamily: F.num, fontSize: 13, color: C.ink }}>{t('{n} pts', { n: me.pts })}</Text>
            <Text style={{ fontFamily: F.semi, fontSize: 12, color: C.muted }}>· {t('{r} sur {n}', { r: t(me.rank === 1 ? '{n}er' : '{n}e', { n: me.rank }), n: me.total })}</Text>
          </View>
        )}
        {/* sur ordi : Contact sur la même ligne que le salut */}
        {wide && <><View style={{ flex: 1 }} /><ContactButton name={name} /></>}
      </View>

      {next && (
        <View style={{ marginTop: betOn.has(next.id) ? 34 : 22 }}>
        {/* carnet coché = prono fait */}
        {betOn.has(next.id) && (
          <View pointerEvents="none" style={{ position: 'absolute', top: -30, right: -8, zIndex: 2, transform: [{ rotate: '14deg' }] }}>
            <IconNotebook size={58} />
          </View>
        )}
        <PressCard onPress={() => onOpen(next)} bg={next.accent_soft}>
          {next.discipline === 'cx' && <Mud />}
          <Text style={s.label}>{t('PROCHAINE COURSE')}</Text>
          <Text style={[s.h2, { fontSize: 22, marginTop: 8, paddingRight: 34 }]}>{next.name}</Text>
          <Text style={[s.muted, { color: '#444', marginTop: 2 }]}>{fmtWhen(next)}{next.location ? ` · ${next.location}` : ''}</Text>
          {(() => {
            const left = countdown(new Date(next.first_start), now);
            return left ? (
              <View style={[s.row, { gap: 6, marginTop: 10, alignSelf: 'flex-start', backgroundColor: C.ink, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 5 }]}>
                <Text style={{ fontFamily: F.bold, fontSize: 13, color: '#fff' }}>{t('Paris fermés dans {d}', { d: left })}</Text>
              </View>
            ) : null;
          })()}
          {myPick[next.id] ? (
            <View style={[s.row, { gap: 12, marginTop: 14, backgroundColor: C.card, borderWidth: 2, borderColor: C.ink, borderRadius: 12, padding: 10 }]}>
              <Avatar size={40} bg={next.accent} rider={myPick[next.id] as any} />
              <View style={{ flex: 1 }}>
                <Text style={s.label}>{t('TON PRONO')}</Text>
                <Text style={[s.h3, { marginTop: 2 }]} numberOfLines={1}>{myPick[next.id].first_name} {myPick[next.id].last_name}</Text>
              </View>
              <Text style={{ fontFamily: F.bold, fontSize: 13, color: C.ink, textDecorationLine: 'underline' }}>{t('Changer')}</Text>
            </View>
          ) : (
            <View style={[s.row, { justifyContent: 'space-between', marginTop: 14, backgroundColor: '#FFD84D', borderWidth: 2, borderColor: C.ink, borderRadius: 12, paddingHorizontal: 14, height: 48 }]}>
              <Text style={{ fontFamily: F.bold, fontSize: 15, color: C.ink }}>{t('Pronostiquer')}</Text>
              <IconTap size={26} />
            </View>
          )}
        </PressCard>
        </View>
      )}

      {(() => {
        const card = (r: Race) => {
          const st = status(r); const locked = !raceAccessible(r, now);
          const content = (
            <View style={[s.row, { gap: 14 }]}>
              <View style={{ width: 50, height: 50, borderRadius: 25, borderWidth: 2, borderColor: C.ink, backgroundColor: r.discipline === 'cx' ? (r.series_key && logos[r.series_key] ? C.card : C.brandSoft) : r.accent, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
                {badge(r)}
              </View>
              <View style={{ flex: 1, flexShrink: 1 }}>
                <Text style={s.h3}>{r.name}</Text>
                <Text style={[s.muted, { color: '#555' }]}>{fmtWhen(r)}</Text>
                {finished(r) && !!r.results_top?.length && (
                  <Text style={{ fontFamily: F.semi, fontSize: 13, color: C.ink, marginTop: 3 }} numberOfLines={1}>
                    1. {r.results_top[0].name}{r.results_top[1] ? `  ·  2. ${r.results_top[1].name}` : ''}{r.results_top[2] ? `  ·  3. ${r.results_top[2].name}` : ''}
                  </Text>
                )}
              </View>
              <Pill label={st.t} bg={st.bg} color={(st as any).color} />
            </View>
          );
          return (
            <View key={r.id} style={{ marginTop: betOn.has(r.id) && !finished(r) ? 12 : 0 }}>
            {betOn.has(r.id) && !finished(r) && (
              <View pointerEvents="none" style={{ position: 'absolute', top: -26, right: -6, zIndex: 2, transform: [{ rotate: '14deg' }] }}>
                <IconNotebook size={48} />
              </View>
            )}
            <PressCard bg={finished(r) ? '#DCEBFA' : r.accent_soft} onPress={() => locked
              ? showToast(t('Patience, patience… Jusqu\'au {d}', { d: new Date(r.access_from!).toLocaleDateString(locale(), { day: 'numeric', month: 'long' }) }))
              : onOpen(r)}>{content}</PressCard>
            </View>
          );
        };
        const rest = upcoming.filter((r) => r.id !== next?.id);
        const weeks: [string, Race[]][] = [];
        for (const r of rest) { const w = weekLabel(r.first_start); const g = weeks.find((x) => x[0] === w); g ? g[1].push(r) : weeks.push([w, [r]]); }
        return (
          <>
            {weeks.map(([w, rs], i) => (
              <View key={w}>
                {i === 0 && <Text style={[s.h2, { marginTop: 26 }]}>{t('À venir')}</Text>}
                <Text style={[s.label, { marginTop: i === 0 ? 10 : 20, marginBottom: 10 }]}>{w.toUpperCase()}</Text>
                <View style={{ gap: 12 }}>{rs.map(card)}</View>
              </View>
            ))}
            {!!done.length && (
              <>
                <Text style={[s.h2, { marginTop: 30, marginBottom: 12 }]}>{t('Résultats')}</Text>
                <View style={{ gap: 12 }}>{done.map(card)}</View>
              </>
            )}
          </>
        );
      })()}
      <View style={{ gap: 12 }}>
        {!list.length && <Text style={[s.muted, { textAlign: 'center', marginTop: 8 }]}>{t('Aucune course dans les 4 prochaines semaines.')}</Text>}
      </View>
    </ScrollView>
    {toast && (
      <Animated.View pointerEvents="none" style={{ position: 'absolute', left: 20, right: 20, bottom: insets.bottom + 96, opacity: fade,
        transform: [{ translateY: fade.interpolate({ inputRange: [0, 1], outputRange: [12, 0] }) }] }}>
        <View style={{ backgroundColor: C.ink, borderRadius: 14, paddingVertical: 14, paddingHorizontal: 16, borderWidth: 2, borderColor: C.ink }}>
          <Text style={{ color: '#fff', fontFamily: F.bold, fontSize: 15, textAlign: 'center' }}>{toast}</Text>
        </View>
      </Animated.View>
    )}
    </View>
  );
}
