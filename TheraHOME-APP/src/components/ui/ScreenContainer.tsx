import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';
import { homeGlassColors, useTheme } from '@/theme';
import { useTabletLayout } from '@/lib/tablet';

export interface ScreenContainerProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
  edges?: Edge[];
  /** 'glass' for the screens that belong to the dark redesign, 'violet' for
   * Cộng đồng and everything it opens. Without one of them a converted
   * screen paints its dark-palette text on the light `bgApp` (2026-10-25). */
  tone?: 'app' | 'glass' | 'violet';
  /** Always wrap `children` in the column view, full width on a phone.
   * For a screen that may turn sideways while something inside it must
   * survive: a landscape iPhone is wider than TABLET_MIN_WIDTH, and
   * switching between "bare children" and "children in a column" remounts
   * the whole screen. That closed the lesson video's fullscreen the moment
   * it rotated (app/day/[dayId].tsx, 2026-12-04). */
  stableColumn?: boolean;
  /** With `stableColumn`: drop the tablet column and fill the window, e.g.
   * a lesson video laid over a landscape iPhone (wider than the breakpoint). */
  fullBleed?: boolean;
}

/** Safe-area + `theme.colors.bgApp` background wrapper used by every screen. */
export function ScreenContainer({ children, style, edges, tone = 'app', stableColumn = false, fullBleed = false }: ScreenContainerProps) {
  const theme = useTheme();
  // Every screen that goes through here gets the tablet column for free —
  // the background still fills the device, the content does not spread
  // across it. A phone renders `children` with no extra view at all, so
  // nothing about an existing layout moves. See src/lib/tablet.ts.
  const { isTablet, contentWidth } = useTabletLayout();
  return (
    <SafeAreaView
      edges={edges ?? ['top', 'bottom']}
      style={[
        styles.base,
        {
          backgroundColor:
            tone === 'violet'
              ? homeGlassColors.purpleSky[2]
              : tone === 'glass'
                ? homeGlassColors.sky[4]
                : theme.colors.bgApp,
        },
        style,
      ]}
    >
      {/* Claim the status bar for this screen's own background. React Native's
       * StatusBar is a stack pushed in componentDidMount order, so a screen
       * left mounted underneath (Home pushes `light`) otherwise keeps owning
       * the bar and a light screen renders white-on-white — the Thông báo
       * screen did exactly that until 2026-11-01. This entry is pushed before
       * `children` mount, so a screen that declares its own <StatusBar>
       * inside still wins. */}
      <StatusBar style={tone === 'app' && !theme.dark ? 'dark' : 'light'} />
      {isTablet || stableColumn ? (
        <View style={isTablet && !fullBleed ? [styles.column, { width: contentWidth }] : styles.columnFull}>{children}</View>
      ) : (
        children
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  base: {
    flex: 1,
  },
  column: {
    flex: 1,
    alignSelf: 'center',
  },
  // Spelled out rather than left to defaults: switching from `column` to a
  // style that merely omits width/alignSelf kept the 600pt column on iOS.
  columnFull: {
    flex: 1,
    width: '100%',
    alignSelf: 'stretch',
  },
});

interface ScreenScrollAreaProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

/** Plain flex-1 View, used inside ScreenContainer when a ScrollView owns scrolling. */
export function ScreenBody({ children, style }: ScreenScrollAreaProps) {
  return <View style={[{ flex: 1 }, style]}>{children}</View>;
}
