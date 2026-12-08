import React, { useEffect } from 'react';
import { Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { BlurMask, Canvas, Circle, LinearGradient, Rect, vec } from '@shopify/react-native-skia';
import Animated, {
  FadeIn,
  FadeOut,
  useAnimatedStyle,
  useDerivedValue,
  useFrameCallback,
  useSharedValue,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Icon } from '@/components/icons/Icon';
import { VoiceOrb } from '@/components/chat/VoiceOrb';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { useI18n } from '@/lib/i18n';
import { homeGlassColors, lightColors, splashColors, useTheme } from '@/theme';

const ORB = 150;
const DOT = 14;
const DOT_GAP = 18;

/**
 * Talking to the assistant, full screen.
 *
 * Redrawn 2026-12-08 after Sword's voice screen (owner: the captions —
 * "Em đang nghe đây ạ", the examples, "Đang xử lý…" — were "rất phức tạp và
 * buồn cười"). The screen now says nothing of its own. There are three
 * things on it:
 *
 *  - the orb, which moves with the customer's voice. While the assistant is
 *    working it becomes three dots riding a wave, in the same place;
 *  - the customer's own words, appearing under it as they are heard;
 *  - a light at the bottom edge that swells with the voice.
 *
 * Stopping talking sends; so does the round button, or touching the orb.
 * The X leaves without sending (listening) or without waiting (thinking).
 */
export function VoiceStage({
  phase,
  transcript,
  level,
  onDone,
  onCancel,
}: {
  phase: 'listening' | 'thinking';
  transcript: string;
  level: SharedValue<number>;
  onDone: () => void;
  onCancel: () => void;
}) {
  const theme = useTheme();
  const { t } = useI18n();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const listening = phase === 'listening';

  // The light at the bottom: a wide blue bloom with a violet heart, both
  // lifted by the voice. Skia reads the shared value directly, so speaking
  // never re-renders the screen.
  const bloom = useDerivedValue(() => width * (0.52 + 0.2 * level.value));
  const heart = useDerivedValue(() => width * (0.26 + 0.16 * level.value));
  const bloomOpacity = useDerivedValue(() => 0.42 + 0.4 * level.value);

  return (
    <Animated.View
      entering={FadeIn.duration(220)}
      exiting={FadeOut.duration(180)}
      accessibilityViewIsModal
      style={[StyleSheet.absoluteFill, { backgroundColor: splashColors.field }]}
    >
      <Canvas style={StyleSheet.absoluteFill} pointerEvents="none">
        <Rect x={0} y={0} width={width} height={height}>
          <LinearGradient start={vec(0, 0)} end={vec(0, height)} colors={[splashColors.field, splashColors.fieldSettled]} />
        </Rect>
        <Circle cx={width / 2} cy={height + width * 0.18} r={bloom} color={splashColors.washNear} opacity={bloomOpacity}>
          <BlurMask blur={70} style="normal" />
        </Circle>
        <Circle cx={width * 0.56} cy={height + width * 0.12} r={heart} color={splashColors.washFar} opacity={0.5}>
          <BlurMask blur={50} style="normal" />
        </Circle>
      </Canvas>

      <Pressable
        accessibilityRole="button"
        accessibilityLabel={t('a11yVoiceCancel')}
        hitSlop={16}
        onPress={onCancel}
        style={({ pressed }) => [styles.close, { top: insets.top + 14 }, pressed ? { opacity: 0.5 } : null]}
      >
        <Icon name="x" size={26} color={lightColors.textSecondary} />
      </Pressable>

      <View style={[styles.body, { paddingTop: insets.top + height * 0.11 }]}>
        {/* One slot for both: the dots take the orb's place, so nothing
            below them moves when the phase changes. */}
        <View style={styles.slot}>
          {listening ? (
            <Animated.View key="orb" entering={FadeIn.duration(200)} exiting={FadeOut.duration(160)}>
              <Pressable accessibilityRole="button" accessibilityLabel={t('a11yVoiceStop')} onPress={onDone}>
                <VoiceOrb size={ORB} mode="listening" level={level} />
              </Pressable>
            </Animated.View>
          ) : (
            <Animated.View key="dots" entering={FadeIn.duration(200)} exiting={FadeOut.duration(160)}>
              <ThinkingDots />
            </Animated.View>
          )}
        </View>

        {transcript ? (
          <Text accessibilityLiveRegion="polite" numberOfLines={7} style={[theme.type.h1, styles.transcript, { color: lightColors.textPrimary }]}>
            {transcript}
          </Text>
        ) : null}
      </View>

      {listening ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={t('a11yVoiceStop')}
          hitSlop={10}
          onPress={onDone}
          style={({ pressed }) => [styles.done, { bottom: insets.bottom + 26, backgroundColor: lightColors.textPrimary }, pressed ? { opacity: 0.7 } : null]}
        >
          <Icon name="check" size={24} color={splashColors.field} />
        </Pressable>
      ) : null}
    </Animated.View>
  );
}

/** "Working on it": three dots a wave passes through, left to right. */
function ThinkingDots() {
  const reduceMotion = useReduceMotion();
  const time = useSharedValue(0);
  const ticker = useFrameCallback((frame) => {
    time.value += Math.min(frame.timeSincePreviousFrame ?? 16, 64) / 1000;
  }, false);
  useEffect(() => {
    ticker.setActive(!reduceMotion);
  }, [ticker, reduceMotion]);

  return (
    <View accessibilityRole="progressbar" style={styles.dots}>
      {[0, 1, 2].map((index) => (
        <Dot key={index} index={index} time={time} />
      ))}
    </View>
  );
}

function Dot({ index, time }: { index: number; time: SharedValue<number> }) {
  const style = useAnimatedStyle(() => {
    // One sine, read a third of a beat later by each dot: that lag is what
    // makes three bouncing dots read as a single wave.
    const wave = Math.sin(time.value * 5.2 - index * 0.95);
    return {
      transform: [{ translateY: -11 * wave }, { scale: 1 + 0.12 * wave }],
      opacity: 0.72 + 0.28 * (0.5 + 0.5 * wave),
    };
  });
  return <Animated.View style={[styles.dot, { backgroundColor: homeGlassColors.tick }, style]} />;
}

const styles = StyleSheet.create({
  close: { position: 'absolute', right: 22, zIndex: 2 },
  body: { flex: 1, paddingHorizontal: 28 },
  // Tall enough for the orb's canvas, which is wider than the orb itself
  // (room for its glow).
  slot: { height: ORB / 0.6, alignItems: 'center', justifyContent: 'center' },
  transcript: { marginTop: 8, fontSize: 24, lineHeight: 33 },
  dots: { flexDirection: 'row', alignItems: 'center', gap: DOT_GAP, height: 60 },
  dot: { width: DOT, height: DOT, borderRadius: DOT / 2 },
  done: { position: 'absolute', left: 26, width: 60, height: 60, borderRadius: 30, alignItems: 'center', justifyContent: 'center' },
});
