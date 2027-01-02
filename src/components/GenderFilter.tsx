import { Pressable, Text, View } from 'react-native';
import { t } from '../i18n';
import { BORDER, C, F } from '../theme';

export type Gender = 'all' | 'M' | 'F';
// Filtre Mixte / Hommes / Femmes (accueil et classement)
export function GenderFilter({ value, onChange }: { value: Gender; onChange: (g: Gender) => void }) {
  const opts: [Gender, string][] = [['all', t('Mixte')], ['M', t('Hommes')], ['F', t('Femmes')]];
  return (
    <View style={{ flexDirection: 'row', gap: 8 }}>
      {opts.map(([k, label]) => {
        const on = value === k;
        return (
          <Pressable key={k} onPress={() => onChange(k)} accessibilityRole="tab" accessibilityState={{ selected: on }}
            style={{ height: 36, paddingHorizontal: 16, borderRadius: 999, borderWidth: BORDER, borderColor: C.ink, backgroundColor: on ? (k === 'F' ? '#F3E1F7' : '#FFD84D') : C.card, justifyContent: 'center' }}>
            <Text style={{ fontFamily: on ? F.bold : F.semi, fontSize: 13, color: C.ink }}>{label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// Étiquette « Femmes » sur une course dames
export function WomenTag() {
  return (
    <View style={{ alignSelf: 'flex-start', backgroundColor: '#F3E1F7', borderWidth: 2, borderColor: C.ink, borderRadius: 999, paddingHorizontal: 8, paddingVertical: 1 }}>
      <Text style={{ fontFamily: F.bold, fontSize: 11, color: C.ink }}>{t('Femmes')}</Text>
    </View>
  );
}
export const raceLabel = (name: string) => name.replace(/ · Femmes$/, '');
