import Svg, { Circle, G, Path } from 'react-native-svg';
import { t } from '../i18n';
import { Text, View } from 'react-native';
import { C, F } from '../theme';

export type Wx = { date: string; code: number; tmax: number; tmin: number; rain: number; rain_prob: number | null; wind: number; rain_before: number };

// Codes météo WMO (Open-Meteo) → famille d'icône + libellé
const kind = (c: number) => c === 0 ? 'sun' : c <= 2 ? 'partly' : c === 3 ? 'cloud' : c <= 48 ? 'fog' : c <= 67 || (c >= 80 && c <= 82) ? 'rain' : c <= 77 || c === 85 || c === 86 ? 'snow' : 'storm';
const LABEL: Record<string, string> = { sun: 'Ensoleillé', partly: 'Éclaircies', cloud: 'Couvert', fog: 'Brouillard', rain: 'Pluie', snow: 'Neige', storm: 'Orage' };

const K = C.ink;
function WxIcon({ k, size = 34 }: { k: string; size?: number }) {
  const cloud = <Path d="M8 22 C3 22 3 15 8 15 C8 9 16 8 18 13 C22 11 27 14 25 19 C28 20 27 24 24 24 H9 C8 24 8 22 8 22 Z" fill="#fff" stroke={K} strokeWidth={2} strokeLinejoin="round" />;
  const sun = (cx: number, cy: number, r: number) => (
    <G>
      {[0, 45, 90, 135, 180, 225, 270, 315].map((a) => <Path key={a} d={`M${cx} ${cy - r - 2} V${cy - r - 5}`} stroke={K} strokeWidth={2} strokeLinecap="round" transform={`rotate(${a} ${cx} ${cy})`} />)}
      <Circle cx={cx} cy={cy} r={r} fill="#FFD84D" stroke={K} strokeWidth={2} />
    </G>
  );
  return (
    <Svg width={size} height={size} viewBox="0 0 32 32">
      {k === 'sun' && sun(16, 16, 7)}
      {k === 'partly' && <G>{sun(11, 11, 5)}{cloud}</G>}
      {(k === 'cloud' || k === 'fog') && cloud}
      {k === 'fog' && <G><Path d="M6 27 H24 M9 30 H27" stroke={K} strokeWidth={2} strokeLinecap="round" /></G>}
      {k === 'rain' && <G>{cloud}<Path d="M11 26 L9 30 M17 26 L15 30 M23 26 L21 30" stroke="#2F7BD9" strokeWidth={2.4} strokeLinecap="round" /></G>}
      {k === 'snow' && <G>{cloud}<Circle cx={11} cy={28} r={1.6} fill="#9CC7F0" stroke={K} strokeWidth={1} /><Circle cx={17} cy={29} r={1.6} fill="#9CC7F0" stroke={K} strokeWidth={1} /><Circle cx={23} cy={28} r={1.6} fill="#9CC7F0" stroke={K} strokeWidth={1} /></G>}
      {k === 'storm' && <G>{cloud}<Path d="M17 23 L13 29 H17 L15 32 L21 26 H17 L19 23 Z" fill="#FFD84D" stroke={K} strokeWidth={1.4} strokeLinejoin="round" /></G>}
    </Svg>
  );
}

// Une ligne météo : icône + ciel, températures, pluie, vent ; alerte « terrain gras » si pluie avant ou pendant
export function WeatherLine({ wx }: { wx: Wx }) {
  const k = kind(wx.code);
  const muddy = wx.rain_before >= 5 || wx.rain >= 3 || k === 'rain';
  const bits = [`${wx.tmin}° / ${wx.tmax}°`, wx.rain_prob != null ? t('pluie {n} %', { n: wx.rain_prob }) : null, t('vent {n} km/h', { n: wx.wind })].filter(Boolean).join(' · ');
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
      <WxIcon k={k} />
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: F.bold, fontSize: 14, color: K }}>{t('{w} le jour J', { w: t(LABEL[k]) })}</Text>
        <Text style={{ fontFamily: F.medium, fontSize: 13, color: '#444' }}>{bits}</Text>
        {muddy && <Text style={{ fontFamily: F.semi, fontSize: 12, color: '#7A5230', marginTop: 1 }}>{t('Terrain gras attendu')}{wx.rain_before >= 1 ? ` ${t('({n} mm les 2 jours avant)', { n: wx.rain_before })}` : ''}</Text>}
      </View>
    </View>
  );
}
