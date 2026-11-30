import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import { Image } from 'expo-image';
import { supabase } from '../lib';
import { t } from '../i18n';
import { Brut } from './ui';
import { BORDER, C, F } from '../theme';
import { s } from '../styles';

// Barème cyclo-cross expliqué simplement : 3 étapes + un exemple favori vs outsider
const EX = [
  { last: 'Del Grosso', name: 'Tibor Del Grosso', tag: 'Le favori', who: 'choisi par 4 joueurs sur 5', calc: '20 × 1,2', pts: 24, bg: C.card },
  { last: 'Sweeck', name: 'Laurens Sweeck', tag: "L'outsider", who: 'tu es le seul sur 5', calc: '20 × 1,8', pts: 36, bg: '#FFF3C4' },
];

export function ScoringExplainer() {
  const [photos, setPhotos] = useState<Record<string, string>>({});
  useEffect(() => {
    supabase.from('riders').select('last_name,photo_url').or('last_name.ilike.*grosso*,last_name.ilike.*sweeck*').not('photo_url', 'is', null)
      .then(({ data }) => {
        const m: Record<string, string> = {};
        EX.forEach((e) => { const r = (data ?? []).find((x: any) => String(x.last_name).toLowerCase().includes(e.last.toLowerCase().split(' ').pop()!)); if (r) m[e.last] = (r as any).photo_url; });
        setPhotos(m);
      });
  }, []);

  const step = (n: number, title: string, body: string) => (
    <View style={[s.row, { alignItems: 'flex-start', gap: 12 }]}>
      <View style={{ width: 30, height: 30, borderRadius: 15, borderWidth: BORDER, borderColor: C.ink, backgroundColor: '#FFD84D', alignItems: 'center', justifyContent: 'center' }}>
        <Text style={{ fontFamily: F.title, fontSize: 14, color: C.ink }}>{n}</Text>
      </View>
      <View style={{ flex: 1 }}>
        <Text style={{ fontFamily: F.bold, fontSize: 15, color: C.ink }}>{title}</Text>
        <Text style={{ fontFamily: F.medium, fontSize: 14, color: '#444', lineHeight: 20, marginTop: 2 }}>{body}</Text>
      </View>
    </View>
  );

  return (
    <Brut style={{ marginTop: 18 }} inner={{ padding: 18, gap: 16 }}>
      <Text style={s.h3}>{t('Comment marquer des points')}</Text>
      {step(1, t('Un prono par course'), t('Choisis le vainqueur de la course élite hommes avant le départ.'))}
      {step(2, t('Il gagne : 20 pts'), t('Raté : 0 pt. Seul le vainqueur compte.'))}
      {step(3, t('Bonus rareté : presque ×2'), t('Moins ta ligue a choisi le même coureur que toi, plus tu gagnes. Seul sur ton coureur : 36 pts dans une ligue de 5, 38 dans une ligue de 10.'))}

      <View style={{ alignSelf: 'flex-start', backgroundColor: C.ink, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 }}>
        <Text style={{ fontFamily: F.num, fontSize: 13, color: '#fff' }}>{t('20 pts × (2 − part de la ligue qui l\'a choisi)')}</Text>
      </View>

      <View style={{ borderTopWidth: 1.5, borderTopColor: '#E3DBCC', paddingTop: 14, gap: 10 }}>
        <Text style={s.label}>{t('EXEMPLE · LIGUE DE 5, TON COUREUR GAGNE')}</Text>
        {EX.map((e) => (
          <View key={e.last} style={[s.row, { gap: 12, backgroundColor: e.bg, borderWidth: BORDER, borderColor: C.ink, borderRadius: 14, padding: 10 }]}>
            <View style={{ width: 46, height: 46, borderRadius: 23, borderWidth: BORDER, borderColor: C.ink, backgroundColor: C.brandSoft, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
              {photos[e.last]
                ? <Image source={{ uri: photos[e.last] }} style={{ width: '100%', height: '100%' }} contentFit="cover" contentPosition="top" />
                : <Text style={{ fontFamily: F.title, fontSize: 14, color: C.ink }}>{e.name.split(' ').map((w) => w[0]).slice(0, 2).join('')}</Text>}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: F.bold, fontSize: 15, color: C.ink }}>{e.name}</Text>
              <Text style={{ fontFamily: F.medium, fontSize: 13, color: '#555' }}>{t(e.tag)} · {t(e.who)}</Text>
            </View>
            <View style={{ alignItems: 'flex-end' }}>
              <Text style={{ fontFamily: F.title, fontSize: 22, color: C.ink }}>{e.pts}</Text>
              <Text style={{ fontFamily: F.num, fontSize: 11, color: C.muted }}>{e.calc}</Text>
            </View>
          </View>
        ))}
        <Text style={{ fontFamily: F.semi, fontSize: 14, color: C.ink }}>{t('Oser l\'outsider rapporte 12 pts de plus.')}</Text>
      </View>
    </Brut>
  );
}
