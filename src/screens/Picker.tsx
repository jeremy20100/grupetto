import { useMemo, useState } from 'react';
import { locale, t } from '../i18n';
import { CONTENT_MAX } from '../layout';
import { FlatList, Linking, Modal, Pressable, Text, TextInput, View } from 'react-native';
import { Image } from 'expo-image';
import { flagUrl, teamCode } from '../flags';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Avatar } from '../components/Avatar';
import { IconCheck, IconClose, IconSearch } from '../components/Icons';
import { Brut, Button, Chip, RoundButton } from '../components/ui';
import { countdown, fmtDate, supabase, type Rider, type WindowState, provisionalNote } from '../lib';
import { BORDER, C, F } from '../theme';
import { s } from '../styles';

type Props = {
  visible: boolean; onClose: () => void; onSaved: () => void;
  raceId: string; year: number; target: string; title: string; subtitle: string;
  win: WindowState; riders: Rider[]; suggestions: { slug: string; score: number }[]; current?: string;
  others: { name: string; rider_slug: string }[]; youngOnly?: boolean; accent: string; accentSoft: string;
};

const norm = (t: string) => t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export function Picker(p: Props) {
  const insets = useSafeAreaInsets();
  const [q, setQ] = useState('');
  const [mode, setMode] = useState<'sugg' | 'all'>(p.suggestions.length ? 'sugg' : 'all');
  const [picked, setPicked] = useState<string | undefined>(p.current);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const bySlug = useMemo(() => Object.fromEntries(p.riders.map((r) => [r.slug, r])), [p.riders]);
  const scoreOf = useMemo(() => Object.fromEntries(p.suggestions.map((x) => [x.slug, x.score])), [p.suggestions]);
  const youngCut = `${p.year - 25}-01-01`;
  const starters = p.riders.filter((r) => !r.absent);   // absents de la liste officielle : plus proposés
  const pool = p.youngOnly ? starters.filter((r) => r.dob && r.dob >= youngCut) : starters;
  const open = p.win.state === 'open';

  const list = useMemo(() => {
    if (q.trim().length >= 2) {
      const n = norm(q);
      return pool.filter((r) => norm(`${r.first_name} ${r.last_name} ${r.team}`).includes(n));
    }
    if (mode === 'sugg') return p.suggestions.map((x) => bySlug[x.slug]).filter(Boolean);
    // « Tous » : du plus fort au moins fort — score de suggestion, puis classement UCI, puis nom
    const rank = (r: Rider) => r.uci_rank ?? 9999;
    return [...pool].sort((a, b) => (scoreOf[b.slug] ?? -1) - (scoreOf[a.slug] ?? -1) || rank(a) - rank(b) || a.last_name.localeCompare(b.last_name));
  }, [q, mode, pool, p.suggestions, bySlug, scoreOf]);

  const remove = async () => {
    setBusy(true); setErr(null);
    const { error } = await supabase.from('bets').delete().eq('race_id', p.raceId).eq('target', p.target).eq('rider_slug', p.current!);
    setBusy(false);
    if (error) setErr(t('Impossible de retirer ce prono, les paris sont peut-être fermés.'));
    else { p.onSaved(); p.onClose(); }
  };
  const save = async () => {
    if (!picked) return;
    setBusy(true); setErr(null);
    const { error } = await supabase.from('bets')
      .upsert({ race_id: p.raceId, target: p.target, rider_slug: picked, updated_at: new Date().toISOString() }, { onConflict: 'user_id,race_id,target' });
    setBusy(false);
    if (error) setErr(error.message.includes('row-level') ? t('Les paris sont fermés pour ce choix.') : error.message);
    else { p.onSaved(); p.onClose(); }
  };

  const status = open
    ? { t: t('Ferme dans {d}', { d: countdown(p.win.closesAt) ?? '—' }), bg: C.ink, c: '#fff' }
    : p.win.state === 'soon' ? { t: t('Paris ouverts le {d}', { d: fmtDate(p.win.opensAt) }), bg: C.card, c: C.ink }
    : { t: t('Paris verrouillés'), bg: C.lockedBg, c: C.muted };
  const pickedR = picked ? bySlug[picked] : undefined;

  return (
    <Modal visible={p.visible} animationType="slide" presentationStyle="pageSheet" onRequestClose={p.onClose}>
      <View style={[s.screen, { paddingTop: 18 }]}>
      {/* sur ordi : même colonne centrée que les autres écrans */}
      <View style={{ flex: 1, width: '100%', maxWidth: CONTENT_MAX, alignSelf: 'center' }}>
        <View style={{ paddingHorizontal: 20 }}>
          <View style={[s.row, { justifyContent: 'space-between', alignItems: 'flex-start' }]}>
            <View style={{ flex: 1, flexShrink: 1, paddingRight: 12 }}>
              <Text style={s.label}>{p.subtitle.toUpperCase()}</Text>
              <Text style={[s.h1, { fontSize: 24, lineHeight: 28, marginTop: 2 }]}>{p.title}</Text>
            </View>
            <RoundButton onPress={p.onClose} label={t('Fermer')}><IconClose /></RoundButton>
          </View>

          <View style={{ marginTop: 10, borderRadius: 999, borderWidth: BORDER, borderColor: C.ink, backgroundColor: status.bg, alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 5 }}>
            <Text style={{ fontFamily: F.num, fontSize: 13, color: status.c }}>{status.t}</Text>
          </View>

          {p.win.state === 'locked' && p.others.length > 0 && (
            <Brut style={{ marginTop: 12 }} bg={p.accentSoft}>
              <Text style={[s.h3, { marginBottom: 6 }]}>{t('Les choix de ta ligue')}</Text>
              {p.others.map((o) => (
                <Text key={o.name} style={s.txt}>{o.name} → {bySlug[o.rider_slug] ? `${bySlug[o.rider_slug].first_name} ${bySlug[o.rider_slug].last_name}` : o.rider_slug}</Text>
              ))}
            </Brut>
          )}

          {p.riders.some((r) => r.provisional) && (
            <View style={{ marginTop: 12, borderWidth: BORDER, borderColor: C.ink, borderRadius: 12, padding: 10, backgroundColor: p.accentSoft }}>
              <Text style={[s.txt, { fontSize: 13, lineHeight: 18 }]}>{provisionalNote()}</Text>
            </View>
          )}
          <View style={[s.row, { marginTop: 14, backgroundColor: C.card, borderWidth: BORDER, borderColor: C.ink, borderRadius: 12, paddingHorizontal: 14, height: 48, gap: 10 }]}>
            <IconSearch />
            <TextInput style={{ flex: 1, fontFamily: F.body, fontSize: 15, color: C.ink }} placeholder={t('Chercher un coureur ou une équipe')}
              placeholderTextColor={C.muted} value={q} onChangeText={setQ} />
          </View>
          <View style={[s.row, { gap: 8, marginTop: 12, marginBottom: 6 }]}>
            {p.suggestions.length > 0 && <Chip label={t('Suggestions')} active={mode === 'sugg' && q.length < 2} onPress={() => { setMode('sugg'); setQ(''); }} />}
            <Chip label={t('Tous ({n})', { n: pool.length })} active={mode === 'all' && q.length < 2} onPress={() => { setMode('all'); setQ(''); }} />
          </View>
          {err && <Text style={{ color: C.error, fontFamily: F.semi, marginBottom: 6 }}>{err}</Text>}
        </View>

        <FlatList
          data={list}
          keyExtractor={(r) => r.slug}
          numColumns={2}
          columnWrapperStyle={{ gap: 12 }}
          contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 6, paddingBottom: 130, gap: 12 }}
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            <View style={{ alignItems: 'center', paddingVertical: 40, paddingHorizontal: 20, gap: 6 }}>
              <Text style={[s.h3, { textAlign: 'center' }]}>{p.riders.length ? t('Aucun coureur trouvé') : t('Liste des partants pas encore publiée')}</Text>
              {!p.riders.length && <Text style={[s.muted, { textAlign: 'center' }]}>{t('Elle arrive en général quelques jours avant la course. Reviens bientôt !')}</Text>}
            </View>
          }
          renderItem={({ item: r }) => {
            const sel = r.slug === picked;
            const sc = scoreOf[r.slug];
            const bars = sc != null ? Math.max(1, Math.round(sc / 20)) : 0;
            return (
              <Pressable onPress={() => open && setPicked((cur) => (cur === r.slug ? undefined : r.slug))} style={{ flex: 1, maxWidth: '50%' }} accessibilityState={{ selected: sel }}>
                <View style={{ marginRight: 4, marginBottom: 4 }}>
                  <View style={{ position: 'absolute', top: 4, left: 4, right: -4, bottom: -4, backgroundColor: C.ink, borderRadius: 16 }} />
                  <View style={{ backgroundColor: sel ? p.accentSoft : C.card, borderRadius: 16, borderWidth: sel ? 3 : BORDER, borderColor: C.ink, padding: 12, gap: 8 }}>
                    {sel && (
                      <View style={{ position: 'absolute', top: 8, right: 8, width: 24, height: 24, borderRadius: 12, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' }}>
                        <IconCheck />
                      </View>
                    )}
                    <Avatar rider={r} size={56} bg={p.accent} />
                    <View>
                      <Text style={[s.muted, { color: '#444' }]} numberOfLines={1}>{r.first_name}</Text>
                      <Text style={[s.h3, { lineHeight: 19 }]} numberOfLines={2}>{r.last_name}</Text>
                      <View style={[s.row, { gap: 6, marginTop: 4 }]}>
                        {flagUrl(r.nat) && <Image source={{ uri: flagUrl(r.nat)! }} style={{ width: 20, height: 14, borderRadius: 2, borderWidth: 1, borderColor: C.ink }} contentFit="cover" />}
                        <Text style={{ fontFamily: F.num, fontSize: 12, color: C.ink, letterSpacing: 0.5 }}>{teamCode(r.team, r.team_code)}</Text>
                      </View>
                    </View>
                    {/* Forme récente : 5 dernières courses élite (la plus récente à gauche) */}
                    {!!r.recent_form?.length && (
                      <View style={[s.row, { gap: 3 }]} accessibilityLabel={`Derniers résultats : ${r.recent_form.map((f) => f.pos).join(', ')}`}>
                        {r.recent_form.map((f, i) => {
                          const n = typeof f.pos === 'number' ? f.pos : 0;
                          const bg = n === 1 ? '#FFD84D' : n >= 2 && n <= 3 ? '#E3E3E3' : n >= 4 && n <= 10 ? '#DCEBFA' : n > 10 ? C.card : '#FFD6D1';
                          return (
                            <View key={i} style={{ minWidth: 22, height: 20, paddingHorizontal: 2, borderRadius: 6, borderWidth: 1.5, borderColor: C.ink, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }}>
                              <Text style={{ fontFamily: F.num, fontSize: n ? 11 : 8, color: C.ink }}>{n || String(f.pos)}</Text>
                            </View>
                          );
                        })}
                      </View>
                    )}
                    {sc != null && (
                      <View style={[s.row, { gap: 4 }]} accessibilityLabel={`Indice ${bars} sur 5`}>
                        {[0, 1, 2, 3, 4].map((i) => (
                          <View key={i} style={{ flex: 1, height: 6, borderRadius: 3, borderWidth: 1.5, borderColor: C.ink, backgroundColor: i < bars ? p.accent : C.card }} />
                        ))}
                      </View>
                    )}
                  </View>
                </View>
              </Pressable>
            );
          }}
        />

        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 20, paddingTop: 12, paddingBottom: insets.bottom + 14, backgroundColor: C.bg, borderTopWidth: BORDER, borderTopColor: C.ink }}>
          {open ? (
            !picked && p.current ? (
              <Button label={t('Retirer mon prono')} onPress={remove} busy={busy} ghost />
            ) : (
              <View style={{ gap: 4 }}>
                <Button label={pickedR ? t('Valider {n}', { n: pickedR.last_name }) : t('Choisis un coureur')} onPress={save} busy={busy}
                  disabled={!picked || picked === p.current} bg={p.accent} haptic />
                {p.current && picked === p.current && (
                  <Text style={[s.muted, { textAlign: 'center', fontSize: 12 }]}>{t('Touche ton coureur pour le désélectionner et retirer ton prono.')}</Text>
                )}
              </View>
            )
          ) : (
            <Text style={[s.muted, { textAlign: 'center', paddingVertical: 8, fontFamily: F.semi }]}>
              {p.win.state === 'soon' ? t('Consultation libre, les paris ne sont pas encore ouverts.') : t('Paris verrouillés pour ce choix.')}
            </Text>
          )}
        </View>
      </View>
      </View>
    </Modal>
  );
}
