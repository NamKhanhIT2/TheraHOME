import React from 'react';
import { StyleSheet, View } from 'react-native';
import { SkeletonBlock, SkeletonPulse } from '@/components/ui/Skeleton';
import { homeGlassColors } from '@/theme';

/**
 * Home's loading bones, in Home's own shapes. Rule 23 of
 * docs/home-ui-rules.md says the owner should not see this after the splash —
 * the data is warmed under it — so these are for the slow path only: a cold
 * start on a bad network, or a second program still assembling.
 *
 * The frames that do not depend on data (the two header buttons, the four
 * metric discs) are drawn as the real glass frames with bones inside, so
 * when the content lands only the inside changes.
 */

/** Profile button, wordmark, bell — the real header's row. */
export function HomeHeaderBones({ top }: { top: number }) {
  return (
    <View style={[styles.header, { paddingTop: top }]} pointerEvents="none">
      <View style={[styles.headerButton, frame]} />
      <SkeletonPulse>
        <SkeletonBlock width={150} height={16} tone="glass" />
      </SkeletonPulse>
      <View style={[styles.headerButton, frame]} />
    </View>
  );
}

/** One metric disc: the glass ring, a value bone in it, a label under it.
 * Only the value — a dot over a bar inside a circle reads as a person icon,
 * and four of them in a row read as a contacts list. */
export function HomeMetricBones() {
  return (
    <View style={styles.metric}>
      <View style={[styles.disc, frame]}>
        <SkeletonBlock width={28} height={14} tone="glass" />
      </View>
      <SkeletonBlock width={48} height={10} tone="glass" />
    </View>
  );
}

/**
 * "NGÀY 14/14", the tagline's two lines, and the start button. The numeral is
 * two digit-shaped bones beside its word, not one slab: the slab was the
 * single largest thing on the screen and said nothing about what was coming.
 */
export function HomeHeroBones({ phase = 0 }: { phase?: number }) {
  return (
    <SkeletonPulse phase={phase} style={styles.hero}>
      <View style={styles.dayLine}>
        <SkeletonBlock width={52} height={14} tone="glass" style={styles.dayWord} />
        <View style={styles.digits}>
          <SkeletonBlock width={30} height={58} radius={12} tone="glass" />
          <SkeletonBlock width={30} height={58} radius={12} tone="glass" />
        </View>
        <SkeletonBlock width={36} height={20} tone="glass" style={styles.dayTotal} />
      </View>
      <View style={styles.tagline}>
        <SkeletonBlock width={286} height={13} tone="glass" />
        <SkeletonBlock width={214} height={13} tone="glass" />
      </View>
      <SkeletonBlock width={196} height={52} tone="glass" style={styles.button} />
    </SkeletonPulse>
  );
}

const frame = {
  backgroundColor: homeGlassColors.surfaceRaised,
  borderColor: homeGlassColors.hairline,
  borderWidth: 1,
} as const;

// Sizes are the real components' (home.tsx header, MetricCircle.tsx).
const styles = StyleSheet.create({
  header: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  headerButton: {
    width: 50,
    height: 50,
    borderRadius: 25,
  },
  metric: {
    width: 72,
    alignItems: 'center',
    gap: 8,
  },
  disc: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  hero: {
    alignItems: 'center',
  },
  dayLine: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    gap: 10,
  },
  dayWord: {
    marginBottom: 8,
  },
  digits: {
    flexDirection: 'row',
    gap: 6,
  },
  dayTotal: {
    marginBottom: 4,
  },
  tagline: {
    alignItems: 'center',
    gap: 10,
    marginTop: 22,
  },
  button: {
    marginTop: 24,
  },
});
