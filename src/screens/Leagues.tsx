import { useState } from 'react';
import { clearPendingLeague, getPendingLeague } from '../invite';
import { locale, t } from '../i18n';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { supabase, type League } from '../lib';
import { C, F } from '../theme';
import { s } from '../styles';
import { Brut, Button } from '../components/ui';

export function Leagues({ onDone, initialName, onCancel }: { onDone: (l: League, name: string) => void; initialName?: string; onCancel?: () => void }) {
  const [name, setName] = useState(initialName ?? '');
  const [leagueName, setLeagueName] = useState('');
  // venu par un lien d'invitation : code déjà rempli
  const [invited] = useState(() => getPendingLeague());
  const [code, setCode] = useState(invited ?? '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const ok = name.trim().length >= 2;

  const create = async () => {
    setBusy(true); setErr(null);
    const { data, error } = await supabase.from('leagues').insert({ name: leagueName.trim() }).select().single();
    if (error || !data) { setBusy(false); return setErr(error?.message ?? t('Erreur')); }
    const { error: e2 } = await supabase.from('league_members').insert({ league_id: data.id, display_name: name.trim() });
    setBusy(false);
    if (e2) return setErr(e2.message);
    onDone(data, name.trim());
  };
  const join = async () => {
    setBusy(true); setErr(null);
    const { data: id, error } = await supabase.rpc('join_league', { p_code: code, p_name: name.trim() });
    if (error) { setBusy(false); return setErr(error.message.includes('inconnu') ? t('Code inconnu') : error.message); }
    const { data } = await supabase.from('leagues').select('*').eq('id', id).single();
    setBusy(false);
    if (data) { clearPendingLeague(); onDone(data, name.trim()); }
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={s.screen}>
      <ScrollView contentContainerStyle={{ width: '100%', maxWidth: 520, alignSelf: 'center', padding: 20, paddingTop: onCancel ? 24 : 72 }} keyboardShouldPersistTaps="handled">
        {onCancel && (
          <Pressable onPress={onCancel} accessibilityRole="button" style={{ alignSelf: 'flex-start', marginBottom: 16, flexDirection: 'row', alignItems: 'center', gap: 6, height: 40, paddingHorizontal: 12, borderRadius: 999, borderWidth: 2, borderColor: C.ink, backgroundColor: C.card }}>
            <Text style={{ fontFamily: F.bold, fontSize: 18, color: C.ink, marginTop: -2 }}>←</Text>
            <Text style={{ fontFamily: F.semi, fontSize: 13, color: C.ink }}>{t('Retour')}</Text>
          </Pressable>
        )}
        <Text style={s.h1}>{onCancel ? t('Une ligue de plus') : t('Ton gruppetto')}</Text>
        <Text style={[s.txt, { color: C.muted, marginTop: 4, marginBottom: 20 }]}>{t('Choisis ton pseudo, puis rejoins la ligue de tes potes ou crée la tienne.')}</Text>
        <Text style={[s.label, { marginBottom: 6 }]}>{t('PSEUDO (OBLIGATOIRE)')}</Text>
        <TextInput style={[s.input, !ok && { borderColor: '#C8372D' }]} placeholder={t('Ton pseudo')} placeholderTextColor={C.muted} value={name} onChangeText={setName} maxLength={20} />
        {!ok && <Text style={{ fontFamily: F.semi, fontSize: 13, color: '#C8372D', marginTop: -4, marginBottom: 10 }}>{t('Choisis ton pseudo (2 caractères minimum) pour rejoindre ou créer une ligue.')}</Text>}

        <Brut bg={C.brandSoft} style={{ marginTop: 8 }}>
          <Text style={[s.h2, { marginBottom: 10 }]}>{t('Rejoindre')}</Text>
          {invited && <Text style={[s.txt, { marginTop: -4, marginBottom: 10, fontFamily: F.semi }]}>{t('Tu as été invité : le code de la ligue est déjà rempli, choisis juste ton pseudo.')}</Text>}
          <TextInput style={[s.input, { fontFamily: F.num, letterSpacing: 4 }]} placeholder="CODE" placeholderTextColor={C.muted} autoCapitalize="characters"
            value={code} onChangeText={setCode} maxLength={6} />
          <Button label={t('Rejoindre la ligue')} onPress={join} busy={busy} disabled={!ok || code.length !== 6} bg="#FFD84D" />
        </Brut>

        <Brut style={{ marginTop: 16 }}>
          <Text style={[s.h2, { marginBottom: 10 }]}>{t('Ou créer')}</Text>
          <TextInput style={s.input} placeholder={t('Nom de la ligue')} placeholderTextColor={C.muted} value={leagueName} onChangeText={setLeagueName} maxLength={30} />
          <Button label={t('Créer la ligue')} onPress={create} busy={busy} disabled={!ok || leagueName.trim().length < 2} bg="#FFD84D" />
        </Brut>
        {err && <Text style={{ color: C.error, marginTop: 12, fontFamily: F.semi }}>{err}</Text>}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
