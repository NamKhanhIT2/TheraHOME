import React, { useState } from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { noelColors } from '@/theme';

const HEIGHT = 10;

/**
 * A thin drift of snow resting along the top edge of something (the floating
 * nav's pill). Flat on top, gently lumpy underneath, with a few short drips.
 * The caller positions it; it takes no taps.
 */
export function SnowCap({ style }: { style?: StyleProp<ViewStyle> }) {
  const [width, setWidth] = useState(0);
  let d = '';
  if (width > 0) {
    const lumps = Math.max(4, Math.round(width / 38));
    const step = width / lumps;
    d = `M0,${HEIGHT * 0.45} Q0,1 ${step * 0.3},1 L${width - step * 0.3},1 Q${width},1 ${width},${HEIGHT * 0.45}`;
    for (let i = lumps; i > 0; i -= 1) {
      const x1 = (i - 1) * step;
      const deep = i % 3 === 0 ? HEIGHT : HEIGHT * 0.62;
      d += ` Q${x1 + step / 2},${deep} ${x1},${HEIGHT * 0.45}`;
    }
    d += ' Z';
  }
  return (
    <View pointerEvents="none" style={[{ height: HEIGHT }, style]} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
      {width > 0 ? (
        <Svg width={width} height={HEIGHT}>
          <Path d={d} fill={noelColors.snowCap} opacity={0.92} />
          <Path d={`M${width * 0.08},2.2 L${width * 0.92},2.2`} stroke={noelColors.snow} strokeWidth={1} strokeLinecap="round" opacity={0.8} />
        </Svg>
      ) : null}
    </View>
  );
}
