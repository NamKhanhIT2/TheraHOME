import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Image, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { StatusBar } from 'expo-status-bar';
import Animated, {
  useAnimatedStyle,
  useAnimatedReaction,
  useFrameCallback,
  runOnJS,
  useSharedValue,
} from 'react-native-reanimated';
import Svg, { Defs, Ellipse, RadialGradient, Stop } from 'react-native-svg';
import { splashColors } from '@/theme';
import { useAppStore } from '@/store/useAppStore';
import { useReduceMotion } from '@/hooks/useReduceMotion';
import { AiOrb } from './splash/AiOrb';
import { EngineDisc } from './splash/EngineDisc';
import { GratitudeNotes } from './splash/GratitudeNotes';
import { TAGLINE } from './splash/notes';
import { RevealText } from './splash/RevealText';
import {
  BRIEF,
  CINEMATIC,
  easeBack,
  easeInOut,
  easeOut,
  span,
  type SplashTimeline,
} from './splash/timeline';

const LOGO = require('../../../assets/brandmark-transparent.png');

/** Marks that the full piece has been seen once on this install. */
const INTRO_SEEN_KEY = 'therahome-splash-intro-v1';

/**
 * Set this to watch the splash in a development client, where it otherwise
 * only shows for as long as the boot actually takes. Leave it `null` in
 * anything that ships.
 */
export const SPLASH_DEV_PREVIEW: 'brief' | 'cinematic' | null = null;

/**
 * Whether `app/_layout.tsx` holds the app back until the splash has finished
 * playing. Off in development: a Metro-connected launch boots twice (cached
 * bundle, then the fresh one), and sitting through the whole piece on each
 * pass made startup feel like it loaded twice — the same reason
 * `MIN_SPLASH_MS` is zero there.
 */
export const SPLASH_HOLDS_BOOT = !__DEV__ || SPLASH_DEV_PREVIEW !== null;

/** Vertical anchor of the whole piece, as a fraction of the screen. Slightly
 * above centre, so the tagline underneath does not sit low on the glass. */
const CENTER_Y = 0.46;

const LOGO_SIZE = 62;
/** A first guess at the wordmark's width, until its layout reports the real
 * one: it is set in the system font, whose width is the platform's. */
const WORDMARK_WIDTH = 190;

/** One colour a fraction of the way between two `#RRGGBB` tokens. */
function mixHex(a: string, b: string, k: number): string {
  const channel = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16);
  return `#${[0, 1, 2]
    .map((i) => Math.round(channel(a, i) + (channel(b, i) - channel(a, i)) * k).toString(16).padStart(2, '0'))
    .join('')}`;
}

/**
 * "TheraAI Engine" for the short cut, one piece per letter so each can carry
 * its own colour: the orb's blue runs through its indigo to its violet
 * across the line, as if the orb that has just let go had been poured into
 * the words. React Native has no gradient text without a masked view, and a
 * mask would be one picture — the letters could not arrive one by one.
 */
const ENGINE_LETTERS = Array.from('TheraAI\u00A0Engine');
const ENGINE_PIECES = ENGINE_LETTERS.map((text, i) => {
  const k = i / (ENGINE_LETTERS.length - 1);
  const color = k < 0.5
    ? mixHex(splashColors.orb.blue, splashColors.orb.violet, k * 2)
    : mixHex(splashColors.orb.violet, splashColors.orb.pink, (k - 0.5) * 2);
  return { text, style: { color, ...(i > 6 ? { fontFamily: 'Inter_500Medium' } : null) } };
});

// ── The piece ─────────────────────────────────────────────────────────────

function SplashPlayer({
  timeline,
  onFinished,
  previewAtMs,
}: {
  timeline: SplashTimeline;
  onFinished?: () => void;
  previewAtMs?: number;
}) {
  const { width } = useWindowDimensions();
  const language = useAppStore((state) => state.language);
  const elapsed = useSharedValue(previewAtMs ?? 0);

  useFrameCallback((frame) => {
    'worklet';
    if (previewAtMs !== undefined) return;
    // A long boot stall cannot skip the whole piece, while ordinary slower
    // render frames still advance at wall-clock speed instead of stretching
    // the animation well beyond its intended duration.
    elapsed.value += Math.min(frame.timeSincePreviousFrame ?? 0, 100);
  }, true);

  // Mount heavy layers only during their active windows. The mount decisions
  // must use the same UI clock as the animation: JS timers can run ahead of
  // slow shader frames and remove an orb or disc before it is ever visible.
  // One bridge call is made only when the phase bitmask changes.
  const [showOrb, setShowOrb] = useState(previewAtMs === undefined || previewAtMs <= timeline.orbOut[1] + 80);
  const [showDisc, setShowDisc] = useState(previewAtMs !== undefined && timeline.cinematic && previewAtMs >= timeline.discIn[0] - 80 && previewAtMs <= timeline.discOut[1] + 80);
  const [showNotes, setShowNotes] = useState(previewAtMs !== undefined && timeline.cinematic && previewAtMs >= timeline.notesMount[0] && previewAtMs <= timeline.notesMount[1]);
  const [showBrand, setShowBrand] = useState(previewAtMs !== undefined && previewAtMs >= timeline.brandIn[0] - 250);
  const finishedRef = useRef(onFinished);
  finishedRef.current = onFinished;

  const syncLayers = useCallback((mask: number) => {
    setShowOrb(Boolean(mask & 1));
    setShowDisc(Boolean(mask & 2));
    setShowNotes(Boolean(mask & 4));
    setShowBrand(Boolean(mask & 8));
    if (mask & 16) finishedRef.current?.();
  }, []);

  useAnimatedReaction(
    () => {
      if (previewAtMs !== undefined) return -1;
      const t = elapsed.value;
      let mask = t <= timeline.orbOut[1] + 80 ? 1 : 0;
      if (timeline.cinematic && t >= timeline.discIn[0] - 80 && t <= timeline.discOut[1] + 80) mask |= 2;
      if (timeline.cinematic && t >= timeline.notesMount[0] && t <= timeline.notesMount[1]) mask |= 4;
      if (t >= timeline.brandIn[0] - 250) mask |= 8;
      if (t >= timeline.total) mask |= 16;
      return mask;
    },
    (mask, previous) => {
      if (mask !== previous && mask >= 0) runOnJS(syncLayers)(mask);
    },
    [timeline, previewAtMs, syncLayers],
  );

  const settledStyle = useAnimatedStyle(() => ({
    opacity: span(elapsed.value, timeline.fadeOut),
  }), [timeline]);

  const warmDiscStyle = useAnimatedStyle(() => {
    if (!timeline.cinematic) return { opacity: 0 };
    const t = elapsed.value;
    return {
      opacity: span(t, [timeline.discIn[0] - 180, timeline.discIn[1]] as const)
        * (1 - span(t, [timeline.notesOut[1], timeline.brandIn[1]] as const)),
    };
  }, [timeline]);

  const washStyle = useAnimatedStyle(() => {
    const t = elapsed.value;
    const transition = Math.sin(Math.PI * span(t, timeline.wash)) * 0.9;
    const notesGlow = span(t, timeline.notesIn) * (1 - span(t, timeline.notesOut)) * 0.28;
    return {
      opacity: Math.max(transition, notesGlow),
      transform: [{ translateX: 24 * Math.sin(t / 1150) }, { scale: 1.06 }],
    };
  }, [timeline]);

  // "TheraAI Engine" sits flat in the seated disc and drifts toward the
  // camera the whole time it is there — the Sword wordmark's slow push-in —
  // so it is never a still frame waiting for the next beat.
  const engineStyle = useAnimatedStyle(() => {
    const t = elapsed.value;
    const life = span(t, [timeline.engineIn[0], timeline.engineOut[1]] as const);
    return { transform: [{ scale: 0.96 + 0.10 * life }] };
  }, [timeline]);

  const groupStyle = useAnimatedStyle(() => {
    const t = elapsed.value;
    const arrive = easeOut(span(t, timeline.brandIn));
    const handoff = easeInOut(span(t, timeline.cinematic ? timeline.recenter : timeline.brandOut));
    // The lockup comes toward the camera while its words arrive, then holds
    // at exactly its own size. It used to creep the whole time it was on
    // screen, and that left the words soft: iOS draws text once, at its laid
    // out size, and any scale but 1 resamples that picture (owner,
    // 2026-11-12: "chữ đang hơi mờ").
    const settle = span(t, [timeline.brandIn[0], timeline.taglineIn[1]] as const);
    const scale = settle >= 1 ? 1 : 1 - 0.06 * (1 - easeOut(settle));
    return {
      opacity: (0.4 + 0.6 * arrive) * (1 - handoff) * (1 - span(t, timeline.fadeOut)),
      transform: [{ scale }],
    };
  }, [timeline]);
  const wordmarkWidth = useSharedValue(WORDMARK_WIDTH);
  // The short cut's lockup is never scaled, in or out: any scale but 1
  // resamples the drawn text and the words arrive soft, then snap sharp
  // (owner, 2026-11-14: "đoạn đầu khá mờ dần sau mới nét"). It only lifts
  // away, by whole points' worth of travel, as it fades.
  const briefStyle = useAnimatedStyle(() => {
    const t = elapsed.value;
    const leave = easeInOut(span(t, [timeline.brandOut[0], timeline.fadeOut[1]] as const));
    return {
      opacity: 1 - span(t, timeline.fadeOut),
      transform: [{ translateY: -10 * leave }],
    };
  }, [timeline]);

  // The lockup is centred as a *row*, so the mark starts 100 pt left of the
  // screen centre. Hand it to an independently centred image before zooming;
  // scaling the row around its own centre was pulling the mark left again.
  const centeredLogoStyle = useAnimatedStyle(() => {
    const t = elapsed.value;
    const handoff = easeInOut(span(t, timeline.cinematic ? timeline.recenter : timeline.brandOut));
    // Begin the push only after the centred copy has fully taken over. If
    // it grows during the crossfade, the two copies visibly separate.
    const zoom = easeInOut(span(t, [
      timeline.cinematic ? timeline.recenter[1] : timeline.brandOut[1],
      timeline.zoomOut[1],
    ] as const));
    return {
      opacity: handoff * (1 - span(t, timeline.fadeOut)),
      transform: [
        { translateX: -((LOGO_SIZE + wordmarkWidth.value + 8) / 2 - LOGO_SIZE / 2) * (1 - handoff) },
        // 1, the size the lockup's own mark is held at, so the two copies
        // match through the cross-fade.
        { scale: 1 + zoom * 1.35 },
      ],
    };
  }, [timeline]);

  const logoStyle = useAnimatedStyle(() => {
    const t = elapsed.value;
    const pop = easeBack(span(t, [timeline.brandIn[0], timeline.brandIn[0] + 600] as const));
    return { opacity: span(t, [timeline.brandIn[0], timeline.brandIn[0] + 200] as const), transform: [{ scale: pop }] };
  }, [timeline]);

  const taglineStyle = useAnimatedStyle(() => {
    const t = elapsed.value;
    const handoff = easeInOut(span(t, timeline.cinematic ? timeline.recenter : timeline.brandOut));
    return {
      opacity: 1 - handoff,
      transform: [{ translateY: -6 * span(t, timeline.brandOut) }],
    };
  }, [timeline]);

  return (
    <View style={styles.container}>
      <StatusBar style="dark" />
      <Animated.View style={[StyleSheet.absoluteFill, styles.settled, settledStyle]} />
      {timeline.cinematic ? (
        <Animated.View style={[StyleSheet.absoluteFill, styles.warmDisc, warmDiscStyle]} />
      ) : null}

      {timeline.cinematic ? (
        <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, washStyle]}>
          <Svg width="100%" height="100%" viewBox="0 0 390 844" preserveAspectRatio="xMidYMid slice">
            <Defs>
              <RadialGradient id="splashWashNear" cx="50%" cy="50%" r="50%">
                <Stop
                  offset="0"
                  stopColor={splashColors.washNear}
                  stopOpacity={splashColors.washNearOpacity}
                />
                <Stop offset="0.7" stopColor={splashColors.washNear} stopOpacity="0" />
              </RadialGradient>
              <RadialGradient id="splashWashFar" cx="50%" cy="50%" r="50%">
                <Stop
                  offset="0"
                  stopColor={splashColors.washFar}
                  stopOpacity={splashColors.washFarOpacity}
                />
                <Stop offset="0.7" stopColor={splashColors.washFar} stopOpacity="0" />
              </RadialGradient>
            </Defs>
            <Ellipse cx="117" cy="338" rx="234" ry="338" fill="url(#splashWashNear)" />
            <Ellipse cx="312" cy="760" rx="176" ry="253" fill="url(#splashWashFar)" />
          </Svg>
        </Animated.View>
      ) : null}

      {showNotes ? (
        <GratitudeNotes width={width} centerY={CENTER_Y} elapsed={elapsed} timeline={timeline} />
      ) : null}

      {showDisc ? <EngineDisc centerY={CENTER_Y} elapsed={elapsed} timeline={timeline} /> : null}

      {showOrb ? <AiOrb centerY={CENTER_Y} elapsed={elapsed} timeline={timeline} /> : null}

      {timeline.cinematic ? (
        <Animated.View
          pointerEvents="none"
          style={[styles.engine, { top: `${CENTER_Y * 100}%` }, engineStyle]}
        >
          <RevealText
            elapsed={elapsed}
            start={timeline.engineIn[0] + 180}
            stagger={38}
            duration={560}
            exitAt={timeline.engineOut[0]}
            exitStagger={18}
            exitDuration={300}
            textStyle={styles.engineText}
            pieces={[
              { text: 'Thera' },
              { text: 'AI', style: styles.engineAccent },
              { text: '\u00A0Engine', style: styles.engineSuffix },
            ]}
          />
        </Animated.View>
      ) : null}

      {showBrand && !timeline.cinematic ? (
        <Animated.View
          pointerEvents="none"
          style={[styles.brief, { top: `${CENTER_Y * 100}%` }, briefStyle]}
        >
          <RevealText
            elapsed={elapsed}
            start={timeline.brandIn[0] + 60}
            stagger={36}
            duration={420}
            rise={10}
            crisp
            exitAt={timeline.brandOut[0]}
            exitStagger={10}
            exitDuration={260}
            textStyle={styles.engineText}
            accessibilityLabel="TheraAI Engine"
            pieces={ENGINE_PIECES}
          />
          <RevealText
            by="word"
            elapsed={elapsed}
            start={timeline.taglineIn[0]}
            doneBy={timeline.taglineIn[1]}
            duration={420}
            rise={8}
            crisp
            exitAt={timeline.brandOut[0]}
            exitStagger={16}
            exitDuration={240}
            textStyle={styles.taglineText}
            style={styles.briefTagline}
            pieces={[{ text: TAGLINE[language] ?? TAGLINE.vi }]}
          />
        </Animated.View>
      ) : null}

      {showBrand && timeline.cinematic ? (
        <>
          <Animated.View
            style={[styles.group, { top: `${CENTER_Y * 100}%` }, groupStyle]}
            accessible
            accessibilityRole="text"
            accessibilityLabel="TheraHOME"
          >
            <Animated.Image source={LOGO} resizeMode="contain" style={[styles.logo, logoStyle]} />
            <View
              style={styles.wordmarkClip}
              onLayout={(e) => {
                wordmarkWidth.value = e.nativeEvent.layout.width;
              }}
            >
              <RevealText
                elapsed={elapsed}
                // The letters start as the logo lands, not with it.
                start={timeline.brandIn[0] + 180}
                stagger={46}
                duration={560}
                rise={14}
                exitAt={timeline.brandOut[0]}
                exitStagger={20}
                exitDuration={280}
                textStyle={styles.wordmark}
                style={styles.wordmarkRow}
                pieces={[{ text: 'Thera' }, { text: 'HOME', style: styles.wordmarkAccent }]}
              />
            </View>
          </Animated.View>
          <Animated.View
            pointerEvents="none"
            style={[styles.tagline, { top: `${CENTER_Y * 100}%` }, taglineStyle]}
          >
            <RevealText
              by="word"
              elapsed={elapsed}
              start={timeline.taglineIn[0]}
              doneBy={timeline.taglineIn[1]}
              duration={520}
              rise={8}
              exitAt={timeline.brandOut[0]}
              exitStagger={25}
              exitDuration={260}
              textStyle={styles.taglineText}
              pieces={[{ text: TAGLINE[language] ?? TAGLINE.vi }]}
            />
          </Animated.View>
          <Animated.Image
            source={LOGO}
            resizeMode="contain"
            style={[styles.centeredLogo, { top: `${CENTER_Y * 100}%` }, centeredLogoStyle]}
          />
        </>
      ) : null}
    </View>
  );
}

// ── Mount gate ────────────────────────────────────────────────────────────

/**
 * The cold-launch brand splash — the design's "Splash Screen v4".
 *
 * Plays in full once, on the first launch after install, and in a ~3.75s cut
 * every launch after that (owner's decision, 2026-11-10). The short cut ends
 * on "TheraAI Engine" over the tagline, with no logo (owner, 2026-11-14); the
 * full piece still closes on the TheraHOME lockup. No logo at the
 * start, here or in the native splash before it (app.json carries only the
 * background colour): the animated orb is the first visual. Which cut it is
 * comes off disk, so the screen holds that same background during the read.
 */
export function AppSplashScreen({
  onFinished,
  force,
  previewAtMs,
}: {
  onFinished?: () => void;
  /** Used by `app/dev/splash.tsx` to replay either cut on demand. */
  force?: 'brief' | 'cinematic';
  /** Development only: render a still frame at this exact timeline time. */
  previewAtMs?: number;
}) {
  const reduceMotion = useReduceMotion();
  const language = useAppStore((state) => state.language);
  const requested = force ?? SPLASH_DEV_PREVIEW;
  const [timeline, setTimeline] = useState<SplashTimeline | null>(
    requested ? (requested === 'cinematic' ? CINEMATIC : BRIEF) : null,
  );
  const finishedRef = useRef(onFinished);
  finishedRef.current = onFinished;

  useEffect(() => {
    if (requested) return;
    let cancelled = false;
    void AsyncStorage.getItem(INTRO_SEEN_KEY)
      .then((seen) => {
        if (cancelled) return;
        setTimeline(seen === null ? CINEMATIC : BRIEF);
        if (seen === null) void AsyncStorage.setItem(INTRO_SEEN_KEY, '1').catch(() => {});
      })
      .catch(() => {
        // Storage unavailable is not a reason to make somebody watch the long
        // one every single launch.
        if (!cancelled) setTimeline(BRIEF);
      });
    return () => {
      cancelled = true;
    };
  }, [requested]);

  // Reduce Motion: the brand, held still.
  useEffect(() => {
    if (!reduceMotion) return;
    const timer = setTimeout(() => finishedRef.current?.(), 900);
    return () => clearTimeout(timer);
  }, [reduceMotion]);

  if (reduceMotion) {
    return (
      <View style={[styles.container, styles.still]}>
        <StatusBar style="dark" />
        <Image source={LOGO} resizeMode="contain" style={styles.stillLogo} />
        <Text style={styles.stillWordmark}>
          Thera<Text style={styles.wordmarkAccent}>HOME</Text>
        </Text>
        <Text style={styles.stillTagline}>{TAGLINE[language] ?? TAGLINE.vi}</Text>
      </View>
    );
  }

  if (!timeline) {
    // Exactly what the native splash was already showing, so the wait for
    // one `AsyncStorage` read is invisible.
    return (
      <View style={styles.container}>
        <StatusBar style="dark" />
      </View>
    );
  }

  return <SplashPlayer timeline={timeline} onFinished={onFinished} previewAtMs={previewAtMs} />;
}

const styles = StyleSheet.create({
  container: { flex: 1, overflow: 'hidden', backgroundColor: splashColors.field },
  settled: { backgroundColor: splashColors.fieldSettled },
  warmDisc: { backgroundColor: splashColors.discBackground },

  engine: { position: 'absolute', left: 0, right: 0, marginTop: -22, alignItems: 'center' },
  engineText: {
    fontFamily: 'Inter_700Bold',
    fontSize: 31,
    lineHeight: 44,
    letterSpacing: -0.7,
    color: splashColors.ink,
  },
  engineAccent: { color: splashColors.brand },
  engineSuffix: { fontFamily: 'Inter_500Medium', color: splashColors.inkSoft },

  // Wordmark (44) + gap (6) + one tagline line (22) = 72, centred on the anchor.
  brief: { position: 'absolute', left: 24, right: 24, marginTop: -36, alignItems: 'center' },
  briefTagline: { marginTop: 6 },

  group: {
    position: 'absolute',
    left: 0,
    right: 0,
    marginTop: -LOGO_SIZE / 2,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  logo: { width: LOGO_SIZE, height: LOGO_SIZE },
  centeredLogo: {
    position: 'absolute',
    left: '50%',
    width: LOGO_SIZE,
    height: LOGO_SIZE,
    marginLeft: -LOGO_SIZE / 2,
    marginTop: -LOGO_SIZE / 2,
  },
  wordmarkClip: { marginLeft: 8, justifyContent: 'center' },
  wordmarkRow: { justifyContent: 'flex-start' },
  // The sign-in screen's wordmark: the system font at its heaviest, tight.
  // Inter Bold at 33pt read thin beside it.
  wordmark: {
    fontSize: 33,
    lineHeight: 44,
    fontWeight: '800',
    letterSpacing: -1,
    color: splashColors.wordmarkInk,
  },
  wordmarkAccent: { color: splashColors.wordmarkAccent },

  tagline: { position: 'absolute', left: 24, right: 24, marginTop: 50 },
  taglineText: {
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '500',
    letterSpacing: 0.1,
    color: splashColors.tagline,
  },

  still: { alignItems: 'center', justifyContent: 'center' },
  stillLogo: { width: 120, height: 120 },
  stillWordmark: {
    marginTop: 10,
    fontSize: 33,
    fontWeight: '800',
    letterSpacing: -1,
    color: splashColors.wordmarkInk,
  },
  stillTagline: {
    marginTop: 10,
    fontSize: 16,
    lineHeight: 22,
    fontWeight: '500',
    letterSpacing: 0.1,
    color: splashColors.tagline,
  },
});
