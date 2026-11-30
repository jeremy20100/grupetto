import { useState } from 'react';
import { locale, t } from '../i18n';
import { KeyboardAvoidingView, Platform, ScrollView, Text, TextInput, View } from 'react-native';
import { supabase, type League } from '../lib';
import { C, F } from '../theme';
import { s } from '../styles';
import { Brut, Button } from '../components/ui';

export function Leagues({ onDone }: { onDone: (l: League, name: string) => void }) {
  const [name, setName] = useState('');
  const [leagueName, setLeagueName] = useState('');
  const [code, setCode] = useState('');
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
    if (data) onDone(data, name.trim());
  };

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={s.screen}>
      <ScrollView contentContainerStyle={{ padding: 20, paddingTop: 72 }} keyboardShouldPersistTaps="handled">
        <Text style={s.h1}>{t('Ton gruppetto')}</Text>
        <Text style={[s.txt, { color: C.muted, marginTop: 4, marginBottom: 20 }]}>{t('Choisis ton pseudo, puis rejoins la ligue de tes potes ou crée la tienne.')}</Text>
        <TextInput style={s.input} placeholder={t('Ton pseudo')} placeholderTextColor={C.muted} value={name} onChangeText={setName} maxLength={20} />

        <Brut bg={C.brandSoft} style={{ marginTop: 8 }}>
          <Text style={[s.h2, { marginBottom: 10 }]}>{t('Rejoindre')}</Text>
          <TextInput style={[s.input, { fontFamily: F.num, letterSpacing: 4 }]} placeholder="CODE" placeholderTextColor={C.muted} autoCapitalize="characters"
            value={code} onChangeText={setCode} maxLength={6} />
          <Button label={t('Rejoindre la ligue')} onPress={join} busy={busy} disabled={!ok || code.length !== 6} />
        </Brut>

        <Brut style={{ marginTop: 16 }}>
          <Text style={[s.h2, { marginBottom: 10 }]}>{t('Ou créer')}</Text>
          <TextInput style={s.input} placeholder={t('Nom de la ligue')} placeholderTextColor={C.muted} value={leagueName} onChangeText={setLeagueName} maxLength={30} />
          <Button label={t('Créer la ligue')} onPress={create} busy={busy} ghost disabled={!ok || leagueName.trim().length < 2} />
        </Brut>
        {err && <Text style={{ color: C.error, marginTop: 12, fontFamily: F.semi }}>{err}</Text>}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
