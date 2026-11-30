import Svg, { Circle, Line, Path, Rect } from 'react-native-svg';
import { C } from '../theme';

type P = { size?: number; color?: string };
const base = (size: number) => ({ width: size, height: size, viewBox: '0 0 24 24', fill: 'none' as const });
const st = (color: string, w = 2.2) => ({ stroke: color, strokeWidth: w, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const });

export const IconBike = ({ size = 20, color = C.ink }: P) => (
  <Svg {...base(size)}><Circle cx={6} cy={17} r={3.5} {...st(color)} /><Circle cx={18} cy={17} r={3.5} {...st(color)} /><Path d="M6 17l4-8h5l3 8M10 9l2 8" {...st(color)} /></Svg>
);
export const IconCheckBox = ({ size = 20, color = C.ink }: P) => (
  <Svg {...base(size)}><Path d="M9 11l3 3 8-8" {...st(color)} /><Path d="M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9" {...st(color)} /></Svg>
);
export const IconTrophy = ({ size = 20, color = C.ink }: P) => (
  <Svg {...base(size)}><Path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0z" {...st(color)} /><Path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3" {...st(color)} /></Svg>
);
export const IconUser = ({ size = 20, color = C.ink }: P) => (
  <Svg {...base(size)}><Circle cx={12} cy={8} r={4} {...st(color)} /><Path d="M4 21a8 8 0 0 1 16 0" {...st(color)} /></Svg>
);
export const IconBack = ({ size = 18, color = C.ink }: P) => (
  <Svg {...base(size)}><Path d="M19 12H5M11 6l-6 6 6 6" {...st(color, 2.4)} /></Svg>
);
export const IconClose = ({ size = 18, color = C.ink }: P) => (
  <Svg {...base(size)}><Path d="M6 6l12 12M18 6L6 18" {...st(color, 2.6)} /></Svg>
);
export const IconArrow = ({ size = 18, color = C.ink }: P) => (
  <Svg {...base(size)}><Path d="M5 12h14M13 6l6 6-6 6" {...st(color, 2.4)} /></Svg>
);
export const IconSearch = ({ size = 18, color = C.ink }: P) => (
  <Svg {...base(size)}><Circle cx={11} cy={11} r={7} {...st(color, 2.4)} /><Line x1={20} y1={20} x2={16} y2={16} {...st(color, 2.4)} /></Svg>
);
export const IconCheck = ({ size = 14, color = '#fff' }: P) => (
  <Svg {...base(size)}><Path d="M5 12l5 5 9-10" {...st(color, 3)} /></Svg>
);
export const IconShare = ({ size = 18, color = C.ink }: P) => (
  <Svg {...base(size)}><Path d="M12 3v12M7 8l5-5 5 5M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5" {...st(color, 2.2)} /></Svg>
);

// Pictos de profil d'étape
export function IconProfile({ type, size = 26, color = C.ink }: { type: string } & P) {
  const d = type === 'flat' ? 'M1 9h24' : type === 'hilly' ? 'M1 10l5-4 4 3 5-5 5 4 5-2' : type === 'mountain' ? 'M1 11l6-5 4 3 7-8 7 10'
    : type === 'itt' ? 'M3 6h14M7 2l4 4-4 4' : 'M1 8c3-6 5 6 8 0s5 6 8 0 5 6 8 0';
  return <Svg width={size} height={size * 0.46} viewBox="0 0 26 12" fill="none"><Path d={d} {...st(color, 2)} /></Svg>;
}

// Podium cartoon : 3 marches à contour épais, la 1re marche colorée
export function IconPodium({ size = 22, color = C.brand }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d="M2 21V14h6.5v7" fill="#fff" stroke={C.ink} strokeWidth={2} strokeLinejoin="round" />
      <Path d="M8.5 21V9h7v12" fill={color} stroke={C.ink} strokeWidth={2} strokeLinejoin="round" />
      <Path d="M15.5 21v-5H22v5" fill="#fff" stroke={C.ink} strokeWidth={2} strokeLinejoin="round" />
      <Path d="M1.5 21h21" stroke={C.ink} strokeWidth={2} strokeLinecap="round" />
      <Path d="M12 3.2l.9 1.8 2 .3-1.45 1.4.35 2-1.8-.95-1.8.95.35-2L9.1 5.3l2-.3z" fill="#FFD84D" stroke={C.ink} strokeWidth={1.2} strokeLinejoin="round" />
    </Svg>
  );
}

// Cadenas cartoon : ouvert (paris ouverts) ou fermé
export function IconLock({ open, size = 22, color = C.ok }: { open?: boolean; size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Path d={open ? 'M7.5 10.5V7a4.5 4.5 0 0 1 8.7-1.6' : 'M7.5 10.5V7a4.5 4.5 0 0 1 9 0v3.5'} stroke={C.ink} strokeWidth={2.2} strokeLinecap="round" />
      <Path d="M4.5 10.5h15v10.5h-15z" fill={color} stroke={C.ink} strokeWidth={2.2} strokeLinejoin="round" />
      <Circle cx={12} cy={15.2} r={1.6} fill={C.ink} />
      <Line x1={12} y1={15.5} x2={12} y2={18} stroke={C.ink} strokeWidth={2} strokeLinecap="round" />
    </Svg>
  );
}

// Horloge cartoon : paris pas encore ouverts
export function IconClock({ size = 22, color = '#fff', line = C.ink }: { size?: number; color?: string; line?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none">
      <Circle cx={12} cy={12.5} r={9} fill={color} stroke={line} strokeWidth={2.4} />
      <Path d="M12 7.5v5l3.2 2" stroke={line} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

// Crayon cartoon : modifier
export function IconEdit({ size = 18, color = C.ink }: P) {
  return (
    <Svg {...base(size)}>
      <Path d="M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19z" {...st(color, 2.2)} />
      <Path d="M14.5 6.5l3 3" {...st(color, 2.2)} />
    </Svg>
  );
}

// Doigt qui clique (cartoon)
export function IconTap({ size = 24 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 28 28">
      <Path d="M5 5 L3 3 M11 3 V1 M17 5 L19 3" stroke={C.ink} strokeWidth={2} strokeLinecap="round" />
      <Path d="M9 18 V8 C9 6.3 12 6.3 12 8 V14 C12 12.6 15 12.6 15 14 C15 12.8 18 12.8 18 14.2 C18 13 21 13.2 21 14.8 V19 C21 23 18.5 26 15 26 H13.5 C11.5 26 10.3 25 9.2 23.5 L6 19 C5 17.5 7.2 15.8 8.4 17.2 Z"
        fill="#fff" stroke={C.ink} strokeWidth={2} strokeLinejoin="round" />
    </Svg>
  );
}

// Grande coupe jaune (cartoon), pour la carte de son prono
export function BigCup({ size = 64 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64">
      <Path d="M18 10 H46 V24 C46 34 40 40 32 40 C24 40 18 34 18 24 Z" fill="#FFD84D" stroke={C.ink} strokeWidth={3} strokeLinejoin="round" />
      <Path d="M18 14 H9 V19 C9 26 14 29 19 29 M46 14 H55 V19 C55 26 50 29 45 29" fill="none" stroke={C.ink} strokeWidth={3} strokeLinecap="round" />
      <Path d="M28 40 V48 H36 V40 M22 56 C22 51 26 48 32 48 C38 48 42 51 42 56 Z" fill="#FFD84D" stroke={C.ink} strokeWidth={3} strokeLinejoin="round" />
      <Path d="M24 15 V24" stroke="#fff" strokeWidth={3} strokeLinecap="round" />
    </Svg>
  );
}

// Carnet à spirale coché : prono fait
export function IconNotebook({ size = 52 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 64 64">
      <Rect x={12} y={10} width={42} height={50} rx={5} fill="#FFD84D" stroke={C.ink} strokeWidth={3} />
      <Rect x={17} y={14} width={33} height={42} rx={2} fill="#fff" stroke={C.ink} strokeWidth={2} />
      <Path d="M22 26 H44 M22 34 H44 M22 42 H38" stroke="#BFD4F2" strokeWidth={2} strokeLinecap="round" />
      {[20, 28, 36, 44].map((x) => <Rect key={x} x={x} y={5} width={4} height={11} rx={2} fill="#fff" stroke={C.ink} strokeWidth={2} />)}
      <Path d="M24 36 L31 44 L46 24" fill="none" stroke={C.ink} strokeWidth={8} strokeLinecap="round" strokeLinejoin="round" />
      <Path d="M24 36 L31 44 L46 24" fill="none" stroke="#3DDC97" strokeWidth={4.5} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

// Main qui salue
export function IconWave({ size = 22 }: { size?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M8.5 12.5V5.8a1.4 1.4 0 0 1 2.8 0V11 M11.3 11V4.4a1.4 1.4 0 0 1 2.8 0V11 M14.1 11V5.6a1.4 1.4 0 0 1 2.8 0v6.9 M8.5 12.5 7.2 10.6a1.5 1.5 0 0 0-2.5 1.6l2.9 5.1A6.2 6.2 0 0 0 13 20.5h.6a5.3 5.3 0 0 0 5.3-5.3V8.4a1.4 1.4 0 0 0-2-1.3"
        fill="#FFD84D" stroke={C.ink} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" />
      <Path d="M3.5 6.5c.5-1.5 1.5-2.6 3-3.2 M19.5 3.2c1 .6 1.7 1.5 2 2.6" stroke={C.ink} strokeWidth={1.6} strokeLinecap="round" fill="none" />
    </Svg>
  );
}
