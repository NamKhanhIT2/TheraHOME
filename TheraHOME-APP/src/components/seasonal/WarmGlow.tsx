import React from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { noelColors } from '@/theme';

// Many thin steps, each very faint, so no single edge shows as a ring.
const RINGS = Array.from({ length: 16 }, (_, i) => 200 - i * 11);

/**
 * A soft warm light, built from stacked faint discs rather than a gradient
 * filter (react-native-svg filters draw nothing on iOS, rule 12). Each disc
 * adds a little gold, so the middle reads as the brightest.
 */
export function WarmGlow({ centerY }: { centerY: number }) {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%">
        {RINGS.map((r) => (
          <Circle key={r} cx="50%" cy={centerY} r={r} fill={noelColors.goldGlow} />
        ))}
      </Svg>
    </View>
  );
}
