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
  { last: 'Del Grosso', name: 'Tibor Del Grosso', tag: 'Le favori', who: 'choisi par 4 joueurs sur 5', mult: '× 1,2', pts: [24, 12, 5], bg: C.card },
  { last: 'Sweeck', name: 'Laurens Sweeck', tag: "L'outsider", who: 'tu es le seul sur 5', mult: '× 1,8', pts: [36, 18, 7], bg: '#FFF3C4' },
];
// Points de base selon la place de ton coureur
const PLACES = [
  { k: '1er', label: 'Vainqueur', coef: '×1', pts: 20, bg: '#FFD84D' },
  { k: '2-3', label: 'Podium (2e ou 3e)', coef: '×0,5', pts: 10, bg: '#E3E3E3' },
  { k: '4-10', label: 'Top 10 (4e à 10e)', coef: '×0,2', pts: 4, bg: '#DCEBFA' },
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
      {step(2, t('Des points selon sa place'), t('Il n\'a pas gagné ? Tu marques quand même s\'il finit sur le podium ou dans le top 10.'))}
      <View style={{ gap: 6, marginLeft: 42 }}>
        {PLACES.map((p) => (
          <View key={p.k} style={[s.row, { gap: 10, backgroundColor: C.card, borderWidth: 1.5, borderColor: C.ink, borderRadius: 10, paddingVertical: 7, paddingHorizontal: 10 }]}>
            <View style={{ minWidth: 40, height: 24, borderRadius: 12, borderWidth: 1.5, borderColor: C.ink, backgroundColor: p.bg, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 6 }}>
              <Text style={{ fontFamily: F.num, fontSize: 12, color: C.ink }}>{t(p.k)}</Text>
            </View>
            <Text style={{ flex: 1, fontFamily: F.semi, fontSize: 14, color: C.ink }}>{t(p.label)}</Text>
            <Text style={{ fontFamily: F.num, fontSize: 12, color: C.muted }}>{p.coef}</Text>
            <Text style={{ fontFamily: F.title, fontSize: 15, color: C.ink, minWidth: 50, textAlign: 'right' }}>{t('{n} pts', { n: p.pts })}</Text>
          </View>
        ))}
        <Text style={{ fontFamily: F.medium, fontSize: 13, color: C.muted }}>{t('Au-delà de la 10e place : 0 pt.')}</Text>
      </View>
      {step(3, t('Bonus rareté : presque ×2'), t('Moins ta ligue a choisi le même coureur que toi, plus tu gagnes. Seul sur ton coureur : 36 pts dans une ligue de 5, 38 dans une ligue de 10.'))}

      <View style={{ alignSelf: 'flex-start', backgroundColor: C.ink, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 }}>
        <Text style={{ fontFamily: F.num, fontSize: 13, color: '#fff' }}>{t('20 pts × place × (2 − part de la ligue qui l\'a choisi)')}</Text>
      </View>

      <View style={{ borderTopWidth: 1.5, borderTopColor: '#E3DBCC', paddingTop: 14, gap: 10 }}>
        <Text style={s.label}>{t('EXEMPLE · LIGUE DE 5')}</Text>
        {EX.map((e) => (
          <View key={e.last} style={{ gap: 6 }}>
          <View style={[s.row, { gap: 12, backgroundColor: e.bg, borderWidth: BORDER, borderColor: C.ink, borderRadius: 14, padding: 10 }]}>
            <View style={{ width: 46, height: 46, borderRadius: 23, borderWidth: BORDER, borderColor: C.ink, backgroundColor: C.brandSoft, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
              {photos[e.last]
                ? <Image source={{ uri: photos[e.last] }} style={{ width: '100%', height: '100%' }} contentFit="cover" contentPosition="top" />
                : <Text style={{ fontFamily: F.title, fontSize: 14, color: C.ink }}>{e.name.split(' ').map((w) => w[0]).slice(0, 2).join('')}</Text>}
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontFamily: F.bold, fontSize: 15, color: C.ink }}>{e.name}</Text>
              <Text style={{ fontFamily: F.medium, fontSize: 13, color: '#555' }}>{t(e.tag)} · {t(e.who)}</Text>
            </View>
            <Text style={{ fontFamily: F.num, fontSize: 11, color: C.muted }}>{e.mult}</Text>
          </View>
          <View style={[s.row, { gap: 6 }]}>
            {(['1er', '3e', '7e'] as const).map((k, i) => (
              <View key={k} style={{ flex: 1, alignItems: 'center', backgroundColor: e.bg, borderWidth: 1.5, borderColor: C.ink, borderRadius: 10, paddingVertical: 6 }}>
                <Text style={{ fontFamily: F.semi, fontSize: 11, color: C.muted }}>{t('S\'il finit {p}', { p: t(k) })}</Text>
                <Text style={{ fontFamily: F.title, fontSize: 18, color: C.ink }}>{e.pts[i]}</Text>
              </View>
            ))}
          </View>
          </View>
        ))}
        <Text style={{ fontFamily: F.semi, fontSize: 14, color: C.ink }}>{t('Oser l\'outsider rapporte plus, quelle que soit sa place.')}</Text>
      </View>
    </Brut>
  );
}
