// A day's lesson, played from Mux instead of the YouTube embed.
//
// Used by app/day/[dayId].tsx for a day whose `mux_playback_id_*` is set;
// every other day still goes through react-native-youtube-iframe. Two things
// this does that the embed could not:
//
// 1. It plays on the platform's own player (AVPlayer / ExoPlayer, through
//    expo-video) from an adaptive HLS stream, so quality follows the
//    connection instead of stalling on it, and there is no WebView to boot.
// 2. It knows where the playhead is. That is what lets it resume where the
//    customer stopped and report how much of the lesson was actually seen
//    (src/lib/lessonWatch.ts → public.record_day_video_watch).
//
// REQUEST BUDGET. This project's ceiling is the NUMBER of requests, not
// their size (docs/feature-notes.md, 2026-11-03). Progress is therefore sent
// on the moments that matter — a pause that lasts, the end, the 5 minutes
// that complete the day, leaving the app, leaving the screen — plus every
// three minutes while playing, for the app that dies without any of those.
// A send with nothing new in it is skipped.
//
// It was once a minute and on every pause until 2026-12-19: 3,009 requests
// in under three days for 134 openings, the largest single line in the
// project's log quota. The player also says "paused" each time the stream
// stalls or the customer scrubs, which is what PAUSE_SETTLE_MS waits out.
// Do not lower either without redoing that sum.
//
// WATCHING BIGGER (owner, 2026-12-04: "không xoay ngang được như weblink",
// "kiểm tra lại kỹ các luồng"). Every screen is locked to portrait
// (app/_layout.tsx). Once the lesson has been started this one is not:
//   - Phone turned sideways (playing or paused): the day screen lays the
//     video over the whole screen — `onFillChange(true)`, and
//     app/day/[dayId].tsx hides everything else. Turned upright: back to
//     the normal page. This is plain layout, NOT the iOS fullscreen player:
//     asking AVKit for fullscreen in the middle of a rotation left a black
//     screen that could not be closed on the second try (simulator,
//     2026-12-04; AVKit logs "not in its view's window's view controller
//     hierarchy").
//   - The player's own fullscreen button: AVKit fullscreen, turned
//     landscape by itself; turning the phone upright closes it.
//   - Before the first play the poster stays upright.
//
// The orientation option changes only when nothing is fullscreen:
// react-native-screens re-checks orientation whenever it changes and turns
// the interface to how the phone is HELD, which snapped the button's
// landscape fullscreen straight back to portrait.
//
// After AVKit fullscreen closes the page is forced upright for a moment.
// Merely allowing every orientation can leave the page landscape with the
// phone upright; after the moment iOS turns it to however the phone is
// really held. Its exit is taken from onFullscreenExit OR from the page
// turning upright after being landscape: closing during a rotation can
// lose the event.
//
// Needs the react-native-screens patch in patches/: iOS 16+ only re-reads a
// widened orientation mask when told to, and without it turning the phone
// did nothing at all.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Stack, useFocusEffect } from 'expo-router';
import { VideoView, useVideoPlayer } from 'expo-video';
import { useEventListener } from 'expo';
import { homeGlassColors, useTheme } from '@/theme';
import { Icon } from '@/components/icons/Icon';
import { RemoteImage } from '@/components/ui/RemoteImage';
import { supabase } from '@/lib/supabase';
import { useI18n } from '@/lib/i18n';
import { createWatchTracker, muxPosterUrl, muxStreamUrl, requiredWatchSec, resumePosition } from '@/lib/lessonWatch';

const SEND_EVERY_MS = 3 * 60_000;
/** A pause shorter than this is a stall or a scrub, not a stop. */
const PAUSE_SETTLE_MS = 5_000;

export interface MuxLessonPlayerProps {
  playbackId: string;
  /** Absent for somebody previewing a roadmap they have not activated:
   * the lesson plays, nothing is recorded. */
  userProgramId?: string;
  programDayId: string;
  /** First moment of real playback. Does NOT mark the day done any more:
   * a Mux lesson counts after 5 minutes watched (see `onDone`). */
  onStarted: () => void;
  /** Seconds of this lesson seen so far (all sessions) and how many the day
   * needs — for the "xem đủ 5 phút" progress line. */
  onProgress?: (watchedSec: number, requiredSec: number) => void;
  /** The server marked the day done because enough was watched
   * (record_day_video_watch). `newly` is true the one time it flips. */
  onDone?: (newly: boolean) => void;
  /** The stream could not be played at all; the day screen falls back. */
  onError: () => void;
  /** The phone is sideways with the lesson started: the day screen should
   * give the whole screen to the video. */
  onFillChange?: (fill: boolean) => void;
}

export function MuxLessonPlayer({ playbackId, userProgramId, programDayId, onStarted, onError, onFillChange, onProgress, onDone }: MuxLessonPlayerProps) {
  const theme = useTheme();
  const { t } = useI18n();
  const player = useVideoPlayer({ uri: muxStreamUrl(playbackId), contentType: 'hls' }, (instance) => {
    instance.loop = false;
    instance.timeUpdateEventInterval = 1;
  });

  const [started, setStarted] = useState(false);
  const [buffering, setBuffering] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);
  const fullscreenRef = useRef(false);
  // Whether the page has been landscape since fullscreen opened. Opening it
  // with the button while upright starts from a portrait page; only an
  // upright page AFTER a landscape one means fullscreen is over.
  const sawLandscapeInFullscreen = useRef(false);
  // Just after AVKit fullscreen closes (see the header).
  const [uprighting, setUprighting] = useState(false);
  const window = useWindowDimensions();
  const landscape = window.width > window.height;
  const enteredFullscreen = useCallback(() => {
    fullscreenRef.current = true;
    sawLandscapeInFullscreen.current = false;
    setFullscreen(true);
  }, []);
  const leftFullscreen = useCallback(() => {
    if (!fullscreenRef.current) return;
    fullscreenRef.current = false;
    setFullscreen(false);
    setUprighting(true);
  }, []);
  useEffect(() => {
    if (!fullscreen) return;
    if (landscape) sawLandscapeInFullscreen.current = true;
    else if (sawLandscapeInFullscreen.current) leftFullscreen();
  }, [landscape, fullscreen, leftFullscreen]);
  useEffect(() => {
    if (!uprighting) return;
    const timer = setTimeout(() => setUprighting(false), 700);
    return () => clearTimeout(timer);
  }, [uprighting]);

  const tracker = useRef(createWatchTracker()).current;
  const playingRef = useRef(false);
  const startedRef = useRef(false);
  const firstSend = useRef(true);
  const lastSentPosition = useRef(-1);
  const sending = useRef(false);
  const resumeAt = useRef(0);
  const resumed = useRef(false);
  const onStartedRef = useRef(onStarted);
  onStartedRef.current = onStarted;
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;
  const onProgressRef = useRef(onProgress);
  onProgressRef.current = onProgress;
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;
  // The 5-minute rule: progress is reported as it grows, and the moment it
  // is reached the slices go to the server at once rather than waiting for
  // the once-a-minute send, so the day turns done while they watch.
  const reportedWatched = useRef(-1);
  // Last length and playhead read from the player. The last send happens as
  // the screen closes, when the native player may already be released and
  // reports 0 for both — and the server drops every slice "past the end" of
  // a 0-second video. Seen on a real iPhone, 2026-12-04: 1:40 watched, 0:50
  // saved, resume point lost. So sends fall back to these.
  const knownDuration = useRef(0);
  const knownPosition = useRef(0);
  const thresholdSent = useRef(false);
  const doneReported = useRef(false);
  const sendAgain = useRef(false);
  const reportProgress = useCallback(() => {
    const watched = tracker.watchedSec();
    if (watched === reportedWatched.current) return;
    reportedWatched.current = watched;
    onProgressRef.current?.(watched, requiredWatchSec(knownDuration.current));
  }, [tracker]);

  // Where they stopped last time. One read per opening of the screen; if it
  // fails the lesson simply starts from the top.
  useEffect(() => {
    if (!userProgramId) return;
    let alive = true;
    void supabase
      .from('day_video_watch')
      .select('playback_id, last_position_sec, duration_sec, buckets')
      .eq('user_program_id', userProgramId)
      .eq('program_day_id', programDayId)
      .maybeSingle()
      .then(({ data }) => {
        if (!alive || !data || data.playback_id !== playbackId) return;
        resumeAt.current = resumePosition(data.last_position_sec, data.duration_sec);
        // Earlier sessions count towards the 5 minutes.
        tracker.seed(data.buckets ?? []);
        if (data.duration_sec > 0) knownDuration.current = data.duration_sec;
        reportProgress();
      });
    return () => {
      alive = false;
    };
  }, [userProgramId, programDayId, playbackId, tracker, reportProgress]);

  const send = useCallback(() => {
    if (!userProgramId || !startedRef.current) return;
    if (sending.current) {
      sendAgain.current = true;
      return;
    }
    let position = 0;
    let duration = 0;
    try {
      position = Math.floor(player.currentTime || 0);
      duration = Math.floor(player.duration || 0);
    } catch {
      // The native player is already released (screen closing).
    }
    if (duration <= 0) duration = knownDuration.current;
    if (position <= 0) position = knownPosition.current;
    const buckets = tracker.takeDirty();
    if (buckets.length === 0 && position === lastSentPosition.current) return;
    const newSession = firstSend.current;
    sending.current = true;
    void supabase
      .rpc('record_day_video_watch', {
        p_user_program_id: userProgramId,
        p_program_day_id: programDayId,
        p_playback_id: playbackId,
        p_duration_sec: duration,
        p_position_sec: position,
        p_buckets: buckets,
        p_new_session: newSession,
      })
      .then(({ data, error }) => {
        sending.current = false;
        if (error) {
          tracker.restore(buckets);
          return;
        }
        firstSend.current = false;
        lastSentPosition.current = position;
        const result = data as { done?: boolean; completed_now?: boolean } | null;
        if (result?.done && !doneReported.current) {
          doneReported.current = true;
          onDoneRef.current?.(!!result.completed_now);
        }
        if (sendAgain.current) {
          sendAgain.current = false;
          sendRef.current();
        }
      });
  }, [player, tracker, userProgramId, programDayId, playbackId]);
  const sendRef = useRef(send);
  sendRef.current = send;
  const pauseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEventListener(player, 'timeUpdate', ({ currentTime }) => {
    tracker.tick(currentTime, playingRef.current);
    if (Number.isFinite(currentTime) && currentTime > 0) knownPosition.current = Math.floor(currentTime);
    try {
      if (player.duration > 0) knownDuration.current = Math.floor(player.duration);
    } catch {
      // released player — keep the last known length
    }
    reportProgress();
    if (!thresholdSent.current && tracker.watchedSec() >= requiredWatchSec(knownDuration.current)) {
      thresholdSent.current = true;
      send();
    }
  });

  useEventListener(player, 'playingChange', ({ isPlaying }) => {
    playingRef.current = isPlaying;
    if (pauseTimer.current) {
      clearTimeout(pauseTimer.current);
      pauseTimer.current = null;
    }
    if (isPlaying) {
      if (!startedRef.current) {
        startedRef.current = true;
        setStarted(true);
        onStartedRef.current();
      }
      return;
    }
    // Close the open reading, then report once it has really stopped. The
    // app being swiped away straight after a pause is still covered: that
    // goes through the AppState listener below, which sends at once.
    tracker.tick(player.currentTime, false);
    pauseTimer.current = setTimeout(() => {
      pauseTimer.current = null;
      sendRef.current();
    }, PAUSE_SETTLE_MS);
  });

  useEventListener(player, 'playToEnd', send);

  useEventListener(player, 'statusChange', ({ status, error }) => {
    setBuffering(status === 'loading');
    if (status === 'error' || error) onErrorRef.current();
    if (status === 'readyToPlay' && !resumed.current && resumeAt.current > 0) {
      resumed.current = true;
      player.currentTime = resumeAt.current;
    }
  });

  useEffect(() => {
    const timer = setInterval(() => {
      if (playingRef.current) send();
    }, SEND_EVERY_MS);
    // iOS says 'inactive' and then 'background' for one departure; the first
    // is enough, and it is the only one a swipe-to-kill is sure to give.
    let away = false;
    const sub = AppState.addEventListener('change', (state) => {
      const leaving = state !== 'active' && !away;
      away = state !== 'active';
      if (leaving) send();
    });
    return () => {
      clearInterval(timer);
      if (pauseTimer.current) clearTimeout(pauseTimer.current);
      sub.remove();
      send();
    };
  }, [send]);

  // Leaving the screen: report while the player is still alive. The send in
  // the unmount cleanup above runs after the native player is released and,
  // on a real iPhone, never reached the server (2026-12-04: 1:10 watched,
  // 1:00 saved). Blur happens first, with everything still readable.
  useFocusEffect(
    useCallback(() => {
      return () => {
        try {
          tracker.tick(player.currentTime, false);
        } catch {
          // already released
        }
        send();
      };
    }, [player, tracker, send]),
  );

  const fill = started && landscape && !fullscreen && !uprighting;
  const onFillChangeRef = useRef(onFillChange);
  onFillChangeRef.current = onFillChange;
  useEffect(() => {
    onFillChangeRef.current?.(fill);
  }, [fill]);
  useEffect(() => () => onFillChangeRef.current?.(false), []);

  // Once started the day screen turns with the phone.
  const screenOrientation = started && !uprighting ? 'default' : 'portrait';

  function start() {
    if (!resumed.current && resumeAt.current > 0) {
      resumed.current = true;
      player.currentTime = resumeAt.current;
    }
    player.play();
  }

  return (
    <View style={StyleSheet.absoluteFill}>
      <Stack.Screen options={{ orientation: screenOrientation }} />
      <VideoView
        player={player}
        style={StyleSheet.absoluteFill}
        contentFit="contain"
        nativeControls={started}
        fullscreenOptions={{ enable: true, orientation: 'landscape', autoExitOnRotate: true }}
        onFullscreenEnter={enteredFullscreen}
        onFullscreenExit={leftFullscreen}
        allowsPictureInPicture={false}
      />
      {/* Until the first play the pane shows a still of the lesson and one
          button. On iPhone the player layer stays black until it has played
          (see app/train/[dayId].tsx, 2026-10-30), and a black rectangle with
          a small system play glyph reads as a video that failed to load. */}
      {!started ? (
        <Pressable
          onPress={start}
          accessibilityRole="button"
          accessibilityLabel={t('playLesson')}
          style={[StyleSheet.absoluteFill, styles.poster, { backgroundColor: homeGlassColors.surfaceRaised }]}
        >
          <RemoteImage uri={muxPosterUrl(playbackId)} contentFit="cover" style={StyleSheet.absoluteFill} />
          <View style={styles.playBadge}>
            {buffering ? <ActivityIndicator color="#fff" /> : <Icon name="play" size={26} color="#fff" />}
          </View>
          {buffering ? (
            <Text style={[theme.type.caption, styles.posterCaption]}>{t('loadingVideo')}</Text>
          ) : null}
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  poster: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
  },
  playBadge: {
    width: 64,
    height: 64,
    borderRadius: 32,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(0,0,0,0.55)',
  },
  posterCaption: {
    color: '#fff',
  },
});
