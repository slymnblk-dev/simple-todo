import React, { useEffect, useRef } from 'react';
import { Animated } from 'react-native';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
import { C } from './theme';

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedG = Animated.createAnimatedComponent(G);

const LEAVES = [
  { d: 'M129 222 C100 222 66 206 54 176 C88 168 118 186 129 222Z', ox: 129, oy: 222 },
  { d: 'M131 166 C158 160 192 140 200 108 C166 104 138 128 131 166Z', ox: 131, oy: 166 },
  { d: 'M128 118 C108 112 90 92 88 66 C112 70 126 90 128 118Z', ox: 128, oy: 118 },
];
const FRUITS = [
  { sx: 62, sy: 181, cx: 62, cy: 193 },
  { sx: 196, sy: 110, cx: 196, cy: 124 },
  { sx: 93, sy: 66, cx: 94, cy: 80 },
  { sx: 98, sy: 215, cx: 98, cy: 228 },
  { sx: 166, sy: 151, cx: 166, cy: 164 },
];
export type FruitState = 'on' | 'slot' | 'none';

function Leaf({ d, ox, oy, on }: { d: string; ox: number; oy: number; on: boolean }) {
  const s = useRef(new Animated.Value(on ? 1 : 0.8)).current;
  useEffect(() => { Animated.spring(s, { toValue: on ? 1 : 0.8, useNativeDriver: false, speed: 10, bounciness: 12 }).start(); }, [on]);
  return on
    ? <AnimatedPath d={d} fill={C.green} scale={s} origin={`${ox}, ${oy}`} />
    : <AnimatedPath d={d} fill="none" stroke={C.faint} strokeWidth={2} strokeDasharray="3 5" scale={s} origin={`${ox}, ${oy}`} />;
}

function Fruit({ f, state }: { f: (typeof FRUITS)[number]; state: FruitState }) {
  const s = useRef(new Animated.Value(state === 'none' ? 0 : 1)).current;
  useEffect(() => { Animated.spring(s, { toValue: state === 'none' ? 0 : 1, useNativeDriver: false, speed: 12, bounciness: 14 }).start(); }, [state]);
  if (state === 'none') return null;
  return (
    <AnimatedG scale={s.interpolate({ inputRange: [0, 1], outputRange: [0.3, 1] })} origin={`${f.cx}, ${f.sy}`}>
      {state === 'on' ? (
        <>
          <Path d={`M${f.sx} ${f.sy} v5`} stroke={C.green} strokeWidth={2} strokeLinecap="round" />
          <Circle cx={f.cx} cy={f.cy} r={9} fill={C.amber} />
          <Circle cx={f.cx - 3} cy={f.cy - 3} r={2.6} fill="#FFF3D6" />
        </>
      ) : <Circle cx={f.cx} cy={f.cy} r={9} fill="none" stroke="#8A7548" strokeWidth={2} strokeDasharray="3 3" />}
    </AnimatedG>
  );
}

export function Plant({ leaves, fruits, width = 140 }: { leaves: number; fruits: FruitState[]; width?: number }) {
  return (
    <Svg width={width} height={(width * 268) / 166} viewBox="44 56 166 268" accessibilityLabel={`Plant with ${leaves} of 3 leaves`}>
      <Path d="M130 270 C128 220 136 170 128 110 C124 86 130 74 132 66" fill="none" stroke={C.green} strokeWidth={5} strokeLinecap="round" />
      {LEAVES.map((l, k) => <Leaf key={k} {...l} on={leaves > k} />)}
      {FRUITS.map((f, k) => <Fruit key={k} f={f} state={fruits[k] || 'none'} />)}
      <Path d="M84 268 h92 l-10 52 h-72 Z" fill={C.pot} />
      <Rect x={78} y={260} width={104} height={14} rx={4} fill={C.pot} />
    </Svg>
  );
}
