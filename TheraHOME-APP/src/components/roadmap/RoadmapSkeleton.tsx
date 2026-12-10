import React from 'react';
import { StyleSheet, View } from 'react-native';
import { SkeletonBlock, SkeletonCircle, SkeletonPulse } from '@/components/ui/Skeleton';
import { homeGlassColors } from '@/theme';
import { GRID_ROWS, MARKER_HEIGHT, ROW_HEIGHT } from './RoadmapCalendar';

const WEEK = [0, 1, 2, 3, 4, 5, 6];
const DAY_CIRCLE = 26;

/**
 * Lộ trình while its three dependent queries answer (about six seconds on a
 * real Galaxy A12). It is the two cards the screen actually opens on — the
 * month and today's session — in their own frames and at their own height,
 * so the real cards land in place. The day list it used to imitate moved
 * below the fold on 2026-10-28; the skeleton never followed it, and stood in
 * for a screen nobody sees first.
 */
export function RoadmapSkeleton() {
  return (
    <View>
      <View style={[styles.card, styles.calendar, { backgroundColor: homeGlassColors.surface, borderColor: homeGlassColors.hairline }]}>
        <SkeletonPulse>
          <View style={styles.monthRow}>
            <SkeletonCircle size={14} tone="glass" />
            <SkeletonBlock width={148} height={18} tone="glass" />
            <SkeletonCircle size={14} tone="glass" />
          </View>
          <View style={styles.weekRow}>
            {WEEK.map((column) => (
              <View key={column} style={styles.cell}>
                <SkeletonBlock width={18} height={10} tone="glass" />
              </View>
            ))}
          </View>
        </SkeletonPulse>

        <SkeletonPulse phase={0.08} style={styles.grid}>
          {Array.from({ length: GRID_ROWS }, (_, row) => (
            <View key={row} style={[styles.gridRow, { height: ROW_HEIGHT }]}>
              {WEEK.map((column) => (
                <View key={column} style={styles.cell}>
                  <SkeletonCircle size={DAY_CIRCLE} tone="glass" />
                  <View style={styles.marker} />
                </View>
              ))}
            </View>
          ))}
        </SkeletonPulse>

        <SkeletonPulse phase={0.16}>
          <View style={styles.legend}>
            {[64, 92, 52].map((width) => (
              <View key={width} style={styles.legendItem}>
                <SkeletonCircle size={12} tone="glass" />
                <SkeletonBlock width={width} height={10} tone="glass" />
              </View>
            ))}
          </View>
          <View style={[styles.progressRow, { borderTopColor: homeGlassColors.hairline }]}>
            <SkeletonBlock width={96} height={18} tone="glass" />
            <SkeletonBlock width={64} height={11} tone="glass" />
          </View>
          <SkeletonBlock height={7} tone="glass" style={styles.track} />
        </SkeletonPulse>
      </View>

      {/* The frames hold still; only what is inside them breathes. */}
      <View style={[styles.card, styles.today, { backgroundColor: homeGlassColors.surface, borderColor: homeGlassColors.hairline }]}>
        <SkeletonPulse phase={0.26}>
          <View style={styles.dateRow}>
            <SkeletonCircle size={9} tone="glass" />
            <SkeletonBlock width="52%" height={11} tone="glass" />
          </View>
          <SkeletonBlock width="78%" height={20} tone="glass" style={styles.title} />
          <View style={styles.chips}>
            <SkeletonBlock width={92} height={30} tone="glass" />
            <SkeletonBlock width={68} height={12} tone="glass" />
          </View>
          <SkeletonBlock height={54} radius={16} tone="glass" style={styles.cta} />
        </SkeletonPulse>
      </View>
    </View>
  );
}

// Every number below is the real card's (RoadmapCalendar.tsx, TodayCard.tsx).
const styles = StyleSheet.create({
  card: {
    borderRadius: 22,
    borderWidth: 1,
    padding: 16,
  },
  calendar: {
    marginTop: 12,
  },
  today: {
    marginTop: 14,
  },
  monthRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    height: 36,
    paddingLeft: 9,
  },
  weekRow: {
    flexDirection: 'row',
    marginTop: 10,
    height: 16,
  },
  grid: {
    marginTop: 2,
  },
  gridRow: {
    flexDirection: 'row',
  },
  cell: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  marker: {
    height: MARKER_HEIGHT,
  },
  legend: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginTop: 10,
    height: 16,
  },
  legendItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    paddingTop: 16,
    marginTop: 14,
  },
  track: {
    marginTop: 10,
  },
  dateRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  title: {
    marginTop: 12,
  },
  chips: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    marginTop: 12,
  },
  cta: {
    marginTop: 16,
  },
});
