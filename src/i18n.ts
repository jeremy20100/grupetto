import { useSyncExternalStore } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { EN } from './i18n.en';

// Langue de l'app : français (texte source) ou anglais. Le choix est gardé sur l'appareil.
export type Lang = 'fr' | 'en';
const KEY = 'grupetto.lang';

let lang: Lang | null = null;      // null = pas encore choisie (premier lancement)
const subs = new Set<() => void>();
const emit = () => subs.forEach((f) => f());

export async function loadLang(): Promise<Lang | null> {
  try { const v = await AsyncStorage.getItem(KEY); lang = v === 'en' || v === 'fr' ? v : null; } catch { lang = null; }
  emit();
  return lang;
}
export async function setLang(l: Lang) {
  lang = l; emit();
  try { await AsyncStorage.setItem(KEY, l); } catch {}
}
// Revenir à l'écran de choix de langue
export async function clearLang() {
  lang = null; emit();
  try { await AsyncStorage.removeItem(KEY); } catch {}
}
export const getLang = (): Lang => lang ?? 'fr';
export const hasChosenLang = () => lang !== null;

// Re-rend le composant quand la langue change
export function useLang(): Lang {
  return useSyncExternalStore((f) => { subs.add(f); return () => subs.delete(f); }, () => lang ?? 'fr', () => 'fr');
}

// t('Texte français {n}', { n: 3 }) → texte dans la langue choisie, variables remplacées
export function t(fr: string, vars?: Record<string, string | number>): string {
  let s = getLang() === 'en' ? (EN[fr] ?? fr) : fr;
  if (vars) for (const k in vars) s = s.split(`{${k}}`).join(String(vars[k]));
  return s;
}

// Formats de date et d'heure selon la langue
export const locale = () => (getLang() === 'en' ? 'en-GB' : 'fr-FR');
