import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { supabase } from '../lib';
import { t } from '../i18n';
import { Button } from './ui';
import { BORDER, C, F, SHADOW } from '../theme';
import { s } from '../styles';

// Bouton « Contact » (en haut à droite) : signaler un bug ou écrire à Jérémy. Le message part par mail via n8n.
export function ContactButton({ name, block }: { name?: string; block?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {block ? <Button label={t('Contact')} ghost onPress={() => setOpen(true)} icon={<Envelope />} /> : (
      <Pressable onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel={t('Contact')}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 38, paddingHorizontal: 12, borderRadius: 999, borderWidth: BORDER, borderColor: C.ink, backgroundColor: C.card }}>
        <Envelope />
        <Text style={{ fontFamily: F.semi, fontSize: 13, color: C.ink }}>{t('Contact')}</Text>
      </Pressable>)}
      {open && <ContactForm name={name} onClose={() => setOpen(false)} />}
    </>
  );
}

function ContactForm({ name: initialName, onClose }: { name?: string; onClose: () => void }) {
  const [name, setName] = useState(initialName ?? '');
  const [email, setEmail] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  useEffect(() => { supabase.auth.getUser().then(({ data }) => { if (data.user?.email) setEmail((e) => e || data.user!.email!); }); }, []);
  const ok = name.trim() && /\S+@\S+\.\S+/.test(email.trim()) && msg.trim();

  const send = async () => {
    setBusy(true); setErr(null);
    const { error } = await supabase.from('contact_messages').insert({ name: name.trim(), email: email.trim(), message: msg.trim() });
    setBusy(false);
    if (error) setErr(t('Envoi impossible, réessaie dans un instant.')); else setDone(true);
  };

  const field = (label: string, value: string, set: (v: string) => void, extra: object = {}) => (
    <View style={{ gap: 6 }}>
      <Text style={s.label}>{label}</Text>
      <TextInput value={value} onChangeText={set} placeholderTextColor={C.muted} style={[s.input, { backgroundColor: '#fff' }]} {...extra} />
    </View>
  );

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <Pressable onPress={onClose} style={{ flex: 1, backgroundColor: 'rgba(17,17,17,0.45)', justifyContent: 'center', padding: 20 }}>
          <Pressable onPress={() => {}} style={{ maxWidth: 480, width: '100%', alignSelf: 'center', maxHeight: '92%' }}>
            <View style={{ marginRight: SHADOW, marginBottom: SHADOW }}>
              <View style={{ position: 'absolute', top: SHADOW, left: SHADOW, right: -SHADOW, bottom: -SHADOW, backgroundColor: C.ink, borderRadius: 20 }} />
              <View style={{ backgroundColor: C.bg, borderRadius: 20, borderWidth: BORDER, borderColor: C.ink, overflow: 'hidden' }}>
                <ScrollView contentContainerStyle={{ padding: 20, gap: 14 }} keyboardShouldPersistTaps="handled">
                  <View style={[s.row, { justifyContent: 'space-between' }]}>
                    <Text style={{ fontFamily: F.title, fontSize: 20, color: C.ink }}>{t('Nous contacter')}</Text>
                    <Pressable onPress={onClose} hitSlop={10} accessibilityRole="button" accessibilityLabel={t('Fermer')}>
                      <Text style={{ fontFamily: F.bold, fontSize: 22, color: C.ink }}>×</Text>
                    </Pressable>
                  </View>
                  {done ? (
                    <>
                      <Text style={{ fontFamily: F.medium, fontSize: 15, color: '#444', lineHeight: 21 }}>{t('Merci ! Ton message est bien parti, je te réponds par mail.')}</Text>
                      <Button label={t('Fermer')} onPress={onClose} bg="#FFD84D" />
                    </>
                  ) : (
                    <>
                      <Text style={{ fontFamily: F.medium, fontSize: 14, color: '#444' }}>{t('Un bug, une idée, une question ? Écris-moi.')}</Text>
                      {field(t('PRÉNOM'), name, setName, { placeholder: t('Ton prénom'), autoComplete: 'given-name' })}
                      {field(t('EMAIL'), email, setEmail, { placeholder: t('ton@email.com'), autoCapitalize: 'none', keyboardType: 'email-address', autoComplete: 'email' })}
                      {field(t('MESSAGE'), msg, setMsg, { placeholder: t('Explique-moi ce qui se passe…'), multiline: true, textAlignVertical: 'top', style: [s.input, { backgroundColor: '#fff', height: 140, paddingTop: 12 }] })}
                      {err && <Text style={{ color: C.error, fontFamily: F.semi }}>{err}</Text>}
                      <Button label={t('Envoyer')} onPress={send} bg="#FFD84D" disabled={!ok} busy={busy} />
                    </>
                  )}
                </ScrollView>
              </View>
            </View>
          </Pressable>
        </Pressable>
      </KeyboardAvoidingView>
    </Modal>
  );
}

function Envelope() {
  return (
    <Svg width={18} height={18} viewBox="0 0 24 24">
      <Rect x={2.5} y={5} width={19} height={14} rx={3} fill="#FFD84D" stroke={C.ink} strokeWidth={2} />
      <Path d="M3.5 6.5 12 13l8.5-6.5" fill="none" stroke={C.ink} strokeWidth={2} strokeLinejoin="round" />
    </Svg>
  );
}
