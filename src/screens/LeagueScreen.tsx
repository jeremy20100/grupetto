import { useCallback, useEffect, useRef, useState } from 'react';
import { CENTER } from '../layout';
import { t } from '../i18n';
import { inviteUrl } from '../invite';
import { Leagues } from './Leagues';
import { Modal, Pressable, RefreshControl, ScrollView, Share, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BikeLoader } from '../components/BikeLoader';
import { IconArrow, IconEdit, IconShare } from '../components/Icons';
import { PlayerAvatar, useAvatars } from '../components/PlayerAvatar';
import { MemberBets } from './MemberBets';
import { GenderFilter, type Gender } from '../components/GenderFilter';
import { Brut, Button, PressCard } from '../components/ui';
import { supabase, type League } from '../lib';
import { BORDER, C, F } from '../theme';
import { s } from '../styles';

type Row = { user_id: string; display_name: string; points: number; good_picks: number };

export function LeagueScreen({ league, userId, name, leagues, onSwitch, onJoined, onRenamed }: {
  league: League; userId: string; name: string; leagues: { league: League; name: string }[];
  onSwitch: (id: string) => void; onJoined: (l: League, n: string) => void; onRenamed: (name: string) => void;
}) {
  const [adding, setAdding] = useState(false);
  const insets = useSafeAreaInsets();
  const [rows, setRows] = useState<Row[]>([]);
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [openMember, setOpenMember] = useState<Row | null>(null);
  const [renaming, setRenaming] = useState(false);
  const [newName, setNewName] = useState('');
  const [renameErr, setRenameErr] = useState<string | null>(null);
  const saveName = async () => {
    const { data, error } = await supabase.rpc('rename_league', { p_league: league.id, p_name: newName });
    if (error) { setRenameErr(error.message.includes('rename_league') ? t('Fonction absente : lance le patch 14 dans Supabase.') : error.message); return; }
    onRenamed(String(data)); setRenaming(false); setRenameErr(null);
  };
  // Progression depuis la dernière course terminée : classement actuel vs classement sans cette course
  const [moves, setMoves] = useState<Record<string, number>>({});
  const [g, setG] = useState<Gender>('all');
  const [allPts, setAllPts] = useState<{ user_id: string; race_id: string; points: number }[]>([]);
  const [genders, setGenders] = useState<Record<string, string>>({});
  const avatarOf = useAvatars(league.id);
  const shown = useRef<string | null>(null);   // ligue déjà affichée : changer de ligue remontre le vélo
  const load = useCallback(async () => {
    if (shown.current !== league.id) { setLoaded(false); setMoves({}); shown.current = league.id; }
    setLoading(true);
    const { data } = await supabase.rpc('leaderboard', { p_league: league.id });
    const list = (data as Row[]) ?? [];
    setRows(list); setLoading(false); setLoaded(true);
    const { data: pts } = await supabase.rpc('league_bet_points', { p_league: league.id });
    const allP = (pts as { user_id: string; race_id: string; points: number; place: number | null }[]) ?? [];
    setAllPts(allP);
    const ids = [...new Set(allP.map((p) => p.race_id))];
    if (ids.length) supabase.from('races').select('id, gender').in('id', ids).then(({ data: gr }) => setGenders(Object.fromEntries(((gr as { id: string; gender: string }[]) ?? []).map((x) => [x.id, x.gender]))));
    const scored = allP.filter((p) => p.place != null);
    const raceIds = [...new Set(scored.map((p) => p.race_id))];
    if (!raceIds.length) return setMoves({});
    const { data: rs } = await supabase.from('races').select('id, first_start').in('id', raceIds);
    const last = ((rs as { id: string; first_start: string }[]) ?? []).sort((a, b) => (a.first_start < b.first_start ? 1 : -1))[0]?.id;
    if (!last) return setMoves({});
    const before: Record<string, number> = {};
    list.forEach((r) => { before[r.user_id] = r.points; });
    scored.filter((p) => p.race_id === last).forEach((p) => { before[p.user_id] = (before[p.user_id] ?? 0) - p.points; });
    const rankOf = (score: Record<string, number>) => {
      const order = [...list].sort((a, b) => score[b.user_id] - score[a.user_id] || a.display_name.localeCompare(b.display_name));
      return Object.fromEntries(order.map((r, i) => [r.user_id, i + 1]));
    };
    const prev = rankOf(before);
    setMoves(Object.fromEntries(list.map((r, i) => [r.user_id, prev[r.user_id] - (i + 1)])));
  }, [league.id]);
  useEffect(() => { load(); }, [load]);

  if (!loaded) return <View style={[s.screen, { paddingBottom: 80 }]}><BikeLoader /></View>;
  // Classement Hommes ou Femmes : points recalculés sur les seules courses du filtre
  const board: Row[] = g === 'all' ? rows : rows.map((r) => {
    const mine = allPts.filter((p) => p.user_id === r.user_id && (genders[p.race_id] ?? 'M') === g);
    return { ...r, points: mine.reduce((a, p) => a + (p.points || 0), 0), good_picks: mine.filter((p) => p.points > 0).length };
  }).sort((a, b) => b.points - a.points || a.display_name.localeCompare(b.display_name));
  const podium = [board[1], board[0], board[2]];
  const heights = [96, 124, 74];
  const bgs = ['#FFFFFF', '#FFFFFF', '#FFFFFF'];
  const medal = ['#E3E3E3', '#FFD84D', '#E8B98A']; // 2e, 1er, 3e (ordre du podium)
  const NEUTRAL = '#EFEAE3';

  return (
    <ScrollView style={s.screen} contentContainerStyle={[CENTER, { paddingTop: insets.top + 12, paddingHorizontal: 20, paddingBottom: 120 }]}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={C.ink} />}>
      {/* tes ligues : on passe de l'une à l'autre, ou on en ajoute une */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 14, marginHorizontal: -20 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 20 }}>
        {leagues.map((m) => {
          const on = m.league.id === league.id;
          return (
            <Pressable key={m.league.id} onPress={() => onSwitch(m.league.id)} accessibilityRole="tab" accessibilityState={{ selected: on }}
              style={{ height: 36, paddingHorizontal: 14, borderRadius: 999, borderWidth: BORDER, borderColor: C.ink, backgroundColor: on ? '#DCEBFA' : C.card, justifyContent: 'center' }}>
              <Text style={{ fontFamily: on ? F.bold : F.semi, fontSize: 13, color: C.ink }} numberOfLines={1}>{m.league.name}</Text>
            </Pressable>
          );
        })}
        <Pressable onPress={() => setAdding(true)} accessibilityRole="button"
          style={{ height: 36, paddingHorizontal: 14, borderRadius: 999, borderWidth: BORDER, borderColor: C.ink, borderStyle: 'dashed', backgroundColor: 'transparent', justifyContent: 'center' }}>
          <Text style={{ fontFamily: F.bold, fontSize: 13, color: C.ink }}>{t('+ Ligue')}</Text>
        </Pressable>
      </ScrollView>
      <Modal visible={adding} animationType="slide" onRequestClose={() => setAdding(false)}>
        <View style={{ flex: 1, backgroundColor: C.bg, paddingTop: insets.top }}>
          <Leagues initialName={name} onCancel={() => setAdding(false)} onDone={(l, n) => { setAdding(false); onJoined(l, n); }} />
        </View>
      </Modal>
      <Text style={s.label}>{t('CLASSEMENT GÉNÉRAL · TOUTES COURSES')}</Text>
      <Pressable disabled={league.owner !== userId} onPress={() => { setNewName(league.name); setRenaming(true); }} style={[s.row, { gap: 10, marginTop: 2, alignSelf: 'flex-start' }]} accessibilityLabel="Renommer la ligue">
        <Text style={[s.h1, { flexShrink: 1 }]}>{league.name}</Text>
        {league.owner === userId && <View style={{ width: 34, height: 34, borderRadius: 17, borderWidth: BORDER, borderColor: C.ink, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center' }}>
          <IconEdit size={16} />
        </View>}
      </Pressable>

      <View style={{ marginTop: 16 }}><GenderFilter value={g} onChange={setG} /></View>
      {board.length > 0 && (
        <View style={[s.row, { alignItems: 'flex-end', gap: 10, marginTop: 20 }]}>
          {podium.map((r, i) => (
            <View key={i} style={{ flex: 1, alignItems: 'center', gap: 6 }}>
              {r && (
                <>
                  <PlayerAvatar seed={avatarOf(r.user_id)} size={56} />
                  <Text style={s.h3} numberOfLines={1}>{r.user_id === userId ? t('Toi') : r.display_name}</Text>
                </>
              )}
              <View style={{ width: '100%', height: heights[i], backgroundColor: bgs[i], borderWidth: BORDER, borderColor: C.ink, borderTopLeftRadius: 14, borderTopRightRadius: 14, alignItems: 'center', paddingTop: 10 }}>
                <View style={{ width: 38, height: 38, borderRadius: 19, borderWidth: BORDER, borderColor: C.ink, backgroundColor: medal[i], alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ fontFamily: F.title, fontSize: 18 }}>{[2, 1, 3][i]}</Text>
                </View>
                {r && <Text style={{ fontFamily: F.num, fontSize: 14 }}>{t('{n} pts', { n: r.points })}</Text>}
              </View>
            </View>
          ))}
        </View>
      )}
      <View style={{ height: BORDER, backgroundColor: C.ink }} />

      <View style={{ gap: 10, marginTop: 16 }}>
        {board.map((r, i) => {
          const me = r.user_id === userId;
          const inner = (
            <View style={[s.row, { gap: 12 }]}>
              <View style={{ width: 30, alignItems: 'center' }}>
                <Text style={{ fontFamily: F.num, fontSize: 16 }}>{i + 1}</Text>
                {g === 'all' && !!moves[r.user_id] && (
                  <Text style={{ fontFamily: F.bold, fontSize: 11, color: moves[r.user_id] > 0 ? '#1E8A4C' : '#C8372D' }}>
                    {moves[r.user_id] > 0 ? `▲${moves[r.user_id]}` : `▼${-moves[r.user_id]}`}
                  </Text>
                )}
              </View>
              <PlayerAvatar seed={avatarOf(r.user_id)} size={38} />
              <Text style={[s.txt, { flex: 1, fontFamily: me ? F.bold : F.semi }]} numberOfLines={1}>{me ? t('Toi') : r.display_name}</Text>
              <Text style={[s.muted, { fontSize: 12 }]}>{t('{n} bons', { n: r.good_picks })}</Text>
              <Text style={{ fontFamily: F.num, fontSize: 16, minWidth: 58, textAlign: 'right' }}>{t('{n} pts', { n: r.points })}</Text>
            </View>
          );
          // Tap sur un membre → ses pronos des 4 dernières semaines
          return (
            <PressCard key={r.user_id} onPress={() => setOpenMember(r)} bg={me ? NEUTRAL : C.card} shadow={3} radius={14} inner={{ paddingVertical: 10 }}>
              <View style={[s.row, { gap: 6 }]}>
                <View style={{ flex: 1 }}>{inner}</View>
                <IconArrow size={16} />
              </View>
            </PressCard>
          );
        })}
      </View>

      <PressCard style={{ marginTop: 18 }} onPress={() => Share.share({ message: t('Rejoins ma ligue « {l} » sur Grupetto : {u}', { l: league.name, u: inviteUrl(league.code) }) })}>
        <View style={[s.row, { justifyContent: 'space-between', gap: 10 }]}>
          <View style={{ flexShrink: 1 }}>
            <Text style={s.muted}>{t('Code d\'invitation')}</Text>
            <Text style={{ fontFamily: F.num, fontSize: 22, letterSpacing: 4 }}>{league.code}</Text>
          </View>
          <View style={[s.row, { gap: 6, backgroundColor: C.ink, borderWidth: BORDER, borderColor: C.ink, borderRadius: 12, paddingHorizontal: 14, height: 44 }]}>
            <IconShare color="#fff" /><Text style={{ fontFamily: F.bold, color: '#fff' }}>{t('Inviter')}</Text>
          </View>
        </View>
      </PressCard>
      <MemberBets member={openMember} me={openMember?.user_id === userId} onClose={() => setOpenMember(null)} leagueId={league.id} />
      <Modal visible={renaming} transparent animationType="fade" onRequestClose={() => setRenaming(false)} statusBarTranslucent>
        <Pressable onPress={() => setRenaming(false)} style={{ flex: 1, backgroundColor: 'rgba(17,17,17,0.45)', justifyContent: 'center', padding: 28 }}>
          <Pressable onPress={() => {}} style={{ width: '100%', maxWidth: 440, alignSelf: 'center' }}>
            <Brut bg={C.bg} radius={20} inner={{ padding: 20 }}>
              <Text style={{ fontFamily: F.title, fontSize: 20, color: C.ink }}>{t('Renommer la ligue')}</Text>
              <TextInput value={newName} onChangeText={setNewName} maxLength={40} autoFocus
                style={{ marginTop: 14, height: 50, borderWidth: BORDER, borderColor: C.ink, borderRadius: 12, backgroundColor: C.card, paddingHorizontal: 14, fontFamily: F.semi, fontSize: 16, color: C.ink }} />
              {renameErr && <Text style={{ color: C.error, fontFamily: F.semi, marginTop: 8 }}>{renameErr}</Text>}
              <View style={{ marginTop: 16, gap: 10 }}>
                <Button label={t('Enregistrer')} onPress={saveName} disabled={!newName.trim()} />
                <Pressable onPress={() => setRenaming(false)} style={{ height: 44, alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ fontFamily: F.bold, fontSize: 15, textDecorationLine: 'underline' }}>{t('Annuler')}</Text>
                </Pressable>
              </View>
            </Brut>
          </Pressable>
        </Pressable>
      </Modal>
    </ScrollView>
  );
}
