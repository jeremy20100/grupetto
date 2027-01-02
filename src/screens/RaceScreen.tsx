import { useEffect, useMemo, useRef, useState } from 'react';
import { CENTER, useLayout } from '../layout';
import { getLang, locale, t } from '../i18n';
import { Linking, Pressable, RefreshControl, ScrollView, Text, View } from 'react-native';
import { Image } from 'expo-image';
import { flagUrl } from '../flags';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { Avatar } from '../components/Avatar';
import { BikeLoader } from '../components/BikeLoader';
import { Replay } from '../components/Replay';
import { TerrainChips } from '../components/Terrain';
import { WeatherLine } from '../components/Weather';
import { BigCup, IconArrow, IconBack, IconBike, IconCheck, IconEdit, IconClock, IconLock, IconPodium, IconProfile, IconTrophy } from '../components/Icons';
import { Brut, Button, Pill, PressCard, RoundButton } from '../components/ui';
import { useRaceData } from '../data';
import { supabase } from '../lib';
import { Confirm } from '../components/Confirm';
import { CLASSIFS, POINTS, STAGE_TYPE, classifWindow, countdown, fmtDay, stageWindow, type Race, type Stage, type WindowState } from '../lib';
import { BORDER, C, F } from '../theme';
import { s } from '../styles';
import { Picker } from './Picker';

// Profil schématique selon le type (pas d'altimétrie réelle disponible)
const PROFILE_PATH: Record<string, string> = {
  flat: 'M0 46 L80 44 L160 45 L240 43 L318 44',
  hilly: 'M0 48 L40 40 L70 46 L110 30 L150 42 L190 28 L230 40 L270 26 L318 34',
  mountain: 'M0 50 L40 44 L70 30 L95 40 L130 26 L160 38 L200 34 L240 22 L280 12 L318 4',
  itt: 'M0 46 L318 30',
  cx: 'M0 40 C20 20 40 50 60 34 S100 20 120 40 S160 50 180 30 S220 24 240 42 S290 30 318 36',
};

export function RaceScreen({ race, leagueId, userId, onBack }: { race: Race; leagueId: string; userId: string; onBack: () => void }) {
  const insets = useSafeAreaInsets();
  const d = useRaceData(race.id, leagueId, userId);
  const oneDay = race.kind === 'one_day';
  const [selN, setSelN] = useState<number | null>(null);
  const [moreRes, setMoreRes] = useState(false);
  const [, setTick] = useState(0);                       // le compte à rebours se met à jour chaque minute
  useEffect(() => { const t = setInterval(() => setTick((x) => x + 1), 60e3); return () => clearInterval(t); }, []);
  const provisional = d.riders.some((r) => r.provisional);   // liste officielle pas encore publiée
  // Podium des résultats : si un coureur n'est pas inscrit à cette course, on va chercher sa fiche (photo) dans « riders »
  const [extra, setExtra] = useState<Record<string, any>>({});
  useEffect(() => {
    const names = (race.results_top?.length ? race.results_top.map((x) => x.name) : race.last_edition?.podium ?? []).slice(0, 3);
    const slug = (n: string) => n.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    const slugs = names.map(slug).filter(Boolean);
    if (!slugs.length) return;
    supabase.from('riders').select('*').in('slug', slugs).then(({ data }) => {
      setExtra(Object.fromEntries((data ?? []).map((r: any) => [`${r.first_name} ${r.last_name}`.toLowerCase(), r])));
    });
  }, [race.id]);
  const { contentW: screenW } = useLayout();
  const [pick, setPick] = useState<{ target: string; title: string; subtitle: string; win: WindowState; youngOnly?: boolean } | null>(null);
  const carousel = useRef<any>(null);
  const year = new Date(race.first_start).getFullYear();

  const wins = useMemo(() => d.stages.map((st) => stageWindow(st, race.tz, race.open_days)), [d.stages, race]);
  // étape par défaut : la première pas encore verrouillée
  useEffect(() => {
    if (!d.stages.length || selN != null) return;
    const i = wins.findIndex((w) => w.state !== 'locked');
    const idx = i === -1 ? d.stages.length - 1 : i;
    setSelN(d.stages[idx].n);
    setTimeout(() => carousel.current?.scrollTo({ x: Math.max(0, idx * 70 - 120), animated: false }), 50);
  }, [d.stages, wins, selN]);

  const st = d.stages.find((x) => x.n === selN);
  const stWin = st ? wins[d.stages.indexOf(st)] : undefined;
  const target = st ? `stage:${st.n}` : '';
  const pickR = d.bySlug[d.mine[target]];
  const totalPts = Object.values(d.myPts).reduce((a, x) => a + (x || 0), 0);

  // Liste provisoire : petit pop-up avant d'ouvrir le choix (une fois par phase et par course)
  const [notice, setNotice] = useState<{ s0: Stage; w: WindowState; phase: 'early' | 'late' } | null>(null);
  const seenNotice = useRef(new Set<string>());
  const [alertMsg, setAlertMsg] = useState<'ok' | 'err' | null>(null);
  const tryPicker = (s0: Stage, w: WindowState) => {
    const left = new Date(race.first_start).getTime() - Date.now();
    const phase = left > 3 * 3600e3 ? 'early' : left > 3600e3 ? 'late' : null;
    if (provisional && w.state === 'open' && phase && !seenNotice.current.has(`${race.id}:${phase}`)) { setNotice({ s0, w, phase }); return; }
    openPicker(s0, w);
  };
  const openPicker = (s0: Stage, w: WindowState) => setPick({
    target: `stage:${s0.n}`, win: w,
    title: oneDay ? race.name : `${s0.start_city} → ${s0.finish_city}`,
    subtitle: oneDay ? `${fmtDay(s0.date)} · ${t('{n} pts', { n: POINTS('stage:1', true, race.category) })}` : `${t('Étape {n}', { n: s0.n })} · ${t(STAGE_TYPE[s0.type])}`,
  });

  const pillState = (w: WindowState, t: string) => {
    const res = d.results[t];
    if (res) return d.mine[t] === res ? 'won' : 'lost';
    return w.state;
  };

  return (
    <View style={s.screen}>
      <ScrollView contentContainerStyle={[CENTER, { paddingTop: insets.top + 8, paddingBottom: 120 }]}
        refreshControl={<RefreshControl refreshing={d.loading} onRefresh={d.load} tintColor={C.ink} />}>
        <View style={[s.row, { paddingHorizontal: 20, gap: 12 }]}>
          <RoundButton onPress={onBack} label={t('Retour')}><IconBack /></RoundButton>
          <View style={{ flex: 1, flexShrink: 1 }}>
            <Text style={[s.h1, { fontSize: 22, lineHeight: 26 }]}>{race.name}</Text>
            <Text style={s.muted}>{race.series}{race.location ? ` · ${race.location}` : ''}</Text>
          </View>
          <Pill label={t('{n} pts', { n: totalPts })} bg={race.accent} />
        </View>

        {d.loaded && !oneDay && (
          <ScrollView ref={carousel} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, paddingVertical: 16, gap: 10 }}>
            {d.stages.map((x, i) => {
              const ps = pillState(wins[i], `stage:${x.n}`); const sel = x.n === selN;
              const bg = sel ? race.accent : ps === 'won' ? C.ok : ps === 'locked' || ps === 'lost' ? C.lockedBg : C.card;
              return (
                <Pressable key={x.n} onPress={() => setSelN(x.n)} style={{ alignItems: 'center', gap: 6, width: 60 }}>
                  <View style={{ width: sel ? 60 : 54, height: sel ? 60 : 54, borderRadius: 16, borderWidth: BORDER, borderColor: C.ink, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
                    <Text style={{ fontFamily: F.num, fontSize: 19, color: ps === 'locked' && !sel ? C.muted : C.ink }}>{x.n}</Text>
                    {ps === 'won' ? <IconCheck size={12} color={C.ink} /> : <IconProfile type={x.type} size={22} color={ps === 'locked' && !sel ? C.muted : C.ink} />}
                  </View>
                  <Text style={{ fontFamily: sel ? F.bold : F.body, fontSize: 11, color: sel ? C.ink : C.muted }}>{fmtDay(x.date).replace('.', '')}</Text>
                </Pressable>
              );
            })}
          </ScrollView>
        )}

        {d.loaded && st && stWin && (
          <View style={{ paddingHorizontal: 20, marginTop: oneDay ? 18 : 0 }}>
            <Brut bg={race.accent_soft}>
              <View style={[s.row, { justifyContent: 'space-between', gap: 10, alignItems: 'flex-start' }]}>
                <Text style={[s.label, { flex: 1 }]}>{oneDay ? fmtDay(st.date).toUpperCase() : `${t('ÉTAPE {n}', { n: st.n })} · ${t(STAGE_TYPE[st.type]).toUpperCase()}`}</Text>
                <View style={[s.row, { gap: 5, backgroundColor: stWin.state === 'open' ? C.ink : C.card, borderRadius: 999, borderWidth: BORDER, borderColor: C.ink, paddingHorizontal: 9, paddingVertical: 3 }]}>
                  {stWin.state !== 'locked' && <IconClock size={15} color="transparent" line={stWin.state === 'open' ? '#fff' : C.ink} />}
                  <Text style={{ fontFamily: F.num, fontSize: 12, color: stWin.state === 'open' ? '#fff' : C.ink }}>
                    {stWin.state === 'open' ? countdown(stWin.closesAt) : stWin.state === 'soon' ? t('Dans {d}', { d: countdown(stWin.opensAt) ?? '' }) : t('Verrouillé')}
                  </Text>
                </View>
              </View>
              <Text style={[s.h2, { fontSize: 20, marginTop: 8 }]}>{oneDay ? race.name : `${st.start_city} → ${st.finish_city}`}</Text>
              {race.weather && race.weather.date === String(st.date).slice(0, 10) && (
                <View style={{ marginTop: 10 }}><WeatherLine wx={race.weather} /></View>
              )}
              {/* Profil du parcours, avec les pictos du terrain posés dessus (cyclo-cross) */}
              <View style={{ marginTop: 10 }}>
                <Svg width="100%" height={58} viewBox="0 0 318 58" preserveAspectRatio="none">
                  <Path d={`${PROFILE_PATH[st.type] ?? PROFILE_PATH.flat} L318 58 L0 58 Z`} fill={race.accent} stroke={C.ink} strokeWidth={2} strokeLinejoin="round" />
                </Svg>
              </View>
              {race.terrain?.length ? (
                <View style={{ marginTop: 14, marginBottom: 4 }}><TerrainChips tags={race.terrain} /></View>
              ) : (
                <View style={[s.row, { gap: 8, marginTop: 10, flexWrap: 'wrap' }]}>
                  {st.km ? <Pill label={`${st.km} km`} /> : null}
                  {st.elev_m ? <Pill label={`D+ ${st.elev_m} m`} /> : null}
                  {st.type !== 'cx' && <Pill label={STAGE_TYPE[st.type]} />}
                </View>
              )}
              {(st.climbs ?? []).map((c) => <Text key={c} style={[s.muted, { color: '#333', marginTop: 6 }]}>⛰ {c}</Text>)}
              <View style={[s.row, { marginTop: 12, gap: 8, alignItems: 'flex-start' }]}>
                {stWin.state === 'open' ? <IconLock open color={C.ok} /> : stWin.state === 'soon' ? <IconClock /> : <IconLock color={C.locked} />}
                <Text style={[s.muted, { fontFamily: F.semi, color: C.ink, flex: 1, lineHeight: 22 }]}>
                  {stWin.state === 'open' ? t('Les paris sont ouverts jusqu\'au ') : stWin.state === 'soon' ? t('Les paris ouvrent le ') : t('Les paris sont fermés')}
                  {stWin.state !== 'locked' && (
                    <Text style={{ fontFamily: F.bold }}>
                      {(stWin.state === 'open' ? stWin.closesAt : stWin.opensAt).toLocaleString(locale(), { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' }).replace(':', getLang() === 'fr' ? 'h' : ':')}
                    </Text>
                  )}
                </Text>
              </View>
              <View style={[s.row, { marginTop: 8, gap: 8 }]}>
                <IconPodium size={22} color={race.accent} />
                <Text style={[s.muted, { fontFamily: F.semi, color: C.ink }]}>{t('Vainqueur trouvé')}</Text>
                <View style={{ borderRadius: 999, borderWidth: BORDER, borderColor: C.ink, paddingHorizontal: 10, paddingVertical: 3, backgroundColor: race.accent }}>
                  <Text style={{ fontFamily: F.bold, fontSize: 12, color: C.ink }}>{d.myPts[target] ? t('+{n} pts', { n: d.myPts[target] }) : t('{a} à {b} pts', { a: POINTS(target, oneDay, race.category), b: POINTS(target, oneDay, race.category) * 2 })}</Text>
                </View>
              </View>
            </Brut>

            <Text style={[s.h2, { marginTop: 22, marginBottom: 10 }]}>{t('Ton prono')}</Text>
            {pickR ? (
              <View style={{ marginTop: 22 }}>
              {/* Coupe jaune inclinée qui dépasse derrière le cadre, en haut à droite */}
              <View pointerEvents="none" style={{ position: 'absolute', top: -46, right: -14, transform: [{ rotate: '18deg' }] }}>
                <BigCup size={76} />
              </View>
              <PressCard onPress={() => tryPicker(st, stWin)} disabled={stWin.state === 'locked'} bg="#FFF3C4">
                <View style={[s.row, { gap: 14 }]}>
                  <Avatar rider={pickR} size={56} bg={race.accent} />
                  <View style={{ flex: 1, flexShrink: 1 }}>
                    <Text style={[s.h3, { fontSize: 17 }]}>{pickR.first_name} {pickR.last_name}</Text>
                    <Text style={s.muted}>{pickR.team}</Text>
                  </View>
                  {stWin.state === 'locked' && <IconLock color={C.locked} />}
                  {stWin.state === 'open' && (
                    <View accessibilityLabel="Modifier mon prono" style={{ width: 40, height: 40, borderRadius: 20, borderWidth: BORDER, borderColor: C.ink, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center' }}>
                      <IconEdit />
                    </View>
                  )}
                </View>
              </PressCard>
              {pickR.absent && stWin.state !== 'locked' && (
                <View style={{ marginTop: 12, padding: 12, borderRadius: 12, borderWidth: BORDER, borderColor: C.ink, backgroundColor: C.warn }}>
                  <Text style={[s.txt, { fontFamily: F.bold, fontSize: 14, lineHeight: 20 }]}>
                    {t("{name} n'est pas sur la liste de départ officielle : change ton prono, sinon il ne rapportera aucun point.", { name: `${pickR.first_name} ${pickR.last_name}` })}
                  </Text>
                </View>
              )}
              </View>
            ) : (
              // Paris fermés (course partie ou terminée) : bouton verrouillé, plus d'accès au choix
              <Button label={(stWin.state === 'open' ? t('Choisir mon vainqueur') : stWin.state === 'locked' ? t('Paris fermés') : t('Voir les coureurs'))}
                onPress={() => tryPicker(st, stWin)} disabled={stWin.state === 'locked'} dim={false}
                icon={stWin.state === 'locked' ? <IconLock color={C.locked} /> : stWin.state === 'open' ? <IconTrophy size={20} /> : undefined}
                bg={stWin.state === 'open' ? '#FFD84D' : C.card} />
            )}
          </View>
        )}

        {d.loaded && !oneDay && d.stages[0] && (
          <>
            <Text style={[s.h2, { marginTop: 22, marginBottom: 10, paddingHorizontal: 20 }]}>{t('Les maillots')}</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, gap: 10 }}>
              {CLASSIFS.map((c) => {
                const w = classifWindow(d.stages[0], race.tz); const r = d.bySlug[d.mine[c.key]];
                return (
                  <PressCard key={c.key} shadow={3} radius={14} bg={r ? race.accent_soft : C.card} style={{ width: 118 }}
                    onPress={() => setPick({ target: c.key, title: t(c.label), subtitle: `${t(c.sub)} · ${t("{n} pts", { n: POINTS(c.key, false, race.category) })}`, win: w, youngOnly: c.key === 'bianca' })}>
                    <View style={{ width: 28, height: 28, borderRadius: 8, borderWidth: BORDER, borderColor: C.ink, backgroundColor: c.color }} />
                    <Text style={[s.h3, { fontSize: 14, marginTop: 8 }]} numberOfLines={2}>{t(c.label).replace('Maglia ', '')}</Text>
                    <Text style={[s.muted, { fontSize: 12 }]} numberOfLines={1}>{r ? r.last_name : w.state === 'open' ? t('À parier') : w.state === 'soon' ? t('Bientôt') : t('Verrouillé')}</Text>
                  </PressCard>
                );
              })}
            </ScrollView>
          </>
        )}

        {d.loaded && <View style={{ paddingHorizontal: 20 }}>
          {(race.results_top?.length || race.last_edition) && (() => {
            // Course terminée : résultats de cette édition ; sinon ceux de l'édition précédente
            const le = race.results_top?.length
              ? { year: race.results_year ?? new Date(race.first_start).getFullYear(), podium: race.results_top.slice(0, 3).map((x) => x.name), results: race.results_top }
              : race.last_edition!;
            type ResRow = { pos: number; name: string; nat?: string; team?: string; time?: string };
            const res: ResRow[] = le.results?.length ? le.results : le.podium.map((name, i) => ({ pos: i + 1, name }));
            const riderOf = (n: string) => d.riders.find((x) => `${x.first_name} ${x.last_name}`.toLowerCase() === n.toLowerCase())
              ?? extra[n.toLowerCase()]
              ?? { slug: n, first_name: n.split(' ')[0], last_name: n.split(' ').slice(1).join(' ') || n, team: '', team_slug: '', nat: '', dob: null, photo_url: null, photo_page: null, photo_author: null, photo_license: null };
            const innerW = screenW - 48 - 28;           // largeur visible du tableau
            const nameW = Math.max(120, innerW - 24 - 36 - 30 - 40); // le temps est à moitié visible : on glisse pour le voir
            const rows = moreRes ? res : res.slice(0, 3);
            const medal = ['#FFD84D', '#E3E3E3', '#E8B98A'];
            return (
              <Brut style={{ marginTop: 22 }} bg="#DCEBFA">
                <View style={[s.row, { gap: 8 }]}>
                  <IconTrophy size={18} />
                  <Text style={s.h3}>{t('Résultats {y}', { y: le.year })}</Text>
                </View>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 10, marginHorizontal: -14 }} contentContainerStyle={{ paddingHorizontal: 14 }}>
                  <View>
                    {rows.map((x, i) => (
                      <View key={x.pos} style={[s.row, { gap: 10, paddingVertical: i < 3 ? 7 : 6, borderTopWidth: i === 0 ? 0 : 1, borderTopColor: 'rgba(17,17,17,0.12)' }]}>
                        <View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: i < 3 ? BORDER : 0, borderColor: C.ink, backgroundColor: i < 3 ? medal[i] : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                          <Text style={{ fontFamily: F.num, fontSize: 12 }}>{x.pos}</Text>
                        </View>
                        {i < 3 ? <Avatar rider={riderOf(x.name)} size={36} bg={i === 0 ? race.accent : C.card} />
                          : <View style={{ width: 36, alignItems: 'center' }}>{flagUrl(x.nat) ? <Image source={{ uri: flagUrl(x.nat)! }} style={{ width: 20, height: 14, borderRadius: 2, borderWidth: 1, borderColor: C.ink }} /> : null}</View>}
                        <Text style={[s.h3, { width: nameW, fontSize: 15, color: i < 3 ? C.ink : C.muted }]} numberOfLines={1}>{x.name}</Text>
                        <Text style={{ fontFamily: F.num, fontSize: 14, width: 80, color: i < 3 ? C.ink : C.muted }}>{x.time ?? ''}</Text>
                      </View>
                    ))}
                  </View>
                </ScrollView>
                {res.length > 3 && (
                  <Pressable onPress={() => setMoreRes((v) => !v)} style={{ marginTop: 12, alignSelf: 'center', borderRadius: 999, borderWidth: BORDER, borderColor: C.ink, backgroundColor: C.card, paddingHorizontal: 14, height: 36, justifyContent: 'center' }}>
                    <Text style={{ fontFamily: F.bold, fontSize: 13 }}>{moreRes ? t('Voir moins') : t('Voir plus')}</Text>
                  </Pressable>
                )}
              </Brut>
            );
          })()}
          {!!race.past_winners?.length && (
            <Brut style={{ marginTop: 16 }}>
              <View style={[s.row, { gap: 8, marginBottom: 8 }]}>
                <IconTrophy size={18} />
                <Text style={s.h3}>{t('Les {n} derniers vainqueurs', { n: race.past_winners.length })}</Text>
              </View>
              {race.past_winners.map((w, i) => (
                <View key={w.year} style={[s.row, { gap: 10, paddingVertical: 6, borderTopWidth: i ? 1 : 0, borderTopColor: 'rgba(17,17,17,0.12)' }]}>
                  <Text style={{ fontFamily: F.num, fontSize: 14, width: 44, color: C.ink }}>{w.year}</Text>
                  {flagUrl(w.nat) ? <Image source={{ uri: flagUrl(w.nat)! }} style={{ width: 20, height: 14, borderRadius: 2, borderWidth: 1, borderColor: C.ink }} /> : <View style={{ width: 20 }} />}
                  <Text style={[s.txt, { flex: 1, fontFamily: F.semi }]} numberOfLines={1}>{w.name}</Text>
                </View>
              ))}
            </Brut>
          )}
          {race.replay_video_id && (
            <Replay id={race.replay_video_id} title={race.replay_video_title} year={race.replay_video_date ? Number(race.replay_video_date.slice(0, 4)) : (race.last_edition?.year ?? new Date(race.first_start).getFullYear() - 1)} accent={race.accent} />
          )}
          {(() => {
            // Pas de texte rédigé pour cette course : on en compose un à partir de ses infos
            const day = new Date(race.first_start).toLocaleDateString(locale(), { weekday: 'long', day: 'numeric', month: 'long' });
            const hour = new Date(race.first_start).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit', timeZone: race.tz });
            const serie = race.series && !/^C\d|^CN|^CM/.test(race.series) ? race.series : null;
            const info = race.info ?? (race.discipline === 'cx'
              ? t(race.schedule?.length ? '{what} à {where}, le {day}. Départ des élites hommes à {hour}.' : '{what} à {where}, le {day}. Départ des élites hommes vers {hour}.', {
                  what: serie ? t(/coupe du monde/i.test(serie) ? 'Manche de la {s}' : 'Manche du {s}', { s: t(serie) }) : t('Cyclo-cross'),
                  where: race.location ?? race.name, day, hour: getLang() === 'fr' ? hour.replace(':', 'h') : hour })
              : null);
            if (!info) return null;
            return (
            <Brut style={{ marginTop: 16 }}>
              <View style={[s.row, { gap: 8, marginBottom: 8 }]}>
                <IconBike size={20} />
                <Text style={s.h3}>{t('Infos pratiques')}</Text>
              </View>
              <Text style={[s.txt, { lineHeight: 22 }]}>{info}</Text>
              {!!race.schedule?.length && (
                <View style={{ marginTop: 10, gap: 4 }}>
                  <Text style={[s.label, { marginBottom: 2 }]}>{t('HORAIRES')}</Text>
                  {race.schedule.map((x) => (
                    <View key={x.label} style={[s.row, { justifyContent: 'space-between' }]}>
                      <Text style={s.txt}>{t(x.label)}</Text>
                      <Text style={{ fontFamily: F.num, fontSize: 14, color: C.ink }}>{getLang() === 'fr' ? x.time.replace(':', 'h') : x.time}</Text>
                    </View>
                  ))}
                </View>
              )}
              {race.info_url && (
                <Pressable onPress={() => Linking.openURL(race.info_url!)} style={[s.row, { gap: 6, marginTop: 12, alignSelf: 'flex-start' }]} accessibilityRole="link">
                  <Text style={{ fontFamily: F.bold, fontSize: 14, textDecorationLine: 'underline' }}>{t('En savoir plus')}</Text>
                  <IconArrow size={16} />
                </Pressable>
              )}
            </Brut>
            );
          })()}
        </View>}
      </ScrollView>

      {!d.loaded && (
        <View style={{ position: 'absolute', left: 0, right: 0, top: insets.top + 70, bottom: 80 }}>
          <BikeLoader color={race.accent} />
        </View>
      )}

      <Confirm visible={!!notice}
        title={notice?.phase === 'late' ? t('La vraie liste arrive 🏁') : t('Liste provisoire 🚧')}
        message={notice?.phase === 'late'
          ? t("La liste officielle n'est pas encore sortie. Elle arrive au plus tard 1 h avant le départ.")
          : t("Pour l'instant, c'est le top 40 UCI. La vraie liste arrive 1 à 3 h avant le départ.")}
        confirmLabel={t('Je choisis mon coureur')} cancelLabel={null}
        altLabel={t('📬 Me prévenir par mail')}
        onAlt={async () => {
          const n = notice!; seenNotice.current.add(`${race.id}:${n.phase}`); setNotice(null);
          const { error } = await supabase.from('list_alerts').upsert({ user_id: userId, race_id: race.id }, { onConflict: 'user_id,race_id', ignoreDuplicates: true });
          setAlertMsg(error ? 'err' : 'ok');
        }}
        onConfirm={() => { const n = notice!; seenNotice.current.add(`${race.id}:${n.phase}`); setNotice(null); openPicker(n.s0, n.w); }}
        onCancel={() => setNotice(null)} />
      <Confirm visible={!!alertMsg}
        title={alertMsg === 'ok' ? t("C'est noté 📬") : t('Oups')}
        message={alertMsg === 'ok' ? t('Tu reçois un mail dès que la vraie liste est là.') : t("L'alerte n'a pas pu être enregistrée. Réessaie dans un instant.")}
        confirmLabel={t('OK')} cancelLabel={null}
        onConfirm={() => setAlertMsg(null)} onCancel={() => setAlertMsg(null)} />
      {pick && (
        <Picker visible onClose={() => setPick(null)} onSaved={d.load}
          raceId={race.id} year={year} target={pick.target} title={pick.title} subtitle={pick.subtitle} win={pick.win}
          riders={d.riders} suggestions={d.sugg[pick.target] ?? []} current={d.mine[pick.target]}
          others={d.others(pick.target)} youngOnly={pick.youngOnly} accent={race.accent} accentSoft={race.accent_soft} />
      )}
    </View>
  );
}
