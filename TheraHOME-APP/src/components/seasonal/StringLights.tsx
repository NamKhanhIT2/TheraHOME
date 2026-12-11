import React, { useState } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedProps } from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';
import { noelColors } from '@/theme';
import { useTwinkle } from './useTwinkle';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);

const HEIGHT = 22;
const BULB_COLORS = [noelColors.gold, noelColors.red, noelColors.gold, noelColors.pine];

/**
 * A thin string of Christmas lights across its box: a wire sagging in
 * scallops, a small bulb at the bottom of each. Width follows the box.
 * Decoration only, takes no taps.
 */
export function StringLights({ style, spacing = 46 }: { style?: StyleProp<ViewStyle>; spacing?: number }) {
  const [width, setWidth] = useState(0);
  const { a, b } = useTwinkle();
  const propsA = useAnimatedProps(() => ({ opacity: a.value }));
  const propsB = useAnimatedProps(() => ({ opacity: b.value }));

  const spans = Math.max(2, Math.round(width / spacing));
  const step = width / spans;
  let wire = `M0,3`;
  const bulbs: { x: number; y: number }[] = [];
  for (let i = 0; i < spans; i += 1) {
    const x0 = i * step;
    wire += ` Q${x0 + step / 2},${HEIGHT - 4} ${x0 + step},3`;
    // The bottom of a quadratic scallop is halfway down its control height.
    bulbs.push({ x: x0 + step / 2, y: (3 + HEIGHT - 4) / 2 + 3 });
  }

  return (
    <View pointerEvents="none" style={[{ height: HEIGHT }, style]} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {width > 0 ? (
        <Svg width={width} height={HEIGHT}>
          <Path d={wire} fill="none" stroke={noelColors.wire} strokeWidth={0.8} />
          {bulbs.map((bulb, index) => {
            const color = BULB_COLORS[index % BULB_COLORS.length];
            return (
              <React.Fragment key={index}>
                {/* Halo as two faint rings, not a filter (filters draw nothing on iOS). */}
                <AnimatedCircle cx={bulb.x} cy={bulb.y} r={5.5} fill={color} animatedProps={index % 2 ? propsB : propsA} fillOpacity={0.12} />
                <AnimatedCircle cx={bulb.x} cy={bulb.y} r={3.6} fill={color} animatedProps={index % 2 ? propsB : propsA} fillOpacity={0.22} />
                <AnimatedCircle cx={bulb.x} cy={bulb.y} r={2.1} fill={color} animatedProps={index % 2 ? propsB : propsA} />
              </React.Fragment>
            );
          })}
        </Svg>
      ) : null}
    </View>
  );
}
