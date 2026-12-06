import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { setLang, useLang, type Lang } from '../i18n';
import { BORDER, C, F } from '../theme';

const Flag = ({ k }: { k: Lang }) => (
  <Image source={{ uri: `https://flagcdn.com/w80/${k === 'fr' ? 'fr' : 'gb'}.png` }} style={{ width: 20, height: 14, borderRadius: 2 }} contentFit="cover" cachePolicy="memory-disk" />
);

// Bascule FR / EN (drapeaux officiels). compact = menu déroulant (mobile)
export function LangToggle({ compact }: { compact?: boolean }) {
  const lang = useLang();
  const [open, setOpen] = useState(false);
  if (compact) {
    return (
      <View style={{ zIndex: 20 }}>
        <Pressable onPress={() => setOpen((o) => !o)} accessibilityRole="button" accessibilityState={{ expanded: open }}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 38, paddingHorizontal: 10, borderRadius: 10, borderWidth: BORDER, borderColor: C.ink, backgroundColor: C.card }}>
          <Flag k={lang} />
          <Text style={{ fontFamily: F.bold, fontSize: 13, color: C.ink }}>{lang.toUpperCase()}</Text>
          <Svg width={12} height={12} viewBox="0 0 24 24" fill="none" style={{ transform: [{ rotate: open ? '180deg' : '0deg' }] }}>
            <Path d="M6 9l6 6 6-6" stroke={C.ink} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" />
          </Svg>
        </Pressable>
        {open && (
          <View style={{ position: 'absolute', top: 44, right: 0, minWidth: 92, borderRadius: 10, borderWidth: BORDER, borderColor: C.ink, backgroundColor: C.card, padding: 4, gap: 2,
            shadowColor: C.ink, shadowOffset: { width: 3, height: 3 }, shadowOpacity: 1, shadowRadius: 0, elevation: 4 }}>
            {(['fr', 'en'] as Lang[]).map((k) => (
              <Pressable key={k} onPress={() => { setLang(k); setOpen(false); }} accessibilityRole="radio" accessibilityState={{ selected: lang === k }}
                style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 10, height: 36, borderRadius: 7, backgroundColor: lang === k ? '#DCEBFA' : 'transparent' }}>
                <Flag k={k} />
                <Text style={{ fontFamily: lang === k ? F.bold : F.semi, fontSize: 13, color: C.ink }}>{k.toUpperCase()}</Text>
              </Pressable>
            ))}
          </View>
        )}
      </View>
    );
  }
  return (
    <View style={{ flexDirection: 'row', borderRadius: 999, borderWidth: BORDER, borderColor: C.ink, backgroundColor: C.card, padding: 3, gap: 3 }}>
      {(['fr', 'en'] as Lang[]).map((k) => {
        const on = lang === k;
        return (
          <Pressable key={k} onPress={() => setLang(k)} accessibilityRole="radio" accessibilityState={{ selected: on }}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, height: 32, paddingHorizontal: 10, borderRadius: 999, backgroundColor: on ? '#DCEBFA' : 'transparent', borderWidth: on ? 1.5 : 0, borderColor: C.ink }}>
            <Flag k={k} />
            <Text style={{ fontFamily: on ? F.bold : F.semi, fontSize: 13, color: C.ink }}>{k.toUpperCase()}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}
