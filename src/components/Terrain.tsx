import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
import { t as tr } from '../i18n';
import { Text, View } from 'react-native';
import { BORDER, C, F } from '../theme';

// Pictos « cartoon » des types de terrain d'un cyclo-cross (trait noir épais, aplats de couleur)
export const TERRAIN_LABEL: Record<string, string> = {
  sable: 'Sable', boue: 'Boue', planches: 'Planches', escaliers: 'Escaliers', pentu: 'Côtes',
  technique: 'Technique', rapide: 'Rapide', nuit: 'Nocturne', plage: 'Plage',
};

const K = C.ink;
const W = 2;

export function TerrainIcon({ tag, size = 26 }: { tag: string; size?: number }) {
  const icon = (() => {
    switch (tag) {
      case 'sable': return (
        <G>
          <Path d="M2 21 C6 14 11 13 15 17 C18 12 23 12 26 21 Z" fill="#F2C76B" stroke={K} strokeWidth={W} strokeLinejoin="round" />
          <Circle cx={10} cy={18} r={1} fill={K} /><Circle cx={18} cy={17} r={1} fill={K} /><Circle cx={21} cy={19} r={1} fill={K} /><Circle cx={13} cy={20} r={0.9} fill={K} />
        </G>
      );
      case 'boue': return (
        <G>
          <Path d="M4 19 C3 14 8 12 10 14 C11 9 17 9 18 13 C21 11 26 14 24 18 C27 20 24 24 20 22 C17 25 11 25 9 22 C5 24 2 22 4 19 Z" fill="#7A5230" stroke={K} strokeWidth={W} strokeLinejoin="round" />
          <Circle cx={6} cy={8} r={1.6} fill="#7A5230" stroke={K} strokeWidth={1.2} /><Circle cx={23} cy={7} r={1.2} fill="#7A5230" stroke={K} strokeWidth={1.2} />
        </G>
      );
      case 'planches': return (
        <G>
          <Rect x={5} y={9} width={5} height={14} rx={1} fill="#D9A066" stroke={K} strokeWidth={W} />
          <Rect x={17} y={9} width={5} height={14} rx={1} fill="#D9A066" stroke={K} strokeWidth={W} />
          <Path d="M2 23 H26" stroke={K} strokeWidth={W} strokeLinecap="round" />
        </G>
      );
      case 'escaliers': return (
        <Path d="M3 23 V18 H9 V13 H15 V8 H21 V3 H25 V23 Z" fill="#CFCFCF" stroke={K} strokeWidth={W} strokeLinejoin="round" />
      );
      case 'pentu': return (
        <G>
          <Path d="M2 23 L12 6 L17 14 L20 10 L26 23 Z" fill="#9CCB6B" stroke={K} strokeWidth={W} strokeLinejoin="round" />
          <Path d="M9.5 10 L12 6 L14.6 10.2 L12.8 11.4 L11.4 9.6 Z" fill="#fff" stroke={K} strokeWidth={1.2} strokeLinejoin="round" />
        </G>
      );
      case 'technique': return (
        <Path d="M4 23 C4 15 12 18 12 11 C12 5 21 8 20 13 C19 18 24 17 24 5" fill="none" stroke={K} strokeWidth={W + 1} strokeLinecap="round" />
      );
      case 'rapide': return (
        <G>
          <Path d="M15 2 L6 15 H13 L11 26 L22 11 H15 Z" fill="#FFD84D" stroke={K} strokeWidth={W} strokeLinejoin="round" />
        </G>
      );
      case 'nuit': return (
        <G>
          <Path d="M18 3 C11 4 7 10 8 16 C9 22 15 26 22 24 C16 22 13 17 14 12 C15 8 17 5 18 3 Z" fill="#FFE27A" stroke={K} strokeWidth={W} strokeLinejoin="round" />
          <Circle cx={22} cy={8} r={1.2} fill={K} />
        </G>
      );
      case 'plage': return (
        <G>
          <Path d="M2 15 C6 11 9 11 13 15 C17 19 20 19 26 15 V23 H2 Z" fill="#7CC6F2" stroke={K} strokeWidth={W} strokeLinejoin="round" />
          <Circle cx={21} cy={7} r={3.4} fill="#FFD84D" stroke={K} strokeWidth={W} />
        </G>
      );
      default: return <Circle cx={14} cy={14} r={8} fill="#eee" stroke={K} strokeWidth={W} />;
    }
  })();
  return <Svg width={size} height={size} viewBox="0 0 28 28">{icon}</Svg>;
}

// Pictos posés directement sur la ligne du profil (cyclo-cross), sans fond, en grand
// Points de passage de la courbe « cx » du profil (viewBox 318 × 58) pour retrouver la hauteur de la ligne
const CX_LINE: [number, number][] = [[0, 40.0], [10, 33.7], [20, 33.1], [30, 35.5], [40, 38.3], [50, 38.6], [60, 34.0], [70, 27.4], [80, 24.0], [90, 23.5], [100, 26.1], [110, 31.4], [120, 40.0], [130, 47.7], [140, 50.7], [150, 50.0], [160, 45.8], [170, 39.2], [180, 30.0], [190, 22.6], [200, 20.2], [210, 21.8], [220, 26.6], [230, 33.3], [240, 42.0], [250, 47.3], [260, 47.6], [270, 45.3], [280, 42.1], [290, 38.8], [300, 36.2], [310, 35.2], [318, 36]];
const lineY = (x: number) => {
  for (let i = 1; i < CX_LINE.length; i++) {
    const [x1, y1] = CX_LINE[i], [x0, y0] = CX_LINE[i - 1];
    if (x <= x1) return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
  }
  return 36;
};
export function TerrainOnProfile({ tags, width, height = 58, size = 38 }: { tags: string[]; width: number; height?: number; size?: number }) {
  if (!tags.length || !width) return null;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, top: 0, width, height }}>
      {tags.map((t, i) => {
        const fx = (i + 1) / (tags.length + 1);                 // réparti sur la largeur
        const y = (lineY(fx * 318) / 58) * height;              // hauteur de la ligne à cet endroit
        return (
          <View key={t} style={{ position: 'absolute', left: fx * width - size / 2, top: y - size + 6, transform: [{ rotate: `${i % 2 ? 6 : -6}deg` }] }}>
            <TerrainIcon tag={t} size={size} />
          </View>
        );
      })}
    </View>
  );
}

// Étiquettes picto + nom sous le profil
export function TerrainChips({ tags }: { tags: string[] }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {tags.map((t) => (
        <View key={t} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, borderRadius: 999, borderWidth: BORDER, borderColor: K, backgroundColor: C.card, paddingLeft: 4, paddingRight: 10, paddingVertical: 2 }}>
          <TerrainIcon tag={t} size={20} />
          <Text style={{ fontFamily: F.bold, fontSize: 12, color: K }}>{tr(TERRAIN_LABEL[t] ?? t)}</Text>
        </View>
      ))}
    </View>
  );
}
