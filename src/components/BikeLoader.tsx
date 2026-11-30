import { useEffect, useRef } from 'react';
import { Animated, Easing, Text, View } from 'react-native';
import Svg, { Circle, Line, Path } from 'react-native-svg';
import { C, F } from '../theme';

// Vélo qui pédale : roues et pédalier tournent, le cadre se balance légèrement
const W = 140, H = 86, R = 24;
const REAR = { x: 32, y: 58 }, FRONT = { x: 108, y: 58 }, BB = { x: 62, y: 58 };

function Wheel() {
  return (
    <Svg width={R * 2 + 4} height={R * 2 + 4} viewBox={`0 0 ${R * 2 + 4} ${R * 2 + 4}`}>
      <Circle cx={R + 2} cy={R + 2} r={R} stroke={C.ink} strokeWidth={3.5} fill="#fff" />
      {[0, 60, 120].map((a) => {
        const t = (a * Math.PI) / 180;
        return <Line key={a} x1={R + 2 - R * Math.cos(t)} y1={R + 2 - R * Math.sin(t)} x2={R + 2 + R * Math.cos(t)} y2={R + 2 + R * Math.sin(t)} stroke={C.ink} strokeWidth={1.8} />;
      })}
      <Circle cx={R + 2} cy={R + 2} r={3.5} fill={C.ink} />
    </Svg>
  );
}

export function BikeLoader({ color = C.brand, label }: { color?: string; label?: string }) {
  const spin = useRef(new Animated.Value(0)).current;
  const bob = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const a = Animated.loop(Animated.timing(spin, { toValue: 1, duration: 900, easing: Easing.linear, useNativeDriver: true }));
    const b = Animated.loop(Animated.sequence([
      Animated.timing(bob, { toValue: 1, duration: 450, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      Animated.timing(bob, { toValue: 0, duration: 450, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
    ]));
    a.start(); b.start();
    return () => { a.stop(); b.stop(); };
  }, [spin, bob]);
  const rotate = spin.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '360deg'] });
  const translateY = bob.interpolate({ inputRange: [0, 1], outputRange: [0, -2] });
  const wheelStyle = (p: { x: number; y: number }) => ({ position: 'absolute' as const, left: p.x - R - 2, top: p.y - R - 2, transform: [{ rotate }] });

  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingVertical: 60 }} accessibilityLabel="Chargement">
      <View style={{ width: W, height: H }}>
        {/* ombre au sol */}
        <View style={{ position: 'absolute', left: 14, right: 14, top: H - 3, height: 3, borderRadius: 2, backgroundColor: C.ink, opacity: 0.15 }} />
        <Animated.View style={wheelStyle(REAR)}><Wheel /></Animated.View>
        <Animated.View style={wheelStyle(FRONT)}><Wheel /></Animated.View>
        <Animated.View style={{ position: 'absolute', left: 0, top: 0, transform: [{ translateY }] }}>
          <Svg width={W} height={H} viewBox={`0 0 ${W} ${H}`}>
            {/* cadre */}
            <Path d={`M${REAR.x} ${REAR.y} L${BB.x} ${BB.y} L88 30 L54 30 Z`} fill={color} fillOpacity={0.35} stroke={C.ink} strokeWidth={3.5} strokeLinejoin="round" />
            <Path d={`M${BB.x} ${BB.y} L50 22 M88 30 L${FRONT.x} ${FRONT.y} M86 22 L96 18`} stroke={C.ink} strokeWidth={3.5} strokeLinecap="round" />
            {/* selle et cintre */}
            <Path d="M42 21 L58 21" stroke={C.ink} strokeWidth={4.5} strokeLinecap="round" />
            <Path d="M84 22 L90 22 Q96 22 96 28" stroke={C.ink} strokeWidth={3.5} strokeLinecap="round" fill="none" />
          </Svg>
        </Animated.View>
        {/* pédalier */}
        <Animated.View style={{ position: 'absolute', left: BB.x - 12, top: BB.y - 12, width: 24, height: 24, transform: [{ rotate }] }}>
          <Svg width={24} height={24} viewBox="0 0 24 24">
            <Circle cx={12} cy={12} r={5} fill={color} stroke={C.ink} strokeWidth={2.5} />
            <Line x1={12} y1={12} x2={12} y2={1} stroke={C.ink} strokeWidth={3} strokeLinecap="round" />
            <Line x1={12} y1={12} x2={12} y2={23} stroke={C.ink} strokeWidth={3} strokeLinecap="round" />
          </Svg>
        </Animated.View>
      </View>
      {label && <Text style={{ fontFamily: F.semi, fontSize: 14, color: C.muted, marginTop: 14 }}>{label}</Text>}
    </View>
  );
}
