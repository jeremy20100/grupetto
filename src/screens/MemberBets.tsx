import { useEffect, useState } from 'react';
import { CENTER } from '../layout';
import { locale, t } from '../i18n';
import { Modal, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Avatar } from '../components/Avatar';
import { BikeLoader } from '../components/BikeLoader';
import { IconBack } from '../components/Icons';
import { Brut, Pill, RoundButton } from '../components/ui';
import { PlayerAvatar, useAvatars } from '../components/PlayerAvatar';
import { CLASSIFS, POINTS, placeLabel, placeStyle, supabase, type Race } from '../lib';
import { C, F } from '../theme';
import { s } from '../styles';

type Bet = { race_id: string; target: string; rider_slug: string };
type RiderLite = { slug: string; first_name: string; last_name: string; photo_url: string | null };

// Pronos d'un membre de la ligue sur les 4 dernières semaines.
// Les pronos des autres ne sont visibles qu'une fois les paris fermés (règle Supabase) : pas de copie possible.
export function MemberBets({ member, me, onClose, leagueId }: { member: { user_id: string; display_name: string; points: number } | null; me: boolean; onClose: () => void; leagueId: string }) {
  const insets = useSafeAreaInsets();
  const [data, setData] = useState<{ races: Race[]; bets: Bet[]; riders: Record<string, RiderLite>; results: Record<string, string>; pts: Record<string, number>; places: Record<string, number | null> } | null>(null);

  useEffect(() => {
    if (!member) return;
    setData(null);
    (async () => {
      const since = new Date(Date.now() - 28 * 864e5).toISOString();
      const { data: races } = await supabase.from('races').select('*').gte('first_start', since).lte('first_start', new Date(Date.now() + 30 * 864e5).toISOString()).order('first_start', { ascending: false });
      const ids = (races ?? []).map((r: any) => r.id);
      if (!ids.length) { setData({ races: [], bets: [], riders: {}, results: {}, pts: {}, places: {} }); return; }
      const [b, res, lp] = await Promise.all([
        supabase.from('bets').select('race_id,target,rider_slug').eq('user_id', member.user_id).in('race_id', ids),
        supabase.from('results').select('race_id,target,rider_slug').in('race_id', ids),
        supabase.rpc('league_bet_points', { p_league: leagueId }),
      ]);
      const bets = (b.data as Bet[]) ?? [];
      const slugs = [...new Set(bets.map((x) => x.rider_slug))];
      const rd = slugs.length ? await supabase.from('riders').select('slug,first_name,last_name,photo_url').in('slug', slugs) : { data: [] };
      setData({
        races: (races as Race[]) ?? [], bets,
        riders: Object.fromEntries(((rd.data as RiderLite[]) ?? []).map((r) => [r.slug, r])),
        results: Object.fromEntries((res.data ?? []).map((x: any) => [`${x.race_id}|${x.target}`, x.rider_slug])),
        pts: Object.fromEntries(((lp.data ?? []) as any[]).filter((x) => x.user_id === member.user_id).map((x) => [`${x.race_id}|${x.target}`, x.points])),
        places: Object.fromEntries(((lp.data ?? []) as any[]).filter((x) => x.user_id === member.user_id).map((x) => [`${x.race_id}|${x.target}`, x.place ?? null])),
      });
    })();
  }, [member?.user_id]);

  const label = (k: string, oneDay: boolean) => k.startsWith('stage:') ? (oneDay ? t('Vainqueur') : t('Étape {n}', { n: k.split(':')[1] })) : t(CLASSIFS.find((c) => c.key === k)?.label ?? k);
  const avatarOf = useAvatars(leagueId);
  const withBets = data ? data.races.filter((r) => data.bets.some((b) => b.race_id === r.id)) : [];

  return (
    <Modal visible={!!member} animationType="slide" onRequestClose={onClose} presentationStyle="fullScreen">
      <View style={[s.screen, { paddingTop: insets.top + 8 }]}>
        <View style={[s.row, CENTER, { paddingHorizontal: 20, gap: 12, marginBottom: 8 }]}>
          <RoundButton onPress={onClose} label={t('Retour')}><IconBack /></RoundButton>
          {member && <PlayerAvatar seed={avatarOf(member.user_id)} size={48} />}
          <View style={{ flex: 1 }}>
            <Text style={s.label}>{t('PRONOS · 4 DERNIÈRES SEMAINES')}</Text>
            <Text style={[s.h1, { fontSize: 26 }]} numberOfLines={1}>{me ? t('Toi') : member?.display_name}</Text>
          </View>
          {member && <Pill label={t('{n} pts', { n: member.points })} bg={C.card} />}
        </View>

        {!data ? <BikeLoader /> : (
          <ScrollView contentContainerStyle={[CENTER, { paddingHorizontal: 20, paddingBottom: insets.bottom + 40, paddingTop: 8 }]}>
            {!withBets.length && (
              <Brut bg={C.brandSoft} style={{ marginTop: 12 }}>
                <Text style={s.h3}>{t('Rien à voir pour l\'instant')}</Text>
                <Text style={[s.muted, { marginTop: 4, lineHeight: 19 }]}>
                  {me ? t('Tu n\'as pas fait de prono sur les 4 dernières semaines.') : t('Les pronos des autres apparaissent ici dès que les paris de la course sont fermés.')}
                </Text>
              </Brut>
            )}
            {withBets.map((race) => {
              const oneDay = race.kind === 'one_day';
              const mine = data.bets.filter((b) => b.race_id === race.id).sort((a, b) => a.target.localeCompare(b.target, undefined, { numeric: true }));
              return (
                <View key={race.id} style={{ marginTop: 18 }}>
                  <Text style={s.h3}>{race.name}</Text>
                  <Text style={[s.muted, { marginBottom: 8 }]}>{new Date(race.first_start).toLocaleDateString(locale(), { weekday: 'short', day: 'numeric', month: 'long' })}</Text>
                  <View style={{ gap: 10 }}>
                    {mine.map((x) => {
                      const r = data.riders[x.rider_slug];
                      const res = data.results[`${x.race_id}|${x.target}`];
                      const p = data.pts[`${x.race_id}|${x.target}`];
                      const st = !res ? { t: t('En attente'), bg: C.card } : res === x.rider_slug ? { t: t('+{n} pts', { n: p ?? POINTS(x.target, oneDay, race.category) }), bg: C.ok } : (p ?? 0) > 0 ? { t: t('+{n} pts', { n: p }), bg: '#FFF3C4' } : { t: t('0 pt'), bg: C.lockedBg };
                      return (
                        <View key={x.target} style={[s.row, { backgroundColor: race.accent_soft, borderWidth: 2, borderColor: C.ink, borderRadius: 14, padding: 12, gap: 10 }]}>
                          <Avatar size={44} bg={race.accent} rider={{ slug: x.rider_slug, first_name: r?.first_name ?? '?', last_name: r?.last_name ?? '?', photo_url: r?.photo_url ?? null } as any} />
                          <View style={{ flex: 1 }}>
                            {!oneDay && <Text style={s.label}>{label(x.target, oneDay).toUpperCase()}</Text>}
                            <Text style={[s.h3, { marginTop: oneDay ? 0 : 2 }]} numberOfLines={1}>{r ? `${r.first_name} ${r.last_name}` : x.rider_slug}</Text>
                            {!!res && (() => { const pl = data.places[`${x.race_id}|${x.target}`]; const ps = placeStyle(pl); return (
                        <View style={{ alignSelf: 'flex-start', marginTop: 4, backgroundColor: ps.bg, borderWidth: 2, borderColor: C.ink, borderRadius: 999, paddingHorizontal: 9, paddingVertical: 2 }}>
                          <Text style={{ fontFamily: F.bold, fontSize: 12, color: C.ink }}>{ps.icon ? `${ps.icon} ` : ''}{placeLabel(pl)}</Text>
                        </View>); })()}
                          </View>
                          <Pill label={st.t} bg={st.bg} />
                        </View>
                      );
                    })}
                  </View>
                </View>
              );
            })}
            {!me && withBets.length > 0 && (
              <Text style={[s.muted, { marginTop: 18, fontSize: 12, textAlign: 'center' }]}>{t('Les pronos sur les courses pas encore parties restent cachés jusqu\'au départ.')}</Text>
            )}
          </ScrollView>
        )}
      </View>
    </Modal>
  );
}
