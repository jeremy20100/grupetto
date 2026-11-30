import { useState } from 'react';
import { t } from '../i18n';
import { Pressable, Text, View, useWindowDimensions } from 'react-native';
import { Image } from 'expo-image';
import { YouTubePlayer } from './YouTubePlayer';
import Svg, { Path } from 'react-native-svg';
import { Brut } from './ui';
import { BORDER, C, F } from '../theme';
import { s } from '../styles';

const IconVideo = () => (
  <Svg width={20} height={20} viewBox="0 0 24 24">
    <Path d="M3 6a3 3 0 013-3h12a3 3 0 013 3v12a3 3 0 01-3 3H6a3 3 0 01-3-3z" fill="none" stroke={C.ink} strokeWidth={2} />
    <Path d="M10 8.5v7l6-3.5z" fill={C.ink} />
  </Svg>
);

// « Découvrir le parcours » : vignette collée aux bords du cadre → lecteur intégré au tap
export function Replay({ id, year, accent }: { id: string; title?: string | null; year: number; accent: string }) {
  const [play, setPlay] = useState(false);
  const w = useWindowDimensions().width - 40 - 4 - BORDER * 2;   // largeur intérieure du cadre
  const h = Math.round((w * 9) / 16);
  return (
    <Brut style={{ marginTop: 16 }} inner={{ padding: 0, overflow: 'hidden' }}>
      <View style={[s.row, { gap: 8, padding: 14 }]}>
        <View style={[s.row, { gap: 8, flexShrink: 1 }]}>
          <IconVideo />
          <Text style={s.h3}>{t('Découvrir le parcours')}</Text>
        </View>
      </View>
      <View style={{ width: '100%', height: h, backgroundColor: '#000', borderTopWidth: BORDER, borderTopColor: C.ink }}>
        {play ? (
          <YouTubePlayer id={id} />
        ) : (
          <Pressable onPress={() => setPlay(true)} style={{ flex: 1 }} accessibilityRole="button" accessibilityLabel="Lire la vidéo">
            <Image source={{ uri: `https://i.ytimg.com/vi/${id}/hqdefault.jpg` }} style={{ flex: 1 }} contentFit="cover" />
            <View style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>
              <View style={{ width: 64, height: 64, borderRadius: 32, borderWidth: BORDER, borderColor: C.ink, backgroundColor: accent, alignItems: 'center', justifyContent: 'center', shadowColor: C.ink, shadowOffset: { width: 3, height: 3 }, shadowOpacity: 1, shadowRadius: 0, elevation: 3 }}>
                <Svg width={26} height={26} viewBox="0 0 24 24"><Path d="M8 5v14l11-7z" fill={C.ink} /></Svg>
              </View>
            </View>
          </Pressable>
        )}
      </View>
    </Brut>
  );
}
