// "Tập cùng chuyên viên" — the specialist on top, you underneath, and the
// part of you that is out of step turning red while you move.
//
// LAID OUT LIKE A CAMERA, NOT LIKE A PAGE (2026-12-07). Two pictures fill
// the phone edge to edge and everything else floats on them: the way out on
// the clip, the advice at the top of the camera, the score, the stop button
// and the session arc at the bottom of it. Before that it was a header, the
// clip, a camera pane and a footer — and on the owner's iPhone 11 Pro Max
// the footer and header took 320 of 896 points, leaving the camera a pane
// 341 points tall. A front camera's frame is 9:16; filling a pane that wide
// and that short threw away MORE THAN HALF of what the camera saw, on a
// screen whose first instruction is "the camera needs to see all of you".
// The pane is now 619 points tall on that phone and crops a sixth.
//
// Its own route rather than another section of app/day/[dayId].tsx, which
// is already 559 lines and whose job is to be a page you read. This one is
// a thing you stand in front of: it holds the camera open, it wants the
// whole screen, and leaving it has to switch the camera off.
//
// WHAT IT DOES NOT DO: nothing the camera sees leaves the phone. There is
// no upload, no frame kept, nothing written to Supabase but the fact that a
// session happened. The screen says so before it asks for the camera,
// because that is the question anyone sensible asks first.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useVideoPlayer, VideoView, type VideoThumbnail } from 'expo-video';
import * as VideoThumbnails from 'expo-video-thumbnails';
import { Image } from 'expo-image';
import { homeGlassColors, useTheme, poseColors, trainColors } from '@/theme';
import { useI18n } from '@/lib/i18n';
import { useSession } from '@/hooks/useSession';
import { useActivatedPrograms, useCatalogProgramDays } from '@/hooks/usePrograms';
import { useExerciseReference } from '@/hooks/useExerciseReference';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { BackBar } from '@/components/ui/BackBar';
import { Icon } from '@/components/icons/Icon';
import { PoseSkeleton, type PoseLevel } from '@/components/pose/PoseSkeleton';
import { getCallSession } from '@/lib/callSession';
import { setCallScreenAwake } from '@/lib/callScreen';
import { PoseCamera, isPoseCameraAvailable } from '@/components/pose/PoseCamera';
import {
  getCameraPermissionStatus,
  isPoseSupported,
  requestCameraPermission,
  type PoseFrame,
  type PosePoint,
  type PoseStatus,
} from '@/lib/pose';
import { useTabletLayout } from '@/lib/tablet';
import { demoFrame, POSE_DEMO_FEED } from '@/lib/poseDemoFeed';
import {
  InfoRow,
  PaneScrim,
  RoundButton,
  ScoreRing,
  SESSION_ARC_HEIGHT,
  SessionArc,
  SetupDiagram,
  SheetGround,
  TimeLeft,
} from '@/components/train/TrainChrome';
import { createComparator, edgesFor, GOOD_SCORE, type Comparator, type Verdict } from '@/lib/poseCompare';
import { createPointSmoother } from '@/lib/poseSmooth';
import { createCueMachine, type CueState } from '@/lib/poseCue';
import { usePoseCues } from '@/hooks/usePoseCues';
import { hintFor, partOf } from '@/lib/poseHints';
import { useEdgeGlowTransition } from '@/store/useEdgeGlowTransition';
import { recordTrialDay } from '@/hooks/useTrial';
import { logEvent } from '@/lib/appEvents';

/** How often the clip is asked what time it is. The comparator matches the
 * customer against the moment the specialist is at, and the track it reads
 * was sampled fifteen times a second — asking more often than that would
 * hand it the same sample twice. */
const CLIP_CLOCK_HZ = 15;
/** The moment of the clip shown as a still before the session starts. Past
 * 0 on purpose — see the first-frame effect below. */
const PREVIEW_TIME_MS = 100;

/** How long a session must have run before "the clip is at its end and not
 * playing" is believed — see the clip clock effect. */
const CLIP_END_GRACE_MS = 2_000;

/** How close to its own length a stopped clip must be to count as finished.
 * A player parks a frame or two short of the duration it reports. */
const CLIP_END_SLACK_S = 0.25;

/** How far into the countdown a repeat session's clip is sent back to its
 * start — see the effect that does it. */
const REWIND_AFTER_MS = 600;

/** How much of the bottom of the camera pane is darkened under the score. */
const SCRIM_HEIGHT = 230;

/** Camera frames analysed per second.
 *
 * It was 12 everywhere, chosen for heat on a cheap phone, and on the owner's
 * iPhone it showed: the skeleton arrived in visible steps behind the arm
 * ("tối ưu cái motion tracking bắt nét, nhanh hơn", 2026-11-12). Apple
 * Vision's body request is well inside a 24 fps budget on anything this app
 * supports. Android stays lower: MediaPipe on the Galaxy A12 this app is
 * tested on does not reach 24, and asking for it only keeps the CPU pinned
 * to deliver the same frames hotter. */
const TRACK_FPS = Platform.OS === 'ios' ? 24 : 15;

/** How long a limb must stay out before it turns red, in frames — 170 ms on
 * iOS, 200 ms on Android. It was 250 ms (3 frames at 12 fps). Still long
 * enough to swallow a single noisy frame, which is all it is for. */
const HOLD_FRAMES = Math.max(2, Math.round(0.17 * TRACK_FPS));

/** Below this the number is red and the adjust cue is due whatever else is
 * true. `scoreColour` draws the same line. */
const LOW_SCORE = 60;

/** Seconds of "get into position" before anything is scored. Long enough to
 * step back and put the phone down, short enough not to be a wait. */
const COUNTDOWN = 5;

/** Longer in television mode. The 5 above is for somebody standing at the
 * phone with only a step to take; in television mode they have just put the
 * phone down at floor level and have to walk the two metres, turn side-on
 * and settle before the first frame is scored. Five seconds there is enough
 * time to panic in, not enough to arrive in. */
const COUNTDOWN_TV = 10;
// How long the window gets to turn sideways before it is asked again, and
// how many times. A turn takes about a third of a second when it happens.
// Television mode is ONE landscape, the one with the phone's camera end on
// the LEFT (owner, 2026-11-12). Allowing both meant the picture depended on
// which way the phone happened to be lying when the button was pressed, and
// with the phone leant against a wall the "wrong" way the whole interface —
// and the television copying it — came up the other way round from what the
// customer had arranged.
//
// The name is the trap. In react-native-screens 'landscape_right' is
// UIInterfaceOrientationMaskLandscapeRight on iOS (RNSScreen.mm) and
// SCREEN_ORIENTATION_LANDSCAPE on Android (Screen.kt) — both of which are
// "home end on the right", i.e. the camera on the left. Checked in the
// simulator: interfaceOrientation 3.
const TV_ORIENTATION = 'landscape_right' as const;
const TV_TURN_WAIT_MS = 900;
const TV_TURN_RETRIES = 4;
// The pause on the way back through 'portrait' between two asks — see the
// retry effect. Long enough for the native side to see the option change,
// short enough that nobody sees the screen think about it.
const TV_TURN_RESET_MS = 80;

// --- Television mode's left half: the clip, and a deck of controls under
// it. Numbers rather than flex because the clip is fitted into what the
// deck leaves, and that needs to be known before anything is laid out. ---

/** The row with the stop button and the clock on it. With the arc under
 * it, tall enough for the 52pt buttons that take the row's place before and
 * after a session to sit inside the deck without touching the clip. */
const TV_ROW_HEIGHT = 50;
/** The deck: that row, and the session arc under it. */
const TV_DECK_HEIGHT = TV_ROW_HEIGHT + SESSION_ARC_HEIGHT;
const TV_DECK_PAD = 16;
/** How far in from the ends of the deck's row the arc stops: its knob's own
 * radius and the dark ring round it, so the knob at 0:00 is not cut off. */
const TV_ARC_PAD = 12;
/** The least space kept above and below the clip. */
const TV_CLIP_GAP = 8;
/** How much taller than the clip its stage may be: sixteen points of air
 * above the clip and sixteen between it and the controls. What is left of
 * the half is then split evenly above and below the two together, so the
 * controls sit under the clip they belong to rather than along the bottom
 * of the glass with a gap over them — a little on a phone, a hand's width
 * on an iPad. Must stay more than twice TV_CLIP_GAP, or the cap would
 * squeeze the clip it is measured from. */
const TV_STAGE_SLACK = 32;
/** The camera half at or above this height has room for the setup diagram
 * and the full-size score ring. An iPhone 11 Pro Max on its side gives it
 * 414; a 360-point-tall Android phone does not. */
const TV_ROOMY_HEIGHT = 400;

type Phase = 'intro' | 'countdown' | 'running' | 'done';

/** The way out. Opened from a link while the app was closed, this is the
 * only screen in the stack and `router.back()` does nothing — the same dead
 * back button the day screen and the chat had (2026-12-04). */
function leaveTraining() {
  if (router.canGoBack()) router.back();
  else router.replace('/roadmap');
}

export default function TrainScreen() {
  const theme = useTheme();
  const { t } = useI18n();
  const { dayId, productId, edgeGlow, trialDay } = useLocalSearchParams<{ dayId: string; productId?: string; edgeGlow?: string; trialDay?: string }>();
  // Opened from the free 7-day challenge (app/trial/index.tsx). `dayId` is
  // still the catalog day whose clip is shown; `trialDay` is the challenge
  // day that a finished session counts towards.
  const trialDayNumber = trialDay ? Number(trialDay) : null;
  const [trialSaved, setTrialSaved] = useState(false);
  const settleEdgeGlow = useEdgeGlowTransition((state) => state.settle);
  const { session } = useSession();
  const userId = session?.user.id;

  const programsQuery = useActivatedPrograms(userId);
  const program = (programsQuery.data ?? []).find((p) => p.productId === productId);
  const daysQuery = useCatalogProgramDays(productId, program?.userProgramId, program?.activatedAt);
  const day = (daysQuery.data ?? []).find((x) => x.id === Number(dayId));
  const referenceQuery = useExerciseReference(day?.programDayId, userId);
  const reference = referenceQuery.data ?? null;
  const compareConfig = useMemo(
    () => (reference ? { holdFrames: HOLD_FRAMES, ...reference.config, view: reference.track.view } : null),
    [reference],
  );
  const drawnEdges = useMemo(() => (compareConfig ? edgesFor(compareConfig) : undefined), [compareConfig]);
  // NO SKELETON ON THE SPECIALIST (2026-12-07). She used to wear the same
  // white one as the customer, so the two could be compared bone for bone.
  // On the device it read as a diagram scribbled over the demonstration —
  // the lines to her ears most of all — and the reference the owner sent
  // leaves the clip clean: the picture to copy is the specialist herself.
  // The track is still what the customer is SCORED against; it is only no
  // longer drawn.
  const previewTimeMs = PREVIEW_TIME_MS;

  const [phase, setPhase] = useState<Phase>('intro');
  const [counter, setCounter] = useState(COUNTDOWN);
  const [granted, setGranted] = useState(() => getCameraPermissionStatus() === 'granted');
  const [cameraState, setCameraState] = useState<PoseStatus | null>(null);
  const [userPoints, setUserPoints] = useState<PosePoint[]>([]);
  const [verdict, setVerdict] = useState<Verdict | null>(null);
  const [pane, setPane] = useState({ w: 0, h: 0 });
  const [summary, setSummary] = useState<ReturnType<Comparator['summary']> | null>(null);
  // How to get this screen onto a television. A panel rather than a route
  // because it is three sentences, and it is drawn OVER the camera pane so
  // opening it moves nothing underneath it.
  const [castHelp, setCastHelp] = useState(false);
  // Television mode: the screen turns sideways and becomes the two halves
  // the owner asked for. OFF by default and never automatic — a phone that
  // rotated by itself the moment somebody tilted it would change this
  // screen for every customer who is not using a television at all. It is
  // also why this forces landscape rather than merely allowing it: most
  // people keep rotation locked, and `allow` would do nothing for them.
  const [tvMode, setTvMode] = useState(false);
  // The space the clip is fitted into in television mode, as measured. Zero
  // until the first layout, and the arithmetic falls back to the window.
  const [tvStage, setTvStage] = useState({ w: 0, h: 0 });
  const screenSize = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const tablet = useTabletLayout();
  // Both, not just `tvMode`: the lock is applied by the OS a frame or two
  // after the flag flips, and laying out the two halves in a portrait
  // window would squeeze them into slivers for that frame.
  const tvLayout = tvMode && screenSize.width > screenSize.height;

  // The turn is asked for once, natively, and a refusal comes back as
  // nothing at all: the flag is on, the window is still upright, and the
  // customer is looking at the portrait screen as if the button did nothing
  // (owner, on the device, 2026-11-12). So ask again — changing the option
  // is what makes the native side re-issue the request — and after three
  // unanswered asks put the flag back rather than leave it lying.
  //
  // The option alternates between the turn and 'portrait', not between two
  // landscapes as it first did: television mode is ONE direction now (see
  // `TV_ORIENTATION`), and a retry that asked for "either landscape" could
  // be answered with the wrong one. An odd nudge is the step back to
  // 'portrait' — where the window already is, so it changes nothing on
  // screen — and the even one after it is the real ask.
  const [tvNudge, setTvNudge] = useState(0);
  useEffect(() => {
    if (!tvMode || tvLayout) return;
    const timer = setTimeout(
      () => {
        if (tvNudge >= TV_TURN_RETRIES) setTvMode(false);
        else setTvNudge((n) => n + 1);
      },
      tvNudge % 2 === 1 ? TV_TURN_RESET_MS : TV_TURN_WAIT_MS,
    );
    return () => clearTimeout(timer);
  }, [tvMode, tvLayout, tvNudge]);

  // The entrance light belongs to the way in and nothing else: it lingers a
  // moment on arrival, then goes out. The owner asked for exactly that on
  // 2026-10-31 — during the session it was one more thing moving while the
  // customer is trying to hold a pose.
  useEffect(() => {
    if (edgeGlow !== '1' || phase !== 'intro') return;
    const timer = setTimeout(settleEdgeGlow, 2_800);
    return () => clearTimeout(timer);
  }, [edgeGlow, phase, settleEdgeGlow]);

  // Starting early cuts the lingering light short rather than leaving it to
  // time out behind the countdown.
  useEffect(() => {
    if (phase !== 'intro') settleEdgeGlow();
  }, [phase, settleEdgeGlow]);

  useEffect(() => () => settleEdgeGlow(), [settleEdgeGlow]);

  // Whether the specialist's clip has a frame to show. Until it does the
  // pane is a black rectangle, which is what the owner was looking at
  // (2026-10-25) — the player only decodes once something asks it to.
  const [clipReady, setClipReady] = useState(false);
  // A still of the specialist, held over the player until the session
  // starts. `posterDone` is "we have finished trying", which is not the
  // same as having one: the spinner waits for the attempt, not the result,
  // or a clip neither generator can grab a still from would spin for ever.
  const [poster, setPoster] = useState<VideoThumbnail | string | null>(null);
  const [posterDone, setPosterDone] = useState(false);
  const player = useVideoPlayer(reference?.clipUrl ?? null, (instance) => {
    // ONCE THROUGH, then the session is over (2026-12-07). It used to loop
    // for ever, on the theory that a demonstration has no end to reach. But
    // these clips are a whole guided exercise, with a beginning and an end,
    // and a session that never ends is one the
    // customer has to walk back across the room to stop, mid-movement, to
    // find out how they did. Reaching the end now IS the stop: see the
    // `playToEnd` listener below.
    instance.loop = false;
    // WITH SOUND (owner, 2026-10-17). It was muted on the assumption that a
    // demonstration is a silent loop of one movement; day 1's reference is
    // a minute of the specialist talking the customer through several, and
    // muting that throws away half of what she is teaching.
    //
    // iOS still honours the silent switch, so a phone on silent shows the
    // movement and says nothing — which is the right way round: this screen
    // must work without sound, never only with it.
    // Muted until the session starts, so the frame that is nudged onto the
    // screen below arrives silently. Unmuted again in the countdown.
    instance.muted = true;
    // AirPlay must MIRROR this screen, never lift the clip off it.
    //
    // AVPlayer's `allowsExternalPlayback` defaults to TRUE and expo-video
    // passes that default straight through, so an iPhone with screen
    // mirroring switched on takes this one video out of the window and
    // plays it alone on the television — leaving this pane showing "Đang
    // phát trên Apple TV" and the customer watching a specialist with no
    // self-view beside her. The whole point of putting this screen on a
    // television is that BOTH halves arrive there.
    //
    // iOS only: expo-video's Android module does not define the property
    // (checked in node_modules), and a customer's phone is the wrong place
    // to find out what assigning an unknown one does.
    if (Platform.OS === 'ios') instance.allowsExternalPlayback = false;
  });

  // The still, fetched once the clip is loaded enough to have one.
  //
  // This exists because the nudge below is not enough on its own. On
  // Android the player draws its own first frame and always did; on iPhone
  // the layer stayed black through every variation of play/pause/seek
  // (owner, 2026-10-30), so the pane no longer depends on the player having
  // drawn anything at all — it shows a picture it fetched itself, and gets
  // out of the way when the clip actually starts moving.
  //
  // Two generators, tried in order, because they fail for different
  // reasons: expo-video asks THIS player for the still (no second download,
  // and it works on a signed URL that is already open), while
  // expo-video-thumbnails opens the URL again with its own decoder.
  const clipUrl = reference?.clipUrl ?? null;
  useEffect(() => {
    if (!clipReady || !clipUrl) return;
    let alive = true;
    const generate = async () => {
      try {
        const [thumb] = await player.generateThumbnailsAsync([previewTimeMs / 1000], { maxWidth: 720 });
        if (thumb) {
          if (alive) setPoster(thumb);
          return;
        }
      } catch {
        // Falls through to the second generator.
      }
      try {
        const { uri } = await VideoThumbnails.getThumbnailAsync(clipUrl, { time: previewTimeMs });
        if (alive) setPoster(uri);
      } catch {
        // No still to be had. The player is all there is, which is where
        // this screen stood before.
      }
    };
    void generate().finally(() => {
      if (alive) setPosterDone(true);
    });
    return () => {
      alive = false;
    };
  }, [clipReady, clipUrl, player, previewTimeMs]);

  // Read by the camera callback, which must not re-subscribe every frame.
  const clipTimeRef = useRef(0);
  const phaseRef = useRef<Phase>('intro');
  // The newest `stop`, for the two effects that outlive the render that
  // made them. Assigned further down, once `stop` exists.
  const stopRef = useRef<() => void>(() => {});
  const comparatorRef = useRef<Comparator | null>(null);
  const smootherRef = useRef(createPointSmoother());
  const cueRef = useRef(createCueMachine());
  const playCue = usePoseCues(phase === 'running');
  phaseRef.current = phase;

  // The first frame of the clip, and why it takes a nudge HERE rather than
  // in the setup callback above — which is where it used to be, and did
  // nothing. `setup` runs the instant the player is created, before the
  // clip has loaded anything to decode, so a play/pause there moves no
  // picture. Android's ExoPlayer draws frame 0 by itself once the item is
  // prepared, which is why only iPhone was affected: iOS's AVPlayer leaves
  // the layer blank until something asks it to move, so the spinner
  // finished and handed over to a black rectangle (owner, 2026-10-30).
  //
  // The seek is past 0 rather than at 0 on purpose: the player is already at
  // 0, and a seek to where it already is can be dropped as a no-op — which
  // would leave exactly the blank layer this is here to fix. It matches the
  // thumbnail and its pose sample, so the overlay does not jump on load.
  //
  // Once per player, and only while nobody has pressed Bắt đầu yet. This
  // event fires again every time the clip recovers from buffering, and
  // muting and pausing a session that is already running would be a worse
  // bug than the black pane.
  const firstFrameRef = useRef(false);
  useEffect(() => {
    firstFrameRef.current = false;
    setClipReady(false);
    setPoster(null);
    setPosterDone(false);
    const showFirstFrame = () => {
      setClipReady(true);
      if (firstFrameRef.current || phaseRef.current !== 'intro') return;
      firstFrameRef.current = true;
      player.muted = true;
      player.play();
      player.pause();
      player.currentTime = previewTimeMs / 1000;
    };
    const subscription = player.addListener('statusChange', ({ status }) => {
      if (status === 'readyToPlay') showFirstFrame();
    });
    // A cached clip can be ready before this effect runs, and the event for
    // that has already been and gone.
    if (player.status === 'readyToPlay') showFirstFrame();
    return () => subscription.remove();
  }, [player, previewTimeMs]);

  // The screen must not lock in the middle of a session.
  //
  // The clips run about a minute and fifty seconds and then loop, and this
  // is the one screen in the app that nobody touches while it is working:
  // the customer is two or three metres away with their hands on their own
  // neck. Both platforms dim and then lock on their own idle timer whatever
  // is on screen — iOS's can be set to thirty seconds — so the
  // demonstration stopped, the scoring stopped, and the customer walked
  // back to a locked phone asking for a passcode. Worse once the screen is
  // mirrored: the television goes black with it.
  //
  // The same hold the call screen takes, through the same local module, so
  // a build made without that module simply runs with the normal timeout
  // instead of failing. Released on the way out without exception — a
  // device left holding this never sleeps again.
  //
  // Not held during `intro`: a screen somebody opened, read and wandered
  // away from has no session to protect.
  useEffect(() => {
    if (phase === 'intro') return;
    setCallScreenAwake(true);
    return () => setCallScreenAwake(false);
  }, [phase]);

  const paneAspect = pane.h > 0 ? pane.w / pane.h : 1;
  const paneAspectRef = useRef(1);
  paneAspectRef.current = paneAspect;

  useEffect(() => {
    comparatorRef.current = reference && compareConfig ? createComparator(reference.track, compareConfig) : null;
  }, [reference, compareConfig]);

  // Where the clip is, for the comparator. Polled rather than pushed
  // because expo-video has no per-frame callback — and at 15Hz against a
  // native property read, it does not need one. A ref, not state: nothing
  // is drawn from it any more, so it costs no render.
  useEffect(() => {
    if (phase !== 'running') return;
    const startedAt = Date.now();
    let nudgedAt = 0;
    const timer = setInterval(() => {
      const seconds = player.currentTime;
      clipTimeRef.current = seconds * 1000;
      // The belt to `playToEnd`'s braces. That event is the real signal;
      // this catches a player that parked on its last frame without
      // sending it, which would otherwise leave the session running over a
      // still picture until somebody came back to the phone.
      //
      // Not in the first two seconds. A second session starts from a player
      // still parked at the END of the first: the seek back to zero is
      // asynchronous, and until it lands the player reports the old time
      // and is not yet playing — which is exactly what "finished" looks
      // like. Without the wait, Tập lại could end the moment it began.
      const duration = player.duration;
      if (Date.now() - startedAt < CLIP_END_GRACE_MS) return;
      if (player.playing) return;
      if (duration > 0 && seconds >= duration - CLIP_END_SLACK_S) {
        stopRef.current();
        return;
      }
      // Stopped, and not at the end: something outside this screen paused
      // the clip — a phone call, Siri, the app going to the background and
      // coming back (expo-video pauses for that itself). The session is
      // still running and still scoring, against a specialist who is no
      // longer moving, and there is no play button to press. Start her
      // again; once a second is plenty, and harmless while the pause is
      // still in force.
      const now = Date.now();
      if (now - nudgedAt >= 1_000) {
        nudgedAt = now;
        player.play();
      }
    }, 1000 / CLIP_CLOCK_HZ);
    return () => clearInterval(timer);
  }, [phase, player]);

  // The clip reaching its end ends the session — the same `stop` the button
  // calls, so the summary, the trial day and the camera all follow.
  useEffect(() => {
    const subscription = player.addListener('playToEnd', () => stopRef.current());
    return () => subscription.remove();
  }, [player]);

  const onPose = useCallback((frame: PoseFrame) => {
    const comparator = comparatorRef.current;
    const points = frame.points ?? [];
    const now = Date.now();
    const drawn = smootherRef.current.push(points, now);
    if (phaseRef.current !== 'running' || !comparator) {
      setUserPoints(drawn);
      return;
    }
    // RAW points to the comparator, steadied ones to the drawing — see
    // poseSmooth.ts for why they are not the same thing.
    const next = comparator.push(points, paneAspectRef.current, clipTimeRef.current);
    const cue = cueRef.current.step(cueStateOf(next), now);
    if (cue) playCue(cue);
    // One state write per frame, not two: React batches these, and the
    // difference is a second render a frame of a tree with two SVGs in it.
    setUserPoints(drawn);
    setVerdict(next);
  }, [playCue]);

  const onCameraStatus = useCallback((event: { state: PoseStatus }) => setCameraState(event.state), []);

  // QA only, and dead code in any build not made for it — see
  // src/lib/poseDemoFeed.ts. A body for the screen to follow where there is
  // no camera to give it one (the simulator, iPhone Mirroring). It goes in
  // through `onPose`, the same door the camera uses, so everything after
  // that door is the real thing.
  useEffect(() => {
    if (!POSE_DEMO_FEED || !reference) return;
    if (phase !== 'countdown' && phase !== 'running') return;
    const timer = setInterval(() => {
      const clipMs = phaseRef.current === 'running' ? player.currentTime * 1000 : PREVIEW_TIME_MS;
      onPose(demoFrame(reference.track, clipMs, paneAspectRef.current));
    }, 1000 / TRACK_FPS);
    return () => clearInterval(timer);
  }, [phase, reference, player, onPose]);

  // Countdown, then start the clip from the top so the first thing scored
  // is the first thing demonstrated.
  useEffect(() => {
    if (phase !== 'countdown') return;
    if (counter <= 0) {
      comparatorRef.current?.reset();
      cueRef.current.reset();
      player.currentTime = 0;
      player.muted = false;
      player.play();
      setPhase('running');
      return;
    }
    const timer = setTimeout(() => setCounter((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [phase, counter, player]);

  // A second session counts down over a player parked at the END of the
  // first. Send it back to the start early in the countdown rather than at
  // the end of it: the seek is asynchronous, and for the moment it took to
  // land the clock read 0:00 and the arc stood full at the start of an
  // exercise. Not in the button's own handler, though: there the player
  // seeks while the summary is still on screen, and the clip pane was
  // caught black under it (simulator, 2026-12-07). By now the still that
  // hides the player through the countdown has faded in over it.
  useEffect(() => {
    if (phase !== 'countdown') return;
    const timer = setTimeout(() => {
      if (player.currentTime > 1) player.currentTime = 0;
    }, REWIND_AFTER_MS);
    return () => clearTimeout(timer);
  }, [phase, player]);

  function stop() {
    // Three things can call this within a frame of each other — the button,
    // the clip's own end, and the timer that backs that up — and the second
    // call would record the trial day twice. The ref is flipped here, not
    // left for the next render, so the second caller sees it.
    if (phaseRef.current !== 'running') return;
    phaseRef.current = 'done';
    player.pause();
    const finished = comparatorRef.current?.summary() ?? null;
    setSummary(finished);
    setVerdict(null);
    setPhase('done');
    // A challenge day counts once the camera actually measured somebody.
    // A session that never saw a body is not a day done.
    if (trialDayNumber && userId && finished && finished.frames > 0) {
      const day = trialDayNumber;
      void recordTrialDay(userId, day, finished.averageScore)
        .then(() => {
          setTrialSaved(true);
          logEvent('trial_day_done', { day, score: finished.averageScore }, `trial_day_${day}`);
        })
        .catch((error: unknown) => {
          if (__DEV__) console.warn('trial day not recorded:', error);
        });
    }
  }

  stopRef.current = stop;

  async function begin() {
    // LiveKit owns the camera for the length of a call, and two owners is a
    // black preview and a confused customer. CallButton checks the same
    // way before starting one.
    if (getCallSession()) return;
    if (!granted) {
      const ok = await requestCameraPermission();
      setGranted(ok);
      if (!ok) {
        // iOS shows its own dialog once and never again; after a refusal
        // this resolves false at once. Returning quietly here made Bắt đầu
        // a button that did nothing at all for anybody who had ever said
        // no — the same alert, with the same way out, as the call screen.
        Alert.alert(t('trainTitle'), t('trainCameraDenied'), [
          { text: t('cancel'), style: 'cancel' },
          { text: t('openSettings'), onPress: () => void Linking.openSettings() },
        ]);
        return;
      }
    }
    setCounter(tvMode ? COUNTDOWN_TV : COUNTDOWN);
    setPhase('countdown');
  }

  // The camera is open from the countdown to the end of the session and at
  // no other time. (Never under the QA feed: two sources of frames would
  // take turns drawing two different bodies.)
  const cameraOn = !POSE_DEMO_FEED && (phase === 'countdown' || phase === 'running');

  const edges = verdict?.edges as Partial<Record<string, PoseLevel>> | undefined;
  const hint = hintFor(verdict?.hint ?? null);
  const lost = phase === 'running' && verdict?.tracking === 'lost';

  /* Some of the body is out of shot — knees and ankles, usually, because
     the phone is propped too close. The engine already downgrades to
     'partial' and scores only what it can see; before today the screen
     said nothing, so the customer got a low score with no idea that half
     of them was off camera. */
  const partial = phase === 'running' && verdict?.tracking === 'partial';

  /* Nearly everything is out at once. That is not a limb to correct, it is
     the wrong position entirely — lying down while the demonstration sits
     up, or facing the wrong way. Telling somebody to "lower your left arm"
     when they are not even in the posture is noise, and it is what this
     screen did on 2026-10-19 while the tester sat at a desk and the
     specialist lay on a mat. */
  const offPose = phase === 'running' && !!verdict && isOffPose(verdict);

  /* The body is the wrong way up altogether: standing through an exercise
     done lying down, or lying with the head at the other end. The engine
     has already capped the score; this is the sentence that says why. */
  const offPosture = phase === 'running' && verdict?.tracking === 'ok' && verdict.posture === 'off';

  /* The one line of advice. Lifted out of the markup because both layouts
     say it and a ten-branch conditional copied twice is a conditional that
     will be fixed once.

     No measurement yet is not the same as a good one: `verdict` is null for
     the first frames of every session, and for all of a session whose
     camera never opened. The last branch is praise, so falling through to
     it would mean cheering somebody on over a black rectangle. */
  const hintText =
    verdict === null
      ? t('trainGetReady')
      : lost
        ? t('trainLost')
        : partial
          ? t('trainPartial')
          : offPosture
            ? t('trainOffPosture')
            : offPose
              ? t('trainOffPose')
              : hint
                ? t(hint.key, hint.side ? { side: t(hint.side === 'left' ? 'poseSideLeft' : 'poseSideRight') } : undefined)
                : t('trainOnTrack');

  const unscored = lost || verdict === null;
  const scoreText = unscored ? '—' : String(verdict.score);
  const scoreTint = lost ? homeGlassColors.textFaint : scoreColour(verdict?.score);
  /* The number in a word. A bare "72" two metres away is a number about
     nothing — the owner's own reading of it on the device (2026-11-12) was
     that a customer cannot tell what it is for. The word is what Hinge
     Health and Sword both lead with: say whether it is right, in the
     customer's language, and let the number be the detail. Same three bands
     as the colour, so the word and the colour can never disagree. */
  const scoreWord =
    lost || partial || !verdict
      ? null
      : verdict.score >= GOOD_SCORE
        ? t('trainScoreGood')
        : verdict.score >= LOW_SCORE
          ? t('trainScoreNear')
          : t('trainScoreAdjust');

  const body = useMemo(() => {
    if (!isPoseSupported() || !isPoseCameraAvailable()) return 'unsupported' as const;
    if (referenceQuery.isLoading || programsQuery.isLoading || daysQuery.isLoading) return 'loading' as const;
    if (!day) return 'missing' as const;
    if (!reference || !reference.clipUrl) return 'no-reference' as const;
    return 'ready' as const;
  }, [referenceQuery.isLoading, programsQuery.isLoading, daysQuery.isLoading, day, reference]);

  // Narrowed for TypeScript as much as for the reader: past this point the
  // day and its reference both exist.
  if (body !== 'ready' || !reference || !reference.clipUrl) {
    return (
      <ScreenContainer tone="glass">
        <BackBar tone="glass" onBack={leaveTraining} title={t('trainTitle')} />
        <View style={styles.center}>
          {body === 'loading' ? (
            <ActivityIndicator color={homeGlassColors.tick} />
          ) : (
            <Text style={[theme.type.body, styles.message, { color: homeGlassColors.textMuted }]}>
              {body === 'unsupported' ? t('trainUnavailable') : t('trainNoReference')}
            </Text>
          )}
        </View>
      </ScreenContainer>
    );
  }

  // WHAT THE TWO LAYOUTS SHARE. Upright, the two pictures are stacked; in
  // television mode they sit side by side. What is drawn ON them is the same
  // thing either way — the advice, the score, the countdown, the two sheets
  // — and until 2026-12-07 each of those was written out once per layout.
  // The copies drifted the way copies do: the upright screen was redrawn and
  // the television went on showing the old one, with its own type sizes, its
  // own score strip and a helper that shrank its sentences. One of each now,
  // placed twice.
  const side = reference.track.view === 'side';
  const cameraBlocked = cameraState === 'denied' || cameraState === 'unavailable';
  const clipAspect = reference.track.frameWidth / reference.track.frameHeight;

  // The specialist: the player, the still held over it until the session
  // starts, and something to look at while it loads. `contain` on both —
  // anything else would crop the frame the track was measured in.
  const clipLayers = (
    <>
      <VideoView
        player={player}
        style={StyleSheet.absoluteFill}
        nativeControls={false}
        contentFit="contain"
        // iOS puts its Live Text button on any paused video; on the
        // summary it sat in the corner of the specialist's last frame.
        allowsVideoFrameAnalysis={false}
      />
      {/* The still, over the player. It goes away when the clip starts
          moving — by then the player has frames of its own, and at `done`
          it is paused on the last one. */}
      {poster && (phase === 'intro' || phase === 'countdown') ? (
        <Image source={poster} style={StyleSheet.absoluteFill} contentFit="contain" transition={150} />
      ) : null}
      {!clipReady || !posterDone ? (
        // Something to look at while the clip loads, rather than a black
        // rectangle.
        <View style={[styles.cover, { backgroundColor: homeGlassColors.sky[4] }]}>
          <ActivityIndicator color={homeGlassColors.tick} />
          <Text style={[theme.type.caption, styles.message, { color: homeGlassColors.textMuted }]}>
            {t('loading')}
          </Text>
        </View>
      ) : null}
    </>
  );

  // You: the camera, the skeleton on it, and the sentence that replaces
  // both when the camera cannot open.
  const cameraLayers = (
    <>
      <PoseCamera
        active={cameraOn}
        facing="front"
        targetFps={TRACK_FPS}
        onPose={onPose}
        onPoseStatus={onCameraStatus}
        style={StyleSheet.absoluteFill}
      />
      {/* Only while the camera is open. Left up after the session it was
          the customer's last pose, frozen, on a black pane. */}
      {phase === 'countdown' || phase === 'running' ? (
        <PoseSkeleton
          points={userPoints}
          width={pane.w}
          height={pane.h}
          levels={edges}
          only={drawnEdges}
          level={phase === 'running' ? 'ok' : 'reference'}
        />
      ) : null}

      {/* A camera that cannot open at all looks exactly like one that is
          merely slow: a black rectangle. Without this the screen sat on
          black and cheered the customer on (seen on the emulator,
          2026-11-04, where CameraX reported "No available camera can be
          found"). Say it instead. UNDER the session chrome, so the stop
          button stays reachable over it. */}
      {cameraBlocked ? (
        <View style={[styles.cover, { backgroundColor: homeGlassColors.sky[4] }]}>
          <Icon name="video-off" size={28} color={homeGlassColors.textMuted} />
          <Text style={[theme.type.body, styles.message, { color: homeGlassColors.textMuted }]}>
            {cameraState === 'denied' ? t('trainCameraDenied') : t('trainCameraUnavailable')}
          </Text>
        </View>
      ) : null}
    </>
  );

  // The one line of advice, at the TOP of the camera picture: the bottom
  // belongs to the numbers, and a sentence between the two would sit across
  // the customer's own body. On its own dark pill because what is behind it
  // is a wall, or a window.
  const hintPill = cameraBlocked ? null : (
    <View style={styles.hintWrap} pointerEvents="none">
      <View style={[styles.hintPill, { backgroundColor: trainColors.chip, borderColor: trainColors.chipBorder }]}>
        <View style={[styles.hintDot, { backgroundColor: scoreTint }]} />
        <Text style={[theme.type.bodyStrong, styles.hintText, { color: homeGlassColors.text }]} numberOfLines={2}>
          {hintText}
        </Text>
      </View>
    </View>
  );

  const scoreBlock = (
    <View pointerEvents="none">
      {/* A dash, not a zero, when nobody is in shot. The engine reports 0
          for an unscorable frame, and printing that tells somebody who
          simply stepped out of frame that they scored nothing — a verdict
          on a measurement that was never taken. */}
      {unscored ? (
        // Two short strokes, faint: an em dash at the numeral's own 68pt is
        // a white bar across the corner of the picture (seen on the device,
        // 2026-12-07).
        <Text style={[theme.type.display, styles.scoreIdle, styles.onPicture, { color: homeGlassColors.textFaint }]}>
          {'– –'}
        </Text>
      ) : (
        <View style={styles.scoreLine}>
          <Text style={[theme.type.display, styles.scoreNumeral, styles.onPicture, { color: homeGlassColors.text }]}>
            {scoreText}
          </Text>
          <Text style={[theme.type.caption, styles.scoreUnit, styles.onPicture, { color: homeGlassColors.textSoft }]}>
            {t('trainScoreUnit')}
          </Text>
        </View>
      )}
      {/* The number in a word, on the colour that says the same thing. The
          numeral itself stays white: red type on somebody's wooden floor is
          not readable, a red pill with dark type on it is. The row is kept
          even when there is no word, so the numeral above it does not drop
          by a line each time the verdict goes. */}
      <View style={styles.scoreWordRow}>
        {scoreWord ? (
          <View style={[styles.scoreWordPill, { backgroundColor: scoreTint }]}>
            <Text style={[theme.type.bodyStrong, styles.scoreWord, { color: trainColors.scrim }]}>{scoreWord}</Text>
          </View>
        ) : null}
      </View>
    </View>
  );

  // Labelled, not a bare square in a circle: this is pressed by somebody
  // out of breath who has to be sure which button ends the session. During
  // the countdown — which only television mode leaves it up for — it calls
  // the session off before it has begun.
  const stopPill = (
    <Pressable
      onPress={phase === 'countdown' ? () => setPhase('intro') : stop}
      hitSlop={10}
      style={({ pressed }) => [
        styles.stopPill,
        { backgroundColor: trainColors.chip, borderColor: trainColors.chipBorder },
        pressed ? styles.pressed : null,
      ]}
    >
      <Icon name="square" size={14} color={homeGlassColors.text} strokeWidth={2.8} />
      <Text style={[theme.type.button, styles.stopLabel, { color: homeGlassColors.text }]}>{t('trainStop')}</Text>
    </Pressable>
  );

  const countdownCover =
    phase === 'countdown' && !cameraBlocked ? (
      <View style={styles.cover} pointerEvents="none">
        <View style={[StyleSheet.absoluteFill, styles.dim, { backgroundColor: trainColors.scrim }]} />
        {/* 22pt was a countdown read while stepping backwards out of one's
            own camera shot. */}
        <View style={[styles.countdownDisc, { backgroundColor: trainColors.chip, borderColor: trainColors.chipBorder }]}>
          <Text style={[theme.type.display, styles.countdownNumeral, { color: homeGlassColors.text }]}>{counter}</Text>
        </View>
        <Text style={[theme.type.bodyStrong, styles.farText, styles.message, styles.onPicture, { color: homeGlassColors.text }]}>
          {t('trainGetReady')}
        </Text>
      </View>
    ) : null;

  // BEFORE: where to stand and what the screen is about to do. The camera
  // is still off — it opens when Bắt đầu is pressed, after the line that
  // says nothing leaves the phone. `diagram` is the first thing a short
  // pane gives up.
  const setupBody = (diagram: boolean) => (
    <View style={styles.sheetBody}>
      {diagram ? <SetupDiagram distance={t('trainSetupDistance')} /> : null}
      <View style={styles.sheetTitle}>
        <Text style={[theme.type.h1, styles.message, { color: homeGlassColors.text }]} numberOfLines={2}>
          {side ? t('trainSetupSide') : t('trainSetupFront')}
        </Text>
        <Text style={[theme.type.body, styles.message, { color: homeGlassColors.textMuted }]} numberOfLines={2}>
          {side ? t('trainSetupSideSub') : t('trainSetupFrontSub')}
        </Text>
      </View>
      <View
        style={[
          styles.card,
          { backgroundColor: homeGlassColors.surface, borderColor: homeGlassColors.hairline, borderRadius: theme.radius.lg },
        ]}
      >
        <InfoRow icon="check">{t('trainScoreAbout')}</InfoRow>
        <InfoRow icon="volume-2">{t('trainSoundAbout')}</InfoRow>
        <InfoRow icon="shield-check">{t('trainPrivacy')}</InfoRow>
      </View>
    </View>
  );

  // AFTER. `frames` counts only the frames a body was actually measured in,
  // so zero means the camera never saw anybody — a dead camera, a phone
  // pointed at the ceiling, somebody out of frame the whole time. "Đúng
  // động tác 0% thời gian" reads as a verdict on the customer, and it is
  // the same mistake as cheering them on over a black rectangle, just the
  // other way round (seen on the Android emulator, 2026-11-05).
  const summaryBody = (ringSize: number) => (
    <View style={styles.sheetBody}>
      {summary && summary.frames > 0 ? (
        <>
          <ScoreRing score={summary.averageScore} colour={scoreColour(summary.averageScore)} size={ringSize} />
          <Text style={[theme.type.caption, styles.message, { color: homeGlassColors.textMuted }]}>
            {t('trainAverageLabel')}
          </Text>
          <View style={styles.sheetTitle}>
            <Text style={[theme.type.h1, styles.message, { color: homeGlassColors.text }]} numberOfLines={2}>
              {t('trainSummaryGood', { percent: Math.round(summary.goodRatio * 100) })}
            </Text>
            {summary.worst ? (
              <Text style={[theme.type.body, styles.message, { color: homeGlassColors.textMuted }]}>
                {t('trainSummaryWorst', { part: t(partOf(summary.worst)) })}
              </Text>
            ) : null}
          </View>
        </>
      ) : (
        <>
          <View style={[styles.emptyWell, styles.centred, { backgroundColor: homeGlassColors.surfaceInset }]}>
            <Icon name="user-x" size={26} color={homeGlassColors.textSoft} />
          </View>
          <Text style={[theme.type.h1, styles.message, { color: homeGlassColors.text }]}>
            {t('trainSummaryNone')}
          </Text>
        </>
      )}
    </View>
  );

  // TELEVISION MODE — the television split down the middle, the specialist
  // on the left, you on the right (owner, 2026-11-11).
  //
  // It only reaches a television by being the phone's own screen, because
  // mirroring copies the screen and nothing else. So the phone itself turns
  // sideways; there is no second layout being sent anywhere.
  //
  // REDRAWN 2026-12-07 to match the upright screen, which had been rebuilt
  // that morning and left this one behind. What changed, and why:
  //
  //   - No strips of nothing. The camera half runs to the right-hand edge
  //     of the glass; it used to stop short by the width of the notch, to
  //     match the strip the notch takes on the left. The dividing line is
  //     still dead centre: the halves are two equal shares of an unpadded
  //     row, and only the CONTENT of the left one steps in from the notch.
  //     The clip does not go under it: in twelve of the twenty-eight tracks
  //     one of the specialist's wrists comes within 7% of the frame's left
  //     edge, which is the strip the notch would cover.
  //   - The specialist's half is one panel of the app's own dark ground —
  //     the same one the two sheets are drawn on. Before and after a
  //     session the screen is then a single surface, the clip on one side
  //     of it and the words on the other. A first pass made that half
  //     black, like upright's status strip: beside a sheet it was a seam
  //     down the middle of the screen, and on a television the notch's
  //     inset was a black bar with nothing to say for itself.
  //   - Under the clip, the session's clock and arc, and the one button the
  //     phase needs. That space is the clip's letterbox and dead whatever
  //     we do; the arc is the clip's own progress, so it belongs with the
  //     clip. Nothing is drawn round it — the first draft of this mode put
  //     a score panel there and the owner threw it out as a third thing
  //     competing with the two pictures.
  //   - On the camera half, exactly what upright draws on its camera pane:
  //     the advice pill at the top, the score and its word at the bottom
  //     left, the countdown disc, the two sheets. The old opaque band along
  //     the bottom is gone, and so are the "Chuyên viên" / "Bạn" tags —
  //     upright dropped them, and nobody mistakes themselves for the
  //     specialist.
  //
  // A separate tree rather than conditional styles on the upright one: the
  // panes go from stacked to side by side and the controls leave the camera
  // pane for the space under the clip. Only the pieces above are shared.
  if (tvLayout) {
    const tvPad = Math.max(insets.bottom, 12);
    // What is left of the specialist's half above the row of controls. The
    // clip is fitted into it by arithmetic rather than by `aspectRatio`:
    // on a short, wide window the HEIGHT is what runs out, and a pane
    // squeezed off 16:9 would letterbox the clip twice.
    const stageW = tvStage.w || Math.max(0, screenSize.width / 2 - insets.left);
    const stageH = tvStage.h || Math.max(0, screenSize.height - tvPad - TV_DECK_HEIGHT);
    const clipW = Math.max(0, Math.min(stageW, (stageH - TV_CLIP_GAP * 2) * clipAspect));
    const clipH = clipW / clipAspect;
    // How far above the bottom of the glass the controls end, now that
    // clip and controls sit in the middle of the half as one group. The
    // score on the other half rests on the same line.
    const halfH = pane.h || screenSize.height;
    const groupH = Math.min(stageH, clipH + TV_STAGE_SLACK) + TV_DECK_HEIGHT;
    const tvBase = tvPad + Math.max(0, (halfH - tvPad - groupH) / 2);
    // The camera half is a third shorter than the upright pane and has no
    // buttons on it, so its sheets give up their decoration at their own
    // height.
    const tvRoomy = pane.h >= TV_ROOMY_HEIGHT;
    // Symmetric, so a sheet sits in the middle of its half; as wide as the
    // right-hand inset, so an Android navigation bar on that edge covers
    // none of it.
    const sheetPad = Math.max(insets.right, 24);

    return (
      <View style={[styles.tvRoot, { backgroundColor: trainColors.ground }]}>
        <Stack.Screen options={{ orientation: TV_ORIENTATION }} />
        {/* Nothing of the operating system on the television. */}
        <StatusBar style="light" hidden />

        {/* LEFT — the specialist. The clip keeps its own 16:9 shape;
            cropping it to fill the half instead would throw away 39% of
            the frame's width, and on the exercises where the specialist's
            arms go out wide that is the part of the picture carrying the
            movement. */}
        <View style={[styles.tvHalf, styles.tvSpecialist, { paddingLeft: insets.left, paddingBottom: tvPad }]}>
          {/* The half's own ground, notch strip included. The other half is
              the same size by construction, so its measurements do. */}
          <SheetGround width={pane.w} height={pane.h} />
          <View
            // Capped — see TV_STAGE_SLACK.
            style={[styles.tvStage, { maxHeight: clipH + TV_STAGE_SLACK }]}
            onLayout={(event) => {
              const { width, height } = event.nativeEvent.layout;
              setTvStage((held) => (held.w === width && held.h === height ? held : { w: width, h: height }));
            }}
          >
            <View style={[styles.tvClip, { width: clipW, height: clipH, backgroundColor: trainColors.ground }]}>
              {clipLayers}
            </View>
          </View>

          <View style={styles.tvDeck}>
            {/* KEYED, both branches. Without keys React turns the stop pill
                into the "Thoát Tivi" button in place — same component, same
                slot — and the button kept the pill's width as its flex
                basis: 224 points beside a 135-point "Tập lại" (seen in the
                simulator, 2026-12-07). Yoga only works out a definite basis
                for a node that has none cached, and a view that was sized
                by its content has one. A key makes it a new view. */}
            {phase === 'countdown' || phase === 'running' ? (
              <React.Fragment key="session">
                {/* The way to stop on the left, the time left on the right,
                    and under both the arc whose knob is travelling towards
                    that clock. Up from the countdown on, with the clock
                    showing the whole exercise and the arc empty, so the
                    row does not appear out of nothing at the moment the
                    customer is meant to be watching the clip, not the phone. */}
                <View style={styles.tvDeckRow}>
                  {stopPill}
                  <TimeLeft
                    player={player}
                    active
                    whole={phase !== 'running'}
                    style={[theme.type.display, styles.tvTime, { color: homeGlassColors.textSoft }]}
                  />
                </View>
                <SessionArc
                  player={player}
                  active={phase === 'running'}
                  width={Math.max(0, stageW - TV_DECK_PAD * 2)}
                  pad={TV_ARC_PAD}
                />
              </React.Fragment>
            ) : (
              // Before and after: two buttons of the same size. Bắt đầu on
              // the right, as upright; the way out of this mode beside it,
              // not a line of grey text (owner, 2026-11-12).
              <View key="actions" style={styles.actions}>
                <Pressable
                  onPress={() => setTvMode(false)}
                  style={({ pressed }) => [
                    styles.pairButton,
                    styles.outlined,
                    { borderColor: homeGlassColors.hairline, borderRadius: theme.radius.md },
                    pressed ? styles.pressed : null,
                  ]}
                >
                  <Icon name="x" size={18} color={homeGlassColors.text} />
                  <Text style={[theme.type.button, { color: homeGlassColors.text }]} numberOfLines={1}>
                    {t('trainTvExit')}
                  </Text>
                </Pressable>
                <Pressable
                  onPress={begin}
                  style={({ pressed }) => [
                    styles.pairButton,
                    { backgroundColor: homeGlassColors.tick, borderRadius: theme.radius.md },
                    pressed ? styles.pressed : null,
                  ]}
                >
                  <Icon name="play" size={18} color={homeGlassColors.text} />
                  <Text style={[theme.type.button, { color: homeGlassColors.text }]} numberOfLines={1}>
                    {phase === 'done' ? t('trainAgain') : t('trainStart')}
                  </Text>
                </Pressable>
              </View>
            )}
          </View>
        </View>

        {/* RIGHT — you, filling the half to the edge of the glass. */}
        <View
          style={[styles.tvHalf, styles.tvCamera, { backgroundColor: trainColors.ground }]}
          onLayout={(event) => {
            const { width, height } = event.nativeEvent.layout;
            setPane({ w: width, h: height });
          }}
        >
          {cameraLayers}

          {/* The score sits ON this half, because it is a fact about this
              half. `running` only: during the countdown the disc's own
              caption and the advice line would both be saying "Vào tư thế
              nhé" at once, which is the duplication this screen was already
              caught doing (2026-10-19). */}
          {phase === 'running' ? (
            <>
              <PaneScrim width={pane.w} height={Math.min(SCRIM_HEIGHT, pane.h * 0.45)} />
              {hintPill}
              <View style={[styles.tvScore, { paddingBottom: tvBase }]} pointerEvents="none">
                {scoreBlock}
              </View>
            </>
          ) : null}

          {countdownCover}

          {phase === 'intro' ? (
            <View style={[styles.sheet, { paddingHorizontal: sheetPad, paddingBottom: tvPad }]}>
              <SheetGround width={pane.w} height={pane.h} />
              {setupBody(tvRoomy)}
            </View>
          ) : null}

          {phase === 'done' ? (
            <View style={[styles.sheet, { paddingHorizontal: sheetPad, paddingBottom: tvPad }]}>
              <SheetGround width={pane.w} height={pane.h} />
              {summaryBody(tvRoomy ? 152 : 112)}
            </View>
          ) : null}
        </View>
      </View>
    );
  }

  // What the buttons at the bottom of the camera pane keep clear of. On an
  // iPhone that is the home indicator's 34 points; on a phone with no inset
  // at all it is still a thumb's margin from the glass edge.
  const bottomPad = Math.max(insets.bottom, 16);
  // Whether the camera pane is tall enough for the sheets at full size. On
  // an iPhone 11 Pro Max it is 619 points; on a 640-point-tall Android
  // phone it is about 410, and the setup sheet with its diagram needs 420 —
  // the difference used to come out of the row of buttons. Below the line
  // the sheets drop their decoration first: the diagram, then ring size.
  const roomy = pane.h === 0 || pane.h >= 440;

  // NO `adjustsFontSizeToFit` ANYWHERE ON THIS SCREEN. A helper built on it
  // (`OneLine`) once wrapped every sentence here, and on the device it
  // shrank two lines that already fitted down to a few points — the
  // sentence under the setup headline, then "Bật chế độ Tivi" on its own
  // button (2026-12-07). Which line it picks changes from build to build,
  // so nothing depends on it: a button label is one plain line, and a
  // sentence may take two.
  //
  // The two buttons under the setup sheet and under the summary. One row,
  // two of the same size: the television used to be a line of grey text
  // under a full-width button — easy to miss and small to hit, and the row
  // looked bottom-heavy on one side (owner, 2026-11-12). Bắt đầu is on the
  // right, under the thumb.
  //
  // The television is offered before and after, never during: mid-session
  // the customer is across the room.
  const actions = (
    <View style={styles.actions}>
      <Pressable
        onPress={() => setCastHelp(true)}
        style={({ pressed }) => [
          styles.pairButton,
          styles.outlined,
          { borderColor: homeGlassColors.hairline, borderRadius: theme.radius.md },
          pressed ? styles.pressed : null,
        ]}
      >
        <Icon name="tv" size={18} color={homeGlassColors.text} />
        <Text style={[theme.type.button, { color: homeGlassColors.text }]} numberOfLines={1}>{t('trainCastCta')}</Text>
      </Pressable>
      <Pressable
        onPress={begin}
        style={({ pressed }) => [
          styles.pairButton,
          { backgroundColor: homeGlassColors.tick, borderRadius: theme.radius.md },
          pressed ? styles.pressed : null,
        ]}
      >
        <Icon name="play" size={18} color={homeGlassColors.text} />
        <Text style={[theme.type.button, { color: homeGlassColors.text }]} numberOfLines={1}>
          {phase === 'done' ? t('trainAgain') : t('trainStart')}
        </Text>
      </Pressable>
    </View>
  );

  return (
    // No ScreenContainer: its safe area is exactly what this screen gives
    // up. The pictures run to the edges of the glass, and each floating
    // control reads the inset it has to clear for itself.
    <View style={[styles.root, { backgroundColor: trainColors.ground }]}>
      <Stack.Screen
        options={{ orientation: tvMode && tvNudge % 2 === 0 ? TV_ORIENTATION : 'portrait' }}
      />
      <StatusBar style="light" />

      {/* A phone-wide column on an iPad, like every other screen (see
          src/lib/tablet.ts) — and here for a reason of its own: a camera
          pane as wide as an iPad is short and wide again, and crops the
          customer's legs off exactly as the old layout did. */}
      <View style={[styles.column, tablet.isTablet ? { width: tablet.contentWidth } : null]}>
        {/* The clock and the battery get a black strip rather than the top
            of the clip. Running the clip up under them means making its
            pane taller than 16:9 and cropping its sides to fill — and on
            the exercises where the specialist's arm goes out wide, the
            sides are where the movement is. */}
        <View style={{ height: insets.top }} />

        {/* The specialist, letterboxed to the clip's own shape. */}
        <View style={[styles.referencePane, { aspectRatio: clipAspect, backgroundColor: trainColors.ground }]}>
          {clipLayers}
          {/* The way out, top LEFT. The top right is the clip's own: every
              one of the 28 has the lesson's clock burned into that corner. */}
          <RoundButton icon="x" label={t('trainCastClose')} onPress={leaveTraining} style={styles.close} />
        </View>

        {/* You — everything from the bottom of the clip to the bottom of the
            glass, home indicator included. */}
        <View
          style={[styles.cameraPane, { backgroundColor: trainColors.ground }]}
          onLayout={(event) => {
            const { width, height } = event.nativeEvent.layout;
            setPane({ w: width, h: height });
          }}
        >
          {cameraLayers}

          {phase === 'running' ? (
            <>
              <PaneScrim width={pane.w} height={SCRIM_HEIGHT} />
              {hintPill}

              <View style={[styles.readout, { paddingBottom: Math.max(insets.bottom - 14, 10) }]} pointerEvents="box-none">
                <View style={styles.readoutRow} pointerEvents="box-none">
                  {scoreBlock}

                  {/* The right-hand half mirrors the left: a number, and a
                      pill under it. Here the number is the time left — the
                      thing the arc below is counting towards — and the pill
                      is the way to end early. */}
                  <View style={styles.clock} pointerEvents="box-none">
                    <TimeLeft
                      player={player}
                      active
                      style={[theme.type.display, styles.timeNumeral, styles.onPicture, { color: homeGlassColors.text }]}
                    />
                    {stopPill}
                  </View>
                </View>
                <SessionArc player={player} active width={pane.w} />
              </View>
            </>
          ) : null}

          {countdownCover}

          {phase === 'intro' ? (
            <View style={[styles.sheet, { paddingBottom: bottomPad }]}>
              <SheetGround width={pane.w} height={pane.h} />
              {setupBody(roomy)}
              {actions}
            </View>
          ) : null}

          {phase === 'done' ? (
            <View style={[styles.sheet, { paddingBottom: bottomPad }]}>
              <SheetGround width={pane.w} height={pane.h} />
              {summaryBody(roomy ? 152 : 112)}

              {/* The way back into the free challenge, once this session
                  has been counted. */}
              {trialDayNumber && trialSaved ? (
                <Pressable
                  onPress={leaveTraining}
                  style={({ pressed }) => [
                    styles.wideButton,
                    { backgroundColor: homeGlassColors.tick, borderRadius: theme.radius.md },
                    pressed ? styles.pressed : null,
                  ]}
                >
                  <Icon name="check" size={18} color={homeGlassColors.text} />
                  <Text style={[theme.type.button, { color: homeGlassColors.text }]} numberOfLines={1}>{t('trainTrialBack')}</Text>
                </Pressable>
              ) : null}
              {actions}
            </View>
          ) : null}
        </View>
      </View>

      {/* Over the WHOLE screen, not just the camera pane: five short
          paragraphs do not fit under a clip, and `cameraPane` clips whatever
          overflows it — the close button would have been the part that
          vanished. Absolute either way, so opening it moves nothing. */}
      {castHelp ? (
        <View
          style={[
            styles.cover,
            { backgroundColor: homeGlassColors.sky[4], paddingTop: insets.top + 24, paddingBottom: bottomPad + 8 },
          ]}
        >
          <Icon name="tv" size={28} color={homeGlassColors.tick} />
          <Text style={[theme.type.h2, styles.message, { color: homeGlassColors.text }]} numberOfLines={2}>{t('trainCastTitle')}</Text>
          <Text style={[theme.type.body, styles.message, styles.castSteps, { color: homeGlassColors.text }]}>
            {Platform.OS === 'ios' ? t('trainCastIos') : t('trainCastAndroid')}
          </Text>
          {/* Two paragraphs used to sit here: one restating that the
              television shows whatever the phone shows, one promising the
              picture never passes through a TheraHOME server. Both were
              reasoning from the conversation that produced this feature,
              not instructions — the owner called them out on the device
              (2026-11-11), and they were right. Somebody who opens this panel
              wants to know which button to press. */}
          <Text style={[theme.type.body, styles.message, { color: homeGlassColors.textMuted }]} numberOfLines={2}>
            {t('trainTvAbout')}
          </Text>
          <Pressable
            onPress={() => {
              setTvNudge(0);
              setTvMode(true);
              setCastHelp(false);
            }}
            style={[styles.stackButton, { backgroundColor: homeGlassColors.tick, borderRadius: theme.radius.md }]}
          >
            <Icon name="tv" size={18} color={homeGlassColors.text} />
            <Text style={[theme.type.button, { color: homeGlassColors.text }]} numberOfLines={1}>{t('trainTvCta')}</Text>
          </Pressable>
          <Pressable
            onPress={() => setCastHelp(false)}
            style={[
              styles.stackButton,
              styles.outlined,
              { borderColor: homeGlassColors.hairline, borderRadius: theme.radius.md },
            ]}
          >
            <Text style={[theme.type.button, { color: homeGlassColors.text }]} numberOfLines={1}>{t('trainCastClose')}</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

function scoreColour(score: number | undefined): string {
  if (score === undefined) return poseColors.weak;
  if (score >= GOOD_SCORE) return poseColors.ok;
  if (score >= LOW_SCORE) return poseColors.warn;
  return poseColors.bad;
}

/** Nearly everything out at once: the wrong position, not a limb to fix. */
function isOffPose(verdict: Verdict): boolean {
  if (verdict.posture === 'off') return true;
  return (
    verdict.measures.length >= 3 &&
    verdict.measures.filter((measure) => measure.level === 'bad').length >= Math.ceil(verdict.measures.length * 0.75)
  );
}

/** What the sound should be saying about this frame. It follows the SCREEN,
 * deliberately: "adjust" exactly when the advice line is asking for a
 * change, "good" exactly when the number is green and the line is praise.
 * A chime under a red limb, or a low note under "Bạn đang theo rất sát",
 * would be two halves of one screen disagreeing. Not seeing the customer is
 * silence — that is the camera's problem, not their form. */
function cueStateOf(verdict: Verdict): CueState {
  if (verdict.tracking !== 'ok') return 'idle';
  if (isOffPose(verdict) || hintFor(verdict.hint) || verdict.score < LOW_SCORE) return 'adjust';
  return verdict.score >= GOOD_SCORE ? 'good' : 'idle';
}

const styles = StyleSheet.create({
  // The whole glass. `alignItems` is for the iPad, where the column below
  // is narrower than this and has to sit in the middle of it.
  root: { flex: 1, alignItems: 'center' },
  column: { flex: 1, width: '100%' },
  referencePane: { width: '100%', overflow: 'hidden' },
  cameraPane: { flex: 1, overflow: 'hidden' },
  close: { position: 'absolute', left: 12, top: 12 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  cover: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 24 },
  message: { textAlign: 'center' },
  pressed: { opacity: 0.6 },

  // --- What floats on the camera while a session runs. ---
  //
  // Sizes, not a style choice: the distance. Every other screen in this app
  // is read at arm's length. This one never is — the camera cannot see a
  // pair of shoulders and a pair of knees from closer than about two and a
  // half metres, which is where the reference clips were measured from. At
  // that range the type scale's 16pt advice is a grey smudge and its 22pt
  // countdown is a dot.
  hintWrap: { position: 'absolute', left: 16, right: 16, top: 14, alignItems: 'center' },
  hintPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 16,
    paddingVertical: 10,
    borderRadius: 22,
    borderWidth: StyleSheet.hairlineWidth,
  },
  hintDot: { width: 10, height: 10, borderRadius: 5 },
  hintText: { flexShrink: 1, fontSize: 20, lineHeight: 26, textAlign: 'center' },
  readout: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  readoutRow: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    marginBottom: 2,
  },
  scoreLine: { flexDirection: 'row', alignItems: 'baseline', gap: 6 },
  scoreNumeral: { fontSize: 68, lineHeight: 72 },
  // The numeral's own line height, so the corner does not move when the
  // score comes and goes.
  scoreIdle: { fontSize: 40, lineHeight: 72 },
  scoreUnit: { fontSize: 18, lineHeight: 24 },
  scoreWordRow: { height: 40, justifyContent: 'center', marginBottom: 4 },
  scoreWordPill: { alignSelf: 'flex-start', paddingHorizontal: 12, paddingVertical: 4, borderRadius: 999 },
  scoreWord: { fontSize: 16, lineHeight: 20 },
  clock: { alignItems: 'flex-end', paddingBottom: 4 },
  // Tabular figures: a clock whose digits are different widths shuffles
  // sideways once a second.
  timeNumeral: { fontSize: 46, lineHeight: 72, fontVariant: ['tabular-nums'] },
  // 40pt tall with a 10pt slop all round, which is a 60pt target.
  stopPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    height: 40,
    paddingHorizontal: 16,
    borderRadius: 20,
    borderWidth: StyleSheet.hairlineWidth,
  },
  stopLabel: { fontSize: 15, lineHeight: 19 },
  // Type that sits straight on the camera picture, with no pill under it.
  onPicture: { textShadowColor: trainColors.textShadow, textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 8 },
  farText: { fontSize: 20, lineHeight: 27 },
  dim: { opacity: 0.38 },
  countdownDisc: {
    width: 172,
    height: 172,
    borderRadius: 86,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: StyleSheet.hairlineWidth,
  },
  countdownNumeral: { fontSize: 104, lineHeight: 112 },

  // --- The sheets over the camera pane, before and after. ---
  sheet: { ...StyleSheet.absoluteFill, paddingHorizontal: 20, paddingTop: 16, gap: 12 },
  sheetBody: { flex: 1, justifyContent: 'center', gap: 16 },
  // Stretched, not centred: the lines centre themselves with `textAlign`.
  sheetTitle: { gap: 4 },
  centred: { alignSelf: 'center' },
  card: { padding: 14, gap: 12, borderWidth: StyleSheet.hairlineWidth },
  emptyWell: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center' },

  // --- Television mode. ---
  // Two equal shares of one unpadded row, so the line between them is the
  // middle of the glass by construction rather than by arithmetic that a
  // notch could spoil. Only what is INSIDE the left one steps in from it.
  tvRoot: { flex: 1, flexDirection: 'row' },
  tvHalf: { flex: 1 },
  // Clip and deck as one group in the middle of the half.
  tvSpecialist: { justifyContent: 'center', overflow: 'hidden' },
  tvCamera: { overflow: 'hidden' },
  tvStage: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  tvClip: { overflow: 'hidden' },
  // Bottom-aligned: the buttons that stand in for the row before and after
  // a session rest on the same line the arc does.
  tvDeck: { height: TV_DECK_HEIGHT, paddingHorizontal: TV_DECK_PAD, justifyContent: 'flex-end' },
  tvDeckRow: { height: TV_ROW_HEIGHT, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  // Smaller and softer than upright's clock. Here it ends a hand's width
  // from the score, on the other side of the line down the middle, and at
  // upright's 46pt white the two read as one row of numbers: "0:38 100".
  // The score is the number to glance at; this one is the detail.
  tvTime: { fontSize: 32, lineHeight: TV_ROW_HEIGHT, fontVariant: ['tabular-nums'] },
  tvScore: { position: 'absolute', left: 20, bottom: 0 },

  // --- Buttons. ---
  // `pairButton` is one of two (or one alone) sharing a row: each takes an
  // equal share, so a pair is balanced by construction and a single one
  // fills the row. 52pt is a comfortable thumb target with the phone lying
  // on its side; Apple's floor is 44.
  actions: { flexDirection: 'row', gap: 12 },
  pairButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 52,
    paddingHorizontal: 12,
  },
  // One alone on a sheet, the full width of it.
  wideButton: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 52,
    paddingHorizontal: 12,
  },
  // The two in the television panel, one above the other and the same width.
  stackButton: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    height: 52,
    paddingHorizontal: 12,
    marginHorizontal: 16,
  },
  outlined: { borderWidth: 1 },
  castSteps: { marginBottom: 2 },
});
