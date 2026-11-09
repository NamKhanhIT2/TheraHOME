import { useWindowDimensions } from 'react-native';

/**
 * One column, centred — what "the iPad layout" means in this app.
 *
 * Every screen here was drawn for a ~390pt phone: Home v3's mask and its
 * row-by-row dissolve, the 14pt stack inset, the floating glass bar, the
 * card rhythm. Handed 820pt of iPad, none of that breaks — it just stops
 * meaning anything, because the design's proportions are gone. So the
 * backgrounds (sky gradient, hero photograph, scrims) stay full-bleed and
 * fill the device, and the CONTENT is held to a phone-like column in the
 * middle of it. Inside that column every rule in docs/home-ui-rules.md is
 * measured against exactly the same numbers it was written for.
 *
 * `gutter` is what each side of the column got. Anything positioned
 * absolutely against the screen edges — the fixed header, the nav bar —
 * adds it to its own horizontal inset instead of being re-parented, which
 * would cost it its `position: absolute` behaviour.
 *
 * Phones are untouched: below the breakpoint `contentWidth` IS the window
 * and `gutter` is 0, so every style evaluates to what it was before.
 */

/** Below this the window is a phone (or an iPad in Split View) and nothing applies. */
export const TABLET_MIN_WIDTH = 700;

/** How wide the content column is ever allowed to get. */
export const CONTENT_MAX_WIDTH = 600;

export interface TabletLayout {
  /** The window is wide enough to need a centred column. */
  isTablet: boolean;
  /** Width the content column should take. Equals the window width on a phone. */
  contentWidth: number;
  /** Empty space on EACH side of the column. 0 on a phone. */
  gutter: number;
}

export function useTabletLayout(): TabletLayout {
  const { width } = useWindowDimensions();
  const isTablet = width >= TABLET_MIN_WIDTH;
  const contentWidth = isTablet ? Math.min(width, CONTENT_MAX_WIDTH) : width;
  return { isTablet, contentWidth, gutter: Math.round((width - contentWidth) / 2) };
}

/**
 * Style for a block that scrolls inside the column. On a phone it is `null`,
 * so the existing style array is unchanged.
 */
export function columnStyle(layout: TabletLayout) {
  return layout.isTablet
    ? { width: layout.contentWidth, alignSelf: 'center' as const }
    : null;
}

/**
 * A bottom sheet or dialog inside a `<Modal>`. A Modal renders at the root of
 * the app, OUTSIDE the content column, so it cannot inherit the column the
 * way a screen does — handed an iPad it spans the whole device while the
 * screen behind it is 600pt wide, which reads as two different apps. Capping
 * its own width is the fix. On a phone `CONTENT_MAX_WIDTH` is wider than the
 * screen, so `maxWidth` never binds and nothing changes.
 */
export const modalSheet = {
  width: '100%',
  maxWidth: CONTENT_MAX_WIDTH,
  alignSelf: 'center',
} as const;
