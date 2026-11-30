import { Image } from 'expo-image';
import { Pressable, Text, View } from 'react-native';
import { setLang, useLang, type Lang } from '../i18n';
import { BORDER, C, F } from '../theme';

// Bascule FR / EN (drapeaux officiels), en haut à droite de la connexion
export function LangToggle() {
  const lang = useLang();
  return (
    <View style={{ flexDirection: 'row', borderRadius: 999, borderWidth: BORDER, borderColor: C.ink, backgroundColor: C.card, padding: 3, gap: 3 }}>
      {(['fr', 'en'] as Lang[]).map((k) => {
        const on = lang === k;
        return (
          <Pressable key={k} onPress={() => setLang(k)} accessibilityRole="radio" accessibilityState={{ selected: on }}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 32, paddingHorizontal: 10, borderRadius: 999, backgroundColor: on ? '#DCEBFA' : 'transparent', borderWidth: on ? 1.5 : 0, borderColor: C.ink }}>
            <Image source={{ uri: `https://flagcdn.com/w80/${k === 'fr' ? 'fr' : 'gb'}.png` }} style={{ width: 20, height: 14, borderRadius: 2 }} contentFit="cover" cachePolicy="memory-disk" />
            <Text style={{ fontFamily: on ? F.bold : F.semi, fontSize: 13, color: C.ink }}>{k.toUpperCase()}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
