import type React from 'react';
import { useState, type ReactNode } from 'react';
import { ActivityIndicator, Pressable, Text, View, type StyleProp, type ViewStyle, Platform } from 'react-native';
import * as Haptics from 'expo-haptics';
import { BORDER, C, F, SHADOW } from '../theme';

// Carte à ombre décalée pleine (dessinée à la main : identique sur iOS et Android)
export function Brut({
  children, bg = C.card, radius = 16, shadow = SHADOW, style, inner,
}: { children: ReactNode; bg?: string; radius?: number; shadow?: number; style?: StyleProp<ViewStyle>; inner?: StyleProp<ViewStyle> }) {
  return (
    <View style={[{ marginRight: shadow, marginBottom: shadow }, style]}>
      <View style={{ position: 'absolute', top: shadow, left: shadow, right: -shadow, bottom: -shadow, backgroundColor: C.ink, borderRadius: radius }} />
      <View style={[{ backgroundColor: bg, borderRadius: radius, borderWidth: BORDER, borderColor: C.ink, padding: 14 }, inner]}>{children}</View>
    </View>
  );
}

// Carte cliquable : l'ombre disparaît et la carte s'enfonce au toucher
export function PressCard({
  children, onPress, bg = C.card, radius = 16, shadow = SHADOW, style, inner, disabled,
}: { children: ReactNode; onPress?: () => void; bg?: string; radius?: number; shadow?: number; style?: StyleProp<ViewStyle>; inner?: StyleProp<ViewStyle>; disabled?: boolean }) {
  const [down, setDown] = useState(false);
  return (
    <Pressable onPress={onPress} disabled={disabled} onPressIn={() => setDown(true)} onPressOut={() => setDown(false)}
      style={[{ marginRight: shadow, marginBottom: shadow }, style]}>
      {!down && <View style={{ position: 'absolute', top: shadow, left: shadow, right: -shadow, bottom: -shadow, backgroundColor: C.ink, borderRadius: radius }} />}
      <View style={[{ backgroundColor: bg, borderRadius: radius, borderWidth: BORDER, borderColor: C.ink, padding: 14 },
        down && { transform: [{ translateX: shadow - 1 }, { translateY: shadow - 1 }] }, inner]}>{children}</View>
    </Pressable>
  );
}

export function Button({
  label, onPress, bg = C.brand, disabled, busy, haptic, ghost, icon, dim = true,
}: { label: string; onPress: () => void; bg?: string; disabled?: boolean; busy?: boolean; haptic?: boolean; ghost?: boolean; icon?: React.ReactNode; dim?: boolean }) {
  return (
    <PressCard onPress={() => { if (haptic && Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success); onPress(); }}
      disabled={disabled || busy} bg={ghost ? C.card : bg} radius={14} style={{ opacity: disabled && dim ? 0.45 : 1 }}
      inner={{ height: 54, padding: 0, alignItems: 'center', justifyContent: 'center' }}>
      {busy ? <ActivityIndicator color={C.ink} /> : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {icon}
          <Text style={{ fontFamily: F.bold, fontSize: 16, color: C.ink }}>{label}</Text>
        </View>
      )}
    </PressCard>
  );
}

export function Pill({ label, bg = C.card, color = C.ink }: { label: string; bg?: string; color?: string }) {
  return (
    <View style={{ borderRadius: 999, borderWidth: BORDER, borderColor: C.ink, paddingHorizontal: 10, paddingVertical: 3, backgroundColor: bg, alignSelf: 'flex-start' }}>
      <Text style={{ fontSize: 12, fontFamily: F.bold, color }}>{label}</Text>
    </View>
  );
}

export function Chip({ label, active, onPress }: { label: string; active?: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} style={{ borderRadius: 999, borderWidth: BORDER, borderColor: C.ink, paddingHorizontal: 14, height: 36, justifyContent: 'center', backgroundColor: active ? C.ink : C.card }}>
      <Text style={{ fontFamily: active ? F.bold : F.semi, fontSize: 13, color: active ? '#fff' : C.ink }}>{label}</Text>
    </Pressable>
  );
}

export function RoundButton({ onPress, label, children }: { onPress: () => void; label: string; children: ReactNode }) {
  return (
    <PressCard onPress={onPress} radius={999} shadow={3} inner={{ width: 44, height: 44, padding: 0, alignItems: 'center', justifyContent: 'center' }}>
      <View accessibilityLabel={label}>{children}</View>
    </PressCard>
  );
}
