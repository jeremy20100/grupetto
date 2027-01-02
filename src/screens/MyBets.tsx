import { useCallback, useEffect, useState } from 'react';
import { CENTER } from '../layout';
import { locale, t } from '../i18n';
import { Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { IconClose } from '../components/Icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Avatar } from '../components/Avatar';
import { Confirm } from '../components/Confirm';
import { BikeLoader } from '../components/BikeLoader';
import { Brut, Pill } from '../components/ui';
import { CLASSIFS, POINTS, placeLabel, placeStyle, supabase, type Race } from '../lib';
import { C, F } from '../theme';
import { s } from '../styles';

type Row = { race_id: string; target: string; rider_slug: string; first_name?: string; last_name?: string; photo_url?: string | null; result?: string; pts?: number; place?: number | null };

export function MyBets({ races, userId, leagueId }: { races: Race[]; userId: string; leagueId: string }) {
  const insets = useSafeAreaInsets();
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [ask, setAsk] = useState<Row | null>(null);          // prono à retirer (pop-up de confirmation)
  const [refused, setRefused] = useState(false);
  const load = useCallback(async () => {
    setLoading(true);
    const [b, r, res, lp] = await Promise.all([
      supabase.from('bets').select('race_id,target,rider_slug').eq('user_id', userId),
      supabase.from('entries').select('race_id,slug:rider_slug,riders(first_name,last_name,photo_url)'),
      supabase.from('results').select('race_id,target,rider_slug'),
      supabase.rpc('league_bet_points', { p_league: leagueId }),
    ]);
    const mine = ((lp.data ?? []) as any[]).filter((x) => x.user_id === userId);
    const pts = new Map(mine.map((x) => [`${x.race_id}/${x.target}`, x.points as number]));
    const places = new Map(mine.map((x) => [`${x.race_id}/${x.target}`, (x.place ?? null) as number | null]));
    const names = new Map((r.data ?? []).map((x: any) => [`${x.race_id}/${x.slug}`, { ...x, ...x.riders }]));
    const results = new Map((res.data ?? []).map((x: any) => [`${x.race_id}/${x.target}`, x.rider_slug]));
    setRows((b.data ?? []).map((x: any) => ({ ...x, ...(names.get(`${x.race_id}/${x.rider_slug}`) ?? {}), result: results.get(`${x.race_id}/${x.target}`), pts: pts.get(`${x.race_id}/${x.target}`), place: places.get(`${x.race_id}/${x.target}`) })));
    setLoading(false); setLoaded(true);
  }, [userId, leagueId]);
  useEffect(() => { load(); }, [load]);

  if (!loaded) return <View style={[s.screen, { paddingBottom: 80 }]}><BikeLoader /></View>;
  const label = (k: string, oneDay: boolean) => k.startsWith('stage:') ? (oneDay ? t('Vainqueur') : t('Étape {n}', { n: k.split(':')[1] })) : t(CLASSIFS.find((c) => c.key === k)?.label ?? k);

  return (
    <ScrollView style={s.screen} contentContainerStyle={[CENTER, { paddingTop: insets.top + 12, paddingHorizontal: 20, paddingBottom: 120 }]}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={C.ink} />}>
      <Text style={s.h1}>{t('Mes pronos')}</Text>
      {rows.length === 0 && (
        <Brut style={{ marginTop: 20 }} bg={C.brandSoft}>
          <Text style={s.h3}>{t('Pas encore de prono')}</Text>
          <Text style={[s.muted, { marginTop: 4 }]}>{t('Ouvre une course depuis l\'onglet Courses et choisis ton coureur.')}</Text>
        </Brut>
      )}
      {races.map((race) => {
        const mine = rows.filter((x) => x.race_id === race.id);
        if (!mine.length) return null;
        const oneDay = race.kind === 'one_day';
        return (
          <View key={race.id} style={{ marginTop: 20 }}>
            <Text style={[s.h2, { marginBottom: 10 }]}>{race.name}</Text>
            <View style={{ gap: 10 }}>
              {mine.sort((a, b) => a.target.localeCompare(b.target, undefined, { numeric: true })).map((x) => {
                const st = !x.result ? { t: t('En attente'), bg: C.card } : x.result === x.rider_slug ? { t: t('+{n} pts', { n: x.pts ?? POINTS(x.target, oneDay, race.category) }), bg: C.ok } : (x.pts ?? 0) > 0 ? { t: t('+{n} pts', { n: x.pts! }), bg: '#FFF3C4' } : { t: t('0 pt'), bg: C.lockedBg };
                return (
                  <View key={x.target} style={[s.row, { backgroundColor: race.accent_soft, borderWidth: 2, borderColor: C.ink, borderRadius: 14, padding: 12, gap: 10 }]}>
                    <Avatar size={44} bg={race.accent} rider={{ slug: x.rider_slug, first_name: x.first_name ?? '?', last_name: x.last_name ?? '?', photo_url: x.photo_url ?? null } as any} />
                    <View style={{ flex: 1 }}>
                      {!oneDay && <Text style={s.label}>{label(x.target, oneDay).toUpperCase()}</Text>}
                      <Text style={[s.h3, { marginTop: oneDay ? 0 : 2 }]}>{x.first_name} {x.last_name}</Text>
                      {!!x.result && (() => { const pl = x.place; const ps = placeStyle(pl); return (
                        <View style={{ alignSelf: 'flex-start', marginTop: 4, backgroundColor: ps.bg, borderWidth: 2, borderColor: C.ink, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 2 }}>
                          <Text style={{ fontFamily: F.bold, fontSize: 12, color: C.ink }}>{ps.icon ? `${ps.icon} ` : ''}{placeLabel(pl)}</Text>
                        </View>); })()}
                    </View>
                    <Pill label={st.t} bg={st.bg} />
                    {!x.result && (
                      <Pressable accessibilityLabel="Retirer ce prono" hitSlop={8}
                        onPress={() => setAsk(x)}
                        style={{ width: 32, height: 32, borderRadius: 16, borderWidth: 2, borderColor: C.ink, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center' }}>
                        <IconClose size={14} />
                      </Pressable>
                    )}
                  </View>
                );
              })}
            </View>
          </View>
        );
      })}
      <Confirm visible={!!ask} danger title={t('Retirer ce prono ?')} confirmLabel={t('Retirer')} cancelLabel={t('Annuler')}
        message={ask ? `${ask.first_name} ${ask.last_name} · ${label(ask.target, races.find((r) => r.id === ask.race_id)?.kind === 'one_day')}` : ''}
        onCancel={() => setAsk(null)}
        onConfirm={async () => {
          const x = ask!; setAsk(null);
          const { error, count } = await supabase.from('bets').delete({ count: 'exact' }).eq('race_id', x.race_id).eq('target', x.target);
          if (error || !count) setRefused(true); else load();
        }} />
      <Confirm visible={refused} title={t('Trop tard !')} message={t('Les paris sont fermés pour ce choix.')} confirmLabel="OK" cancelLabel={null}
        onConfirm={() => setRefused(false)} onCancel={() => setRefused(false)} />
    </ScrollView>
  );
}
