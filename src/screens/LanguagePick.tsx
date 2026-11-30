import { Image, Pressable, Text, View } from 'react-native';
import { setLang, type Lang } from '../i18n';
import { Brut } from '../components/ui';
import { CheckeredFlag, MudAll } from '../components/Mud';
import { BORDER, C, F } from '../theme';
import { s } from '../styles';

// Premier lancement : choix de la langue (modifiable ensuite dans Profil)
export function LanguagePick() {
  const choice = (l: Lang, flag: string, label: string, hint: string) => (
    <Pressable key={l} onPress={() => setLang(l)} accessibilityRole="button"
      style={{ height: 64, borderRadius: 14, borderWidth: BORDER, borderColor: C.ink, backgroundColor: '#FFD84D', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, gap: 12 }}>
      <Text style={{ fontSize: 26 }}>{flag}</Text>
      <View>
        <Text style={{ fontFamily: F.title, fontSize: 18, color: C.ink }}>{label}</Text>
        <Text style={{ fontFamily: F.medium, fontSize: 13, color: '#444' }}>{hint}</Text>
      </View>
    </Pressable>
  );
  return (
    <View style={[s.screen, { justifyContent: 'center', padding: 24 }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 34 }}>
        <Image source={require('../../assets/logo-mark.png')} style={{ width: 64, height: 64 }} resizeMode="contain" />
        <Text style={{ fontFamily: F.title, fontSize: 40, color: C.ink, letterSpacing: -1 }}>Grupetto</Text>
      </View>
      <View>
        <View pointerEvents="none" style={{ position: 'absolute', top: -30, right: -6, zIndex: 2, transform: [{ rotate: '12deg' }] }}>
          <CheckeredFlag size={50} />
        </View>
        <Brut bg="#E6F4D6" radius={20} inner={{ paddingHorizontal: 22, paddingTop: 26, paddingBottom: 34, gap: 12 }}>
          <MudAll radius={20} />
          <Text style={{ fontFamily: F.title, fontSize: 22, color: C.ink }}>Langue · Language</Text>
          {choice('fr', '🇫🇷', 'Français', 'Les pronos cyclo-cross entre potes')}
          {choice('en', '🇬🇧', 'English', 'Cyclo-cross predictions with friends')}
        </Brut>
      </View>
    </View>
  );
}
