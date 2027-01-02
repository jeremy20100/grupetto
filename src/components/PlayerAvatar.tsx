import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Image as XImage } from 'expo-image';
import { supabase } from '../lib';
import { BORDER, C } from '../theme';

// Avatars des joueurs : dessins DiceBear « Notionists ». Sans choix, l'avatar est tiré de l'identifiant du joueur.
export const avatarUrl = (seed: string) => `https://api.dicebear.com/9.x/notionists/png?size=160&backgroundColor=FFF3C4,DCEBFA,E6F4D6,FFE1C2,F3E1F7&seed=${encodeURIComponent(seed)}`;

export function PlayerAvatar({ seed, size = 36, bg = C.card }: { seed: string; size?: number; bg?: string }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, borderWidth: BORDER, borderColor: C.ink, backgroundColor: bg, overflow: 'hidden' }}>
      <XImage source={{ uri: avatarUrl(seed) }} style={{ width: '100%', height: '100%' }} contentFit="cover" cachePolicy="memory-disk" transition={150} />
    </View>
  );
}

// Avatars choisis par les membres d'une ligue (cache partagé, rafraîchi après un changement)
let cache: Record<string, Record<string, string>> = {};
const subs = new Set<() => void>();
export async function refreshAvatars(leagueId: string) {
  const { data } = await supabase.rpc('league_avatars', { p_league: leagueId });
  cache = { ...cache, [leagueId]: Object.fromEntries(((data as { user_id: string; avatar: string | null }[]) ?? []).filter((x) => x.avatar).map((x) => [x.user_id, x.avatar!])) };
  subs.forEach((f) => f());
}
export function useAvatars(leagueId: string) {
  const [, force] = useState(0);
  useEffect(() => {
    const f = () => force((x) => x + 1);
    subs.add(f);
    if (!cache[leagueId]) refreshAvatars(leagueId);
    return () => { subs.delete(f); };
  }, [leagueId]);
  return (userId: string) => cache[leagueId]?.[userId] ?? userId;
}
export async function setMyAvatar(seed: string, leagueId: string) {
  const { error } = await supabase.rpc('set_avatar', { p_seed: seed });
  if (!error) { cache = {}; await refreshAvatars(leagueId); }
  return error;
}
