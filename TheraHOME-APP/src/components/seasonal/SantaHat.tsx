import React from 'react';
import { View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import { noelColors } from '@/theme';

/** A small Santa hat, drawn to sit tilted on the mascot's bubble. */
export function SantaHat({ size = 34, style }: { size?: number; style?: StyleProp<ViewStyle> }) {
  return (
    <View pointerEvents="none" style={style}>
      <Svg width={size} height={size} viewBox="0 0 40 40">
        {/* The red cone, flopping over to the right. */}
        <Path d="M5,30 C7,16 15,6 26,6 C33,6 36,12 35,19 C33,15 30,13 27,14 C30,19 31,25 31,30 Z" fill={noelColors.red} />
        <Path d="M26,6 C31,6 35,10 35,17 C33,13 30,11 27,12 Z" fill={noelColors.hatShade} />
        {/* Fur band and pompom. */}
        <Path d="M3,29 C12,26 24,26 34,29 C35,31 35,34 34,36 C24,33 12,33 3,36 C2,34 2,31 3,29 Z" fill={noelColors.snowCap} />
        <Circle cx={35} cy={21} r={4.2} fill={noelColors.snowCap} />
        <Circle cx={34} cy={20} r={1.6} fill={noelColors.snow} opacity={0.9} />
      </Svg>
    </View>
  );
}
