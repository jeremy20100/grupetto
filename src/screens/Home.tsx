import { useEffect, useRef, useState } from 'react';
import { CENTER, useLayout } from '../layout';
import { getLang, locale, t } from '../i18n';
import { Animated, Image, RefreshControl, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BikeLoader } from '../components/BikeLoader';
import { IconArrow, IconNotebook, IconTap, IconWave } from '../components/Icons';
import { Chevron } from '../components/Chevron';
import { GenderFilter, raceLabel, WomenTag, type Gender } from '../components/GenderFilter';
import { Pill, PressCard } from '../components/ui';
import { countdown, raceAccessible, supabase, type Race } from '../lib';
import { Avatar } from '../components/Avatar';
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
const tzOf = (r: Race) => r.tz || 'Europe/Brussels';
const hourOf = (r: Race) => { const h = new Date(r.first_start).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit', timeZone: tzOf(r) }); return getLang() === 'fr' ? h.replace(':', 'h') : h; };
// Cyclo-cross : départ hors de 14h–17h = horaire inhabituel, on le signale
const oddHour = (r: Race) => {
  if (r.discipline !== 'cx') return null;
  const h = Number(new Date(r.first_start).toLocaleTimeString('en-GB', { hour: '2-digit', hour12: false, timeZone: tzOf(r) }).slice(0, 2));
  return h < 14 ? t('plus tôt que d\'habitude') : h >= 17 ? t('plus tard que d\'habitude') : null;
};
// Ligne sous le nom : « Aujourd'hui · 15h10 », « Demain · 15h10 » ou juste « 15h10 » (la date est dans le badge)
const whenShort = (r: Race) => {
  const d = new Date(r.first_start), now = new Date();
  const k = (x: Date) => x.toLocaleDateString('en-CA', { timeZone: tzOf(r) });
  const rel = k(d) === k(now) ? t("Aujourd'hui") : k(d) === k(new Date(now.getTime() + 864e5)) ? t('Demain') : null;
  return rel ? `${rel} · ${hourOf(r)}` : hourOf(r);
};
function HourLine({ r, big }: { r: Race; big?: boolean }) {
  const odd = oddHour(r);
  if (!odd) return <Text style={[s.muted, { color: big ? '#444' : '#555', marginTop: 2 }]}>{big ? fmtWhen(r) : whenShort(r)}</Text>;
  return (
    <View style={{ alignSelf: 'flex-start', marginTop: 4, backgroundColor: '#FF9F1C', borderWidth: 2, borderColor: C.ink, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 2 }}>
      <Text style={{ fontFamily: F.bold, fontSize: 12, color: C.ink }}>⏰ {big ? fmtWhen(r) : whenShort(r)}</Text>
    </View>
  );
}
// Mini calendrier : jour de la semaine, numéro, mois
function CalBadge({ r, bg }: { r: Race; bg: string }) {
  const d = new Date(r.first_start), o = { timeZone: tzOf(r) } as const;
  const wd = d.toLocaleDateString(locale(), { ...o, weekday: 'short' }).replace('.', '').toUpperCase();
  const mo = d.toLocaleDateString(locale(), { ...o, month: 'short' }).replace('.', '').toUpperCase();
  const dn = d.toLocaleDateString(locale(), { ...o, day: 'numeric' });
  return (
    <View style={{ width: 52, borderWidth: 2, borderColor: C.ink, borderRadius: 10, backgroundColor: C.card, overflow: 'hidden', alignItems: 'center' }}>
      <View style={{ alignSelf: 'stretch', backgroundColor: bg, borderBottomWidth: 2, borderColor: C.ink, paddingVertical: 1 }}>
        <Text style={{ fontFamily: F.bold, fontSize: 10, color: C.ink, textAlign: 'center', letterSpacing: 0.5 }}>{wd}</Text>
      </View>
      <Text style={{ fontFamily: F.title, fontSize: 20, color: C.ink, lineHeight: 24, marginTop: 1 }}>{dn}</Text>
      <Text style={{ fontFamily: F.bold, fontSize: 10, color: C.ink, marginBottom: 3, letterSpacing: 0.5 }}>{mo}</Text>
    </View>
  );
}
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
  const [g, setG] = useState<Gender>('all');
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
  const seriesLogo = (r: Race) => r.discipline === 'cx' && r.series_key && logosReady ? logos[r.series_key] : undefined;
  const now = new Date();
  const DAY = 864e5;
  const startMs = (r: Race) => new Date(r.first_start).getTime();
  // Fin estimée : 4 h après le départ pour une course d'un jour, ~23 jours pour un Grand Tour
  const finished = (r: Race) => startMs(r) + (r.kind === 'stage_race' ? 23 * DAY : 4 * 3600e3) < now.getTime();
  // Liste : courses des 4 prochaines semaines (et celles en cours), puis les terminées des 4 dernières semaines en dernier
  const racesG = g === 'all' ? races : races.filter((r) => (r.gender ?? 'M') === g);
  const upcoming = racesG.filter((r) => !finished(r) && startMs(r) <= now.getTime() + 28 * DAY).sort((a, b) => startMs(a) - startMs(b));
  const done = racesG.filter((r) => finished(r) && startMs(r) >= now.getTime() - 28 * DAY).sort((a, b) => startMs(b) - startMs(a));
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
      <View style={{ marginTop: 16 }}><GenderFilter value={g} onChange={setG} /></View>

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
          <Text style={[s.h2, { fontSize: 22, marginTop: 8, paddingRight: 34 }]}>{raceLabel(next.name)}</Text>
          {next.gender === 'F' && <View style={{ marginTop: 4 }}><WomenTag /></View>}
          <HourLine r={next} big />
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
              <CalBadge r={r} bg={finished(r) ? '#BFD8F2' : r.accent} />
              <View style={{ flex: 1, flexShrink: 1 }}>
                <View style={[s.row, { gap: 6 }]}>
                  {!!seriesLogo(r) && <XImage source={{ uri: seriesLogo(r) }} style={{ width: 20, height: 20 }} contentFit="contain" cachePolicy="memory-disk" />}
                  <Text style={[s.h3, { flexShrink: 1 }]}>{raceLabel(r.name)}</Text>
                </View>
                {r.gender === 'F' && <View style={{ marginTop: 3 }}><WomenTag /></View>}
                <HourLine r={r} />
              </View>
              <Pill label={st.t} bg={st.bg} color={(st as any).color} />
              <Chevron />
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
