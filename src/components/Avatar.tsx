import { Image } from 'expo-image';
import { Text, View } from 'react-native';
import type { Rider } from '../lib';
import { BORDER, C, F } from '../theme';

export function Avatar({ rider, size = 48, bg = C.brand }: { rider: Rider; size?: number; bg?: string }) {
  const style = { width: size, height: size, borderRadius: size / 2, borderWidth: BORDER, borderColor: C.ink };
  if (rider.photo_url) {
    return <Image source={{ uri: rider.photo_url }} style={[style, { backgroundColor: bg }]} contentFit="cover" contentPosition="top" transition={150} />;
  }
  return (
    <View style={[style, { backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }]}>
      <Text style={{ color: C.ink, fontFamily: F.title, fontSize: size * 0.34 }}>
        {rider.first_name[0]}{rider.last_name[0]}
      </Text>
    </View>
  );
}
