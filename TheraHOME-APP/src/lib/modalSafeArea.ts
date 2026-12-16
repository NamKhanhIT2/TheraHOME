// Safe-area insets that are right inside a `fullScreenModal` too.
//
// Inside a fullScreenModal the safe-area context reports `top === 0` (and
// often `bottom === 0`), so anything placed with `useSafeAreaInsets()` there
// lands under the clock, the notch or the Dynamic Island. `community/create`
// hit it on 2026-10-26, the call screen on 2026-10-30 and again on
// 2026-12-14. `initialWindowMetrics` is read from the window at launch,
// outside any provider, so it still knows how tall this phone's status bar
// and home indicator are; the larger of the two is the real inset.
import { initialWindowMetrics, useSafeAreaInsets, type EdgeInsets } from 'react-native-safe-area-context';

export function useModalSafeArea(): EdgeInsets {
  const insets = useSafeAreaInsets();
  const launch = initialWindowMetrics?.insets;
  return {
    top: Math.max(insets.top, launch?.top ?? 0),
    bottom: Math.max(insets.bottom, launch?.bottom ?? 0),
    left: Math.max(insets.left, launch?.left ?? 0),
    right: Math.max(insets.right, launch?.right ?? 0),
  };
}
