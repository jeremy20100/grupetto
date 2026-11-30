import { useCallback, useEffect, useState } from 'react';
import { CENTER } from '../layout';
import { t } from '../i18n';
import { Modal, Pressable, RefreshControl, ScrollView, Share, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BikeLoader } from '../components/BikeLoader';
import { IconArrow, IconEdit, IconShare } from '../components/Icons';
import { MemberBets } from './MemberBets';
import { Brut, Button, PressCard } from '../components/ui';
import { SCALE, supabase, type League } from '../lib';
import { MudAll } from '../components/Mud';
import { BORDER, C, F } from '../theme';
import { s } from '../styles';

type Row = { user_id: string; display_name: string; points: number; good_picks: number };

export function LeagueScreen({ league, userId, onRenamed }: { league: League; userId: string; onRenamed: (name: string) => void }) {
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
  const load = useCallback(async () => {
    setLoading(true);
    const { data } = await supabase.rpc('leaderboard', { p_league: league.id });
    setRows((data as Row[]) ?? []); setLoading(false); setLoaded(true);
  }, [league.id]);
  useEffect(() => { load(); }, [load]);

  if (!loaded) return <View style={[s.screen, { paddingBottom: 80 }]}><BikeLoader /></View>;
  const podium = [rows[1], rows[0], rows[2]];
  const heights = [96, 124, 74];
  const bgs = ['#FFFFFF', '#FFFFFF', '#FFFFFF'];
  const medal = ['#E3E3E3', '#FFD84D', '#E8B98A']; // 2e, 1er, 3e (ordre du podium)
  const NEUTRAL = '#EFEAE3';

  return (
    <ScrollView style={s.screen} contentContainerStyle={[CENTER, { paddingTop: insets.top + 12, paddingHorizontal: 20, paddingBottom: 120 }]}
      refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={C.ink} />}>
      <Text style={s.label}>{t('CLASSEMENT GÉNÉRAL · TOUTES COURSES')}</Text>
      <Pressable disabled={league.owner !== userId} onPress={() => { setNewName(league.name); setRenaming(true); }} style={[s.row, { gap: 10, marginTop: 2, alignSelf: 'flex-start' }]} accessibilityLabel="Renommer la ligue">
        <Text style={[s.h1, { flexShrink: 1 }]}>{league.name}</Text>
        {league.owner === userId && <View style={{ width: 34, height: 34, borderRadius: 17, borderWidth: BORDER, borderColor: C.ink, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center' }}>
          <IconEdit size={16} />
        </View>}
      </Pressable>

      {rows.length > 0 && (
        <View style={[s.row, { alignItems: 'flex-end', gap: 10, marginTop: 20 }]}>
          {podium.map((r, i) => (
            <View key={i} style={{ flex: 1, alignItems: 'center', gap: 6 }}>
              {r && (
                <>
                  <Brut radius={999} shadow={3} inner={{ width: 52, height: 52, padding: 0, alignItems: 'center', justifyContent: 'center' }}>
                    <Text style={{ fontFamily: F.title, fontSize: 18 }}>{r.display_name[0]?.toUpperCase()}</Text>
                  </Brut>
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
        {rows.map((r, i) => {
          const me = r.user_id === userId;
          const inner = (
            <View style={[s.row, { gap: 12 }]}>
              <Text style={{ fontFamily: F.num, fontSize: 16, width: 22 }}>{i + 1}</Text>
              <View style={{ width: 36, height: 36, borderRadius: 18, borderWidth: BORDER, borderColor: C.ink, backgroundColor: me ? NEUTRAL : C.card, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ fontFamily: F.bold }}>{r.display_name[0]?.toUpperCase()}</Text>
              </View>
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

      <PressCard style={{ marginTop: 18 }} onPress={() => Share.share({ message: t('Rejoins ma ligue « {l} » sur Grupetto avec le code {c}', { l: league.name, c: league.code }) })}>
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
      {/* Encart cyclo-cross, éclaboussé de boue */}
      <Brut style={{ marginTop: 18 }} bg="#E6F4D6" inner={{ paddingVertical: 22, paddingHorizontal: 20 }}>
        <MudAll />
        <Text style={s.label}>{t('BARÈME CYCLO-CROSS')}</Text>
        <View style={[s.row, { alignItems: 'flex-end', gap: 8, marginTop: 6 }]}>
          <Text style={{ fontFamily: F.title, fontSize: 40, lineHeight: 44, color: C.ink }}>20</Text>
          <Text style={{ fontFamily: F.title, fontSize: 18, color: C.ink, marginBottom: 6 }}>pts</Text>
        </View>
        <Text style={[s.txt, { marginTop: 4, lineHeight: 21 }]}>{t('Trouve le vainqueur de la course élite hommes. Un prono par course, rien si tu te plantes.')}</Text>
        <Text style={[s.txt, { marginTop: 8, lineHeight: 21, fontFamily: F.semi }]}>{t('Bonus rareté : jusqu\'à 40 pts si tu es presque seul de la ligue à l\'avoir choisi.')}</Text>
      </Brut>
      <Brut style={{ marginTop: 18 }}>
        <Text style={[s.h3, { marginBottom: 4 }]}>{t('Barème des points')}</Text>
        <Text style={[s.muted, { lineHeight: 19, color: '#444' }]}>{t('Bonus rareté sur chaque bon prono : points × (2 − part de la ligue qui a choisi le même coureur). Exemple avec 20 pts : 24 pts si 4 joueurs sur 5 l\'ont pris, 36 pts si tu es le seul sur 5.')}</Text>
        {SCALE.map((g) => (
          <View key={g.cat} style={{ marginTop: 10 }}>
            <Text style={{ fontFamily: F.bold, fontSize: 14, color: C.ink }}>{t(g.label)}</Text>
            {g.items.map((it) => (
              <View key={it} style={[s.row, { alignItems: 'flex-start', gap: 8, marginTop: 4 }]}>
                <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: C.ink, marginTop: 8 }} />
                <Text style={[s.txt, { flex: 1, fontSize: 14 }]}>{t(it)}</Text>
              </View>
            ))}
          </View>
        ))}
      </Brut>
      <MemberBets member={openMember} me={openMember?.user_id === userId} onClose={() => setOpenMember(null)} leagueId={league.id} />
      <Modal visible={renaming} transparent animationType="fade" onRequestClose={() => setRenaming(false)} statusBarTranslucent>
        <Pressable onPress={() => setRenaming(false)} style={{ flex: 1, backgroundColor: 'rgba(17,17,17,0.45)', justifyContent: 'center', padding: 28 }}>
          <Pressable onPress={() => {}}>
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
