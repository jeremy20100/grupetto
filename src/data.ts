import { useCallback, useEffect, useMemo, useState } from 'react';
import { supabase, type Bet, type Rider, type Stage } from './lib';

export function useRaceData(raceId: string | null, leagueId: string, userId: string) {
  const [stages, setStages] = useState<Stage[]>([]);
  const [riders, setRiders] = useState<Rider[]>([]);
  const [sugg, setSugg] = useState<Record<string, { slug: string; score: number }[]>>({});
  const [bets, setBets] = useState<Bet[]>([]);
  const [results, setResults] = useState<Record<string, string>>({});
  const [members, setMembers] = useState<{ user_id: string; display_name: string }[]>([]);
  const [myPts, setMyPts] = useState<Record<string, number>>({});   // points gagnés par prono (avec bonus rareté)
  const [loading, setLoading] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const load = useCallback(async () => {
    if (!raceId) return;
    setLoading(true);
    const [st, rd, sg, bt, rs, mb, lp] = await Promise.all([
      supabase.from('stages').select('*').eq('race_id', raceId).order('n'),
      supabase.from('entries').select('*, rider:riders(*)').eq('race_id', raceId),
      supabase.from('suggestions').select('target,rank,rider_slug,score').eq('race_id', raceId).order('rank'),
      supabase.from('bets').select('user_id,race_id,target,rider_slug').eq('race_id', raceId),
      supabase.from('results').select('target,rider_slug').eq('race_id', raceId),
      supabase.from('league_members').select('user_id,display_name').eq('league_id', leagueId),
      supabase.rpc('league_bet_points', { p_league: leagueId }),
    ]);
    setStages((st.data as Stage[]) ?? []);
    setRiders(((rd.data ?? []) as any[])
      .map(({ rider, ...e }) => ({ ...rider, ...e, slug: e.rider_slug, team: e.team ?? '' }) as Rider)
      .sort((a, b) => a.last_name.localeCompare(b.last_name)));
    const g: Record<string, { slug: string; score: number }[]> = {};
    (sg.data ?? []).forEach((x: any) => { (g[x.target] ??= []).push({ slug: x.rider_slug, score: Number(x.score) }); });
    setSugg(g);
    setBets((bt.data as Bet[]) ?? []);
    setResults(Object.fromEntries((rs.data ?? []).map((x: any) => [x.target, x.rider_slug])));
    setMembers(mb.data ?? []);
    setMyPts(Object.fromEntries(((lp.data ?? []) as any[]).filter((x) => x.race_id === raceId && x.user_id === userId).map((x) => [x.target, x.points])));
    setLoading(false);
    setLoaded(true);
  }, [raceId, leagueId, userId]);

  useEffect(() => { setLoaded(false); load(); }, [load]);

  const bySlug = useMemo(() => Object.fromEntries(riders.map((r) => [r.slug, r])), [riders]);
  const mine = useMemo(() => Object.fromEntries(bets.filter((b) => b.user_id === userId).map((b) => [b.target, b.rider_slug])), [bets, userId]);
  const others = useCallback((target: string) => bets.filter((b) => b.target === target && b.user_id !== userId)
    .map((b) => ({ name: members.find((m) => m.user_id === b.user_id)?.display_name ?? '?', rider_slug: b.rider_slug })), [bets, members, userId]);

  return { stages, riders, sugg, bets, results, members, loading, loaded, load, bySlug, mine, others, myPts };
}
