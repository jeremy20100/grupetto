import { locale, t } from './i18n';
import { Platform } from 'react-native';
import 'react-native-url-polyfill/auto';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient } from '@supabase/supabase-js';
import Constants from 'expo-constants';

const extra = (Constants.expoConfig?.extra ?? {}) as { supabaseUrl: string; supabaseKey: string };

export const supabase = createClient(extra.supabaseUrl, extra.supabaseKey, {
  auth: { storage: AsyncStorage, autoRefreshToken: true, persistSession: true, detectSessionInUrl: Platform.OS === 'web' },
});

export type Stage = {
  n: number; date: string; start_time: string; start_city: string; finish_city: string;
  km: number; elev_m: number | null; type: 'flat' | 'hilly' | 'mountain' | 'itt' | 'cx'; finale: string; climbs: string[];
};
export type Rider = {
  disciplines?: string[]; provisional?: boolean; absent?: boolean; uci_rank?: number | null; recent_form?: { pos: number | string; date: string; race: string; cls?: string }[] | null;
  slug: string; first_name: string; last_name: string; team: string; team_slug: string; nat: string;
  dob: string | null; team_code?: string | null; photo_url: string | null; photo_page: string | null; photo_author: string | null; photo_license: string | null;
};
export type Bet = { user_id: string; race_id?: string; target: string; rider_slug: string };
export type League = { id: string; name: string; code: string; owner?: string };
export type Race = { gender?: 'M' | 'F';
  id: string; name: string; short: string; discipline: 'road' | 'cx'; kind: 'stage_race' | 'one_day';
  series: string | null; location: string | null; tz: string; accent: string; accent_soft: string; first_start: string;
  category?: 'grand_tour' | 'stage_race' | 'monument' | 'classic' | 'cx' | 'one_day';
  open_days: number; info: string | null; info_url?: string | null; access_from: string | null;
  country?: string | null; weather?: import('./components/Weather').Wx | null; past_winners?: { year: number; name: string; nat?: string | null }[] | null; terrain?: string[] | null; schedule?: { label: string; time: string }[] | null; results_top?: { pos: number; name: string; nat?: string; team?: string; time?: string }[] | null; results_year?: number | null; series_key?: string | null; replay_video_id?: string | null; replay_video_title?: string | null; replay_video_date?: string | null;
  last_edition: { year: number; label?: string; podium: string[]; note?: string; source?: string;
    results?: { pos: number; name: string; nat?: string; team?: string; time?: string }[] } | null;
};

export const CLASSIFS = [
  { key: 'rose', label: 'Maglia rosa', sub: 'Classement général', color: '#F2A7C3' },
  { key: 'cyclamen', label: 'Maglia ciclamino', sub: 'Classement par points', color: '#B5338A' },
  { key: 'azzurra', label: 'Maglia azzurra', sub: 'Meilleur grimpeur', color: '#3B82C4' },
  { key: 'bianca', label: 'Maglia bianca', sub: 'Meilleur jeune', color: '#F4F4F4' },
] as const;

export const STAGE_TYPE: Record<string, string> = {
  flat: 'Plate', hilly: 'Accidentée', mountain: 'Montagne', itt: 'Contre-la-montre', cx: 'Cyclo-cross',
};

// Barème (identique à points_for côté base)
export const SCALE = [
  { cat: 'grand_tour', label: 'Grand Tour', items: ['Vainqueur d\'étape : 10 pts', 'Maillot du classement général : 50 pts', 'Autres maillots (points, montagne, jeune) : 30 pts'] },
  { cat: 'stage_race', label: 'Course à étapes WorldTour', items: ['Vainqueur d\'étape : 5 pts', 'Classement général : 25 pts'] },
  { cat: 'monument', label: 'Monument', items: ['Vainqueur : 30 pts'] },
  { cat: 'classic', label: 'Classique WorldTour', items: ['Vainqueur : 20 pts'] },
  { cat: 'cx', label: 'Cyclo-cross', items: ['Vainqueur : 20 pts'] },
  { cat: 'one_day', label: 'Autre course d\'un jour', items: ['Vainqueur : 10 pts'] },
] as const;
export const POINTS = (target: string, oneDay = false, category?: string) => {
  const c = category ?? (oneDay ? 'cx' : 'grand_tour');
  if (c === 'grand_tour') return target.startsWith('stage:') ? 10 : target === 'rose' ? 50 : 30;
  if (c === 'stage_race') return target.startsWith('stage:') ? 5 : 25;
  if (c === 'monument') return 30;
  if (c === 'classic' || c === 'cx') return 20;
  return 10;
};

// Même règle que la base (bet_window) : étape ouverte de J-1 00:00 (Rome) au départ,
// classements ouverts de J-7 00:00 au départ de la 1re étape. Affichage seulement : la base fait foi.
const tzMidnight = (isoDate: string, tz = 'Europe/Rome') => {
  const [y, m, d] = isoDate.split('-').map(Number);
  const guess = Date.UTC(y, m - 1, d, 0, 0);
  const offsetMin = (() => {
    const parts = new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: '2-digit', hourCycle: 'h23' })
      .formatToParts(new Date(guess));
    const h = Number(parts.find((p) => p.type === 'hour')?.value ?? 0);
    return h * 60; // fuseaux européens : en avance sur UTC
  })();
  return new Date(guess - offsetMin * 60000);
};
const addDays = (isoDate: string, days: number) => {
  const d = new Date(isoDate + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
};

export type WindowState = { state: 'soon' | 'open' | 'locked'; opensAt: Date; closesAt: Date };

export function stageWindow(s: Stage, tz = 'Europe/Rome', openDays = 1, now = new Date()): WindowState {
  const opensAt = tzMidnight(addDays(s.date, -openDays), tz);
  const closesAt = new Date(s.start_time);
  return { opensAt, closesAt, state: now < opensAt ? 'soon' : now < closesAt ? 'open' : 'locked' };
}
export function classifWindow(first: Stage, tz = 'Europe/Rome', now = new Date()): WindowState {
  const opensAt = tzMidnight(addDays(first.date, -7), tz);
  const closesAt = new Date(first.start_time);
  return { opensAt, closesAt, state: now < opensAt ? 'soon' : now < closesAt ? 'open' : 'locked' };
}

export const fmtDate = (d: Date) =>
  d.toLocaleString(locale(), { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
export const fmtDay = (iso: string) =>
  new Date(iso + 'T12:00:00Z').toLocaleDateString(locale(), { weekday: 'short', day: 'numeric', month: 'short' });

// Compte à rebours : en jours, puis en heures sous 24 h, puis en minutes sous 1 h
export const countdown = (to: Date, now = new Date()) => {
  const ms = to.getTime() - now.getTime();
  if (ms <= 0) return null;
  const min = Math.ceil(ms / 60e3), h = Math.floor(ms / 3600e3), d = Math.floor(h / 24);
  if (d >= 1) return t('{n} j', { n: d });
  if (h >= 1) return `${h} h ${String(Math.floor((ms % 3600e3) / 60e3)).padStart(2, '0')}`;
  return `${min} min`;
};

export const raceAccessible = (r: Race, now = new Date()) => !r.access_from || new Date(r.access_from) <= now;

// Estimation : la liste de départ officielle d'un cyclo-cross sort en général quelques jours avant la course
export const STARTLIST_DAYS = 2;
export const provisionalNote = () => t("Liste provisoire : les 40 premiers du classement UCI. Elle sera remplacée par la liste officielle 3 h avant le départ. Si ton coureur n'y est pas, tu reçois un mail pour changer ton prono.");

// Place d'arrivée du coureur pronostiqué (classement publié jusqu'à la 25e place)
// Couleur de la place d'arrivée : or, argent, bronze, puis top 10
export const placeStyle = (p?: number | null) => p === 1 ? { bg: '#FFD84D', icon: '🥇' } : p === 2 ? { bg: '#D9DDE3', icon: '🥈' }
  : p === 3 ? { bg: '#E8B07A', icon: '🥉' } : p && p <= 10 ? { bg: '#DCEBFA', icon: '' } : { bg: '#EFEAE2', icon: '' };
export const placeLabel = (p?: number | null) => p ? t(p === 1 ? '{n}er' : '{n}e', { n: p }) : t('Hors top 25');
