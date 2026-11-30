import { useCallback, useEffect, useState } from 'react';
import { t } from '../i18n';
import { LangToggle } from '../components/LangToggle';
import { InstallHint } from '../components/InstallHint';
import { BackHandler, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';
import { supabase } from '../lib';
import { BORDER, C, F } from '../theme';
import { s } from '../styles';
import { Brut, Button } from '../components/ui';
import { CheckeredFlag, MudAll } from '../components/Mud';
import { IconTap } from '../components/Icons';

const CX = '#E6F4D6';
const YELLOW = '#FFD84D';

// Connexion en 2 écrans (email → code reçu), dans le thème cyclo-cross : carte verte, boue, drapeau à damier
export function Login({ onBack }: { onBack?: () => void }) {
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const send = async () => {
    setBusy(true); setErr(null);
    const { error } = await supabase.auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: true } });
    setBusy(false);
    if (error) setErr(error.message); else { setSent(true); setWait(60); }
  };
  // Renvoyer le code (possible toutes les 60 s)
  const [wait, setWait] = useState(0);
  const [resent, setResent] = useState(false);
  useEffect(() => { if (wait <= 0) return; const id = setTimeout(() => setWait((w) => w - 1), 1000); return () => clearTimeout(id); }, [wait]);
  const resend = async () => {
    setBusy(true); setErr(null);
    const { error } = await supabase.auth.signInWithOtp({ email: email.trim(), options: { shouldCreateUser: true } });
    setBusy(false);
    if (error) setErr(error.message); else { setResent(true); setWait(60); }
  };
  const verify = async () => {
    setBusy(true); setErr(null);
    const { error } = await supabase.auth.verifyOtp({ email: email.trim(), token: code.trim(), type: 'email' });
    setBusy(false);
    if (error) setErr(t('Code invalide ou expiré'));
  };

  // Retour : écran du code → écran email → landing (flèche ou bouton retour du téléphone)
  const back = useCallback(() => { if (!sent) { if (!onBack) return false; onBack(); return true; } setSent(false); setCode(''); setErr(null); return true; }, [sent, onBack]);
  useEffect(() => { const h = BackHandler.addEventListener('hardwareBackPress', back); return () => h.remove(); }, [back]);

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={s.screen}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, paddingHorizontal: 24, paddingTop: 24, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        {/* barre du haut : retour (écran du code) + langue */}
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 28, minHeight: 40 }}>
          {sent || onBack ? (
            <Pressable onPress={back} hitSlop={12} accessibilityRole="button" accessibilityLabel={t('Retour')}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 40, paddingHorizontal: 12, borderRadius: 999, borderWidth: BORDER, borderColor: C.ink, backgroundColor: C.card }}>
              <Text style={{ fontFamily: F.bold, fontSize: 18, color: C.ink, marginTop: -2 }}>←</Text>
              <Text style={{ fontFamily: F.semi, fontSize: 13, color: C.ink }}>{t('Retour')}</Text>
            </Pressable>
          ) : <View />}
          <LangToggle />
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Image source={require('../../assets/logo-mark.png')} style={{ width: 64, height: 64 }} resizeMode="contain" />
          <Text style={{ fontFamily: F.title, fontSize: 40, color: C.ink, letterSpacing: -1 }}>Grupetto</Text>
        </View>
        <Text style={[s.txt, { color: C.muted, marginTop: 6, marginBottom: 34 }]}>{t('Les pronos cyclo-cross entre potes.')}</Text>

        <View>
          {/* Drapeau à damier planté sur le cadre */}
          <View pointerEvents="none" style={{ position: 'absolute', top: -30, right: -6, zIndex: 2, transform: [{ rotate: '12deg' }] }}>
            <CheckeredFlag size={50} />
          </View>
          <Brut bg={CX} radius={20} inner={{ paddingHorizontal: 22, paddingTop: 26, paddingBottom: 34 }}>
            <MudAll radius={20} />
            {!sent ? (
              <>
                <Text style={s.label}>{t('CONNEXION')}</Text>
                <Text style={{ fontFamily: F.title, fontSize: 24, lineHeight: 29, color: C.ink, marginTop: 6 }}>{t('Ton email pour prendre le départ')}</Text>
                <Text style={[s.txt, { color: '#444', marginTop: 6, marginBottom: 16 }]}>{t('On t\'envoie un code, pas de mot de passe.')}</Text>
                <TextInput style={[s.input, { backgroundColor: '#fff' }]} placeholder={t('ton@email.com')} placeholderTextColor={C.muted} autoCapitalize="none"
                  autoComplete="email" keyboardType="email-address" value={email} onChangeText={setEmail} onSubmitEditing={send} returnKeyType="send" />
                <Button label={t('Recevoir mon code')} onPress={send} busy={busy} disabled={!email.includes('@')} bg={YELLOW} icon={<IconTap size={22} />} />
              </>
            ) : (
              <>
                <Text style={s.label}>{t('CODE REÇU')}</Text>
                <Text style={{ fontFamily: F.title, fontSize: 24, lineHeight: 29, color: C.ink, marginTop: 6 }}>{t('Le code pour entrer dans la boue')}</Text>
                <Text style={[s.txt, { color: '#444', marginTop: 6 }]}>{t('Envoyé à')} <Text style={{ fontFamily: F.bold }}>{email}</Text></Text>
                {/* le mail du code arrive souvent dans les spams : rappel visible tant qu'on est sur cet écran */}
                <View style={{ flexDirection: 'row', gap: 10, alignItems: 'flex-start', backgroundColor: '#FFF3C4', borderWidth: BORDER, borderColor: C.ink, borderRadius: 12, padding: 12, marginTop: 12, marginBottom: 16 }}>
                  <Text style={{ fontSize: 18, lineHeight: 22 }}>📬</Text>
                  <Text style={{ flex: 1, fontFamily: F.medium, fontSize: 14, lineHeight: 20, color: C.ink }}>
                    <Text style={{ fontFamily: F.bold }}>{t('Pas reçu ?')}</Text> {t('Regarde dans tes spams ou courrier indésirable : le mail vient de Grupetto et met parfois 1 à 2 minutes à arriver.')}
                  </Text>
                </View>
                <TextInput style={[s.input, { backgroundColor: '#fff', letterSpacing: 10, fontSize: 28, textAlign: 'center', fontFamily: F.num, height: 66 }]}
                  placeholder="000000" placeholderTextColor={C.locked} keyboardType="number-pad" maxLength={8} autoComplete="one-time-code"
                  value={code} onChangeText={setCode} />
                <Button label={t('C\'est parti')} onPress={verify} busy={busy} disabled={code.length < 6} haptic bg={YELLOW} icon={<IconTap size={22} />} />
                <Pressable onPress={() => { setSent(false); setCode(''); setErr(null); }} style={{ paddingTop: 14 }}>
                  <Text style={[s.muted, { textAlign: 'center', fontFamily: F.semi, textDecorationLine: 'underline' }]}>{t('Changer d\'email')}</Text>
                </Pressable>
                <Pressable onPress={resend} disabled={wait > 0 || busy} style={{ paddingTop: 10 }}>
                  <Text style={[s.muted, { textAlign: 'center', fontFamily: F.semi, textDecorationLine: wait > 0 ? 'none' : 'underline' }]}>
                    {wait > 0 ? t('Renvoyer le code dans {n} s', { n: wait }) : resent ? t('Code renvoyé !') : t('Renvoyer le code')}
                  </Text>
                </Pressable>
              </>
            )}
            {err && <Text style={{ color: C.error, marginTop: 12, fontFamily: F.semi }}>{err}</Text>}
          </Brut>
        </View>
        {/* proposition d'installer le bouton « app » (navigateur du téléphone uniquement) */}
        <InstallHint style={{ marginTop: 22 }} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
