import Svg, { Circle, ClipPath, Defs, G, Path, Rect } from 'react-native-svg';
import { View } from 'react-native';

// Éclaboussures de boue posées sur le bord d'un cadre (cartes cyclo-cross)
const MUD = '#6B4A2B';
const MUD_DARK = '#4E331C';

export function Mud({ bare }: { bare?: boolean } = {}) {
  return (
    <View pointerEvents="none" style={bare ? { position: 'absolute', left: 0, right: 0, top: 0, bottom: 0 } : { position: 'absolute', left: -2, right: -2, top: -2, bottom: -2, borderRadius: 16, overflow: 'hidden' }}>{/* découpée aux coins arrondis du cadre */}
      {/* paquet de boue en bas à gauche, qui coule un peu vers l'intérieur */}
      <Svg width={96} height={38} viewBox="0 0 96 38" style={{ position: 'absolute', left: 0, bottom: 0 }}>
        <Path d="M0 38 V22 C6 20 9 12 16 13 C22 14 21 23 28 22 C34 21 33 10 41 11 C48 12 46 24 54 25 C60 26 62 18 69 20 C76 22 74 31 82 32 C88 33 92 30 96 31 V38 Z" fill={MUD} />
        <Path d="M16 13 C17 7 21 5 22 9 C23 12 20 14 16 13 Z M41 11 C42 4 47 3 47 8 C47 11 44 12 41 11 Z" fill={MUD} />
        <Path d="M4 34 C10 30 20 33 26 30 C34 27 40 33 50 31" stroke={MUD_DARK} strokeWidth={2} fill="none" strokeLinecap="round" />
        <Circle cx={60} cy={9} r={2.6} fill={MUD} /><Circle cx={33} cy={4} r={1.8} fill={MUD} /><Circle cx={74} cy={13} r={1.5} fill={MUD} />
      </Svg>
      {/* coulure en bas à droite */}
      <Svg width={70} height={30} viewBox="0 0 70 30" style={{ position: 'absolute', right: 0, bottom: 0 }}>
        <Path d="M70 30 V12 C64 11 63 19 56 18 C49 17 51 7 43 8 C36 9 38 20 30 21 C24 22 20 26 12 26 C6 26 3 28 0 30 Z" fill={MUD} />
        <Path d="M43 8 C42 2 48 1 48 5 C48 8 46 9 43 8 Z" fill={MUD} />
        <Circle cx={22} cy={14} r={2.2} fill={MUD} /><Circle cx={12} cy={19} r={1.4} fill={MUD} />
      </Svg>
      {/* projections sur le bord gauche */}
      <Svg width={18} height={46} viewBox="0 0 18 46" style={{ position: 'absolute', left: 0, top: '38%' }}>
        <Path d="M0 4 C6 3 9 9 6 14 C4 18 8 22 5 27 C3 30 0 29 0 29 Z" fill={MUD} />
        <Circle cx={11} cy={33} r={2} fill={MUD} /><Circle cx={8} cy={41} r={1.3} fill={MUD} />
      </Svg>
    </View>
  );
}

// Drapeau à damier qui flotte (départ / arrivée), sur un mât
export function CheckeredFlag({ size = 46 }: { size?: number }) {
  const cols = 5, rows = 4, w = 36, h = 26, cw = w / cols, ch = h / rows;
  const cells = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) if ((r + c) % 2 === 0) cells.push(<Rect key={`${r}-${c}`} x={6 + c * cw} y={3 + r * ch} width={cw} height={ch} fill="#111111" />);
  // forme ondulée du tissu
  const cloth = 'M6 3 C14 0 22 6 30 3 C35 1.5 39 2 42 3 L42 29 C39 28 35 27.5 30 29 C22 32 14 26 6 29 Z';
  return (
    <Svg width={size} height={size * 1.15} viewBox="0 0 46 53">
      <Defs><ClipPath id="cloth"><Path d={cloth} /></ClipPath></Defs>
      <Rect x={3} y={1} width={3.2} height={51} rx={1.6} fill="#111111" />
      <G clipPath="url(#cloth)">
        <Rect x={6} y={0} width={36} height={32} fill="#FFFFFF" />
        {cells}
      </G>
      <Path d={cloth} fill="none" stroke="#111111" strokeWidth={2} strokeLinejoin="round" />
      <Circle cx={4.6} cy={1.8} r={2.4} fill="#111111" />
    </Svg>
  );
}

// Boue projetée tout autour du cadre (haut, bas, côtés), découpée aux coins arrondis
export function MudAll({ radius = 16 }: { radius?: number }) {
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: -2, right: -2, top: -2, bottom: -2, borderRadius: radius, overflow: 'hidden' }}>
      <Mud bare />
      {/* haut : éclaboussures qui retombent du bord */}
      <Svg width={120} height={30} viewBox="0 0 120 30" style={{ position: 'absolute', left: '18%', top: 0 }}>
        <Path d="M0 0 H120 V4 C112 6 108 14 101 12 C95 10 97 3 89 4 C82 5 84 16 76 17 C70 18 70 9 63 8 C56 7 55 14 48 13 C42 12 44 5 36 6 C28 7 30 15 22 15 C15 15 12 6 0 6 Z" fill={MUD} />
        <Circle cx={30} cy={24} r={2.2} fill={MUD} /><Circle cx={84} cy={25} r={1.8} fill={MUD} /><Circle cx={58} cy={22} r={1.4} fill={MUD} />
      </Svg>
      {/* coin haut droit */}
      <Svg width={60} height={48} viewBox="0 0 60 48" style={{ position: 'absolute', right: 0, top: 0 }}>
        <Path d="M60 0 V40 C55 41 52 33 47 34 C41 35 44 26 37 24 C30 22 33 14 26 12 C18 10 18 3 10 0 Z" fill={MUD} />
        <Circle cx={20} cy={22} r={2.4} fill={MUD} /><Circle cx={40} cy={44} r={1.6} fill={MUD} />
      </Svg>
      {/* côté droit */}
      <Svg width={18} height={50} viewBox="0 0 18 50" style={{ position: 'absolute', right: 0, top: '52%' }}>
        <Path d="M18 2 C12 3 9 9 12 14 C14 19 10 23 13 29 C15 33 18 32 18 32 Z" fill={MUD} />
        <Circle cx={6} cy={38} r={2} fill={MUD} /><Circle cx={9} cy={46} r={1.3} fill={MUD} />
      </Svg>
    </View>
  );
}
