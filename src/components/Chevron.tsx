import Svg, { Path } from 'react-native-svg';
import { C } from '../theme';

// Petit chevron › : la carte est cliquable
export function Chevron({ size = 18, color = C.ink }: { size?: number; color?: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      <Path d="M9 5l7 7-7 7" stroke={color} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </Svg>
  );
}
