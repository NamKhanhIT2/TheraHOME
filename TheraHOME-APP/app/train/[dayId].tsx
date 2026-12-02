// "Tập cùng chuyên viên" — the specialist on top, you underneath, and the
// part of you that is out of step turning red while you move.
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
import React, { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  useWindowDimensions,
  View,
  type StyleProp,
  type TextStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useVideoPlayer, VideoView, type VideoThumbnail } from 'expo-video';
import * as VideoThumbnails from 'expo-video-thumbnails';
import { Image } from 'expo-image';
import { homeGlassColors, useTheme, poseColors } from '@/theme';
import { useI18n } from '@/lib/i18n';
import { useSession } from '@/hooks/useSession';
import { useActivatedPrograms, useCatalogProgramDays } from '@/hooks/usePrograms';
import { useExerciseReference, type ExerciseReference } from '@/hooks/useExerciseReference';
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
  POSE_EDGES,
  POSE_HIDDEN,
  requestCameraPermission,
  type PoseFrame,
  type PosePoint,
  type PoseStatus,
} from '@/lib/pose';
import { createComparator, edgesFor, GOOD_SCORE, type Comparator, type Verdict } from '@/lib/poseCompare';
import { createPointSmoother } from '@/lib/poseSmooth';
import { createCueMachine, type CueState } from '@/lib/poseCue';
import { usePoseCues } from '@/hooks/usePoseCues';
import { sampleAt, type TrackSample } from '@/lib/poseTrack';
import { hintFor, partOf } from '@/lib/poseHints';
import { useEdgeGlowTransition } from '@/store/useEdgeGlowTransition';
import { recordTrialDay } from '@/hooks/useTrial';
import { logEvent } from '@/lib/appEvents';

/** The reference skeleton is redrawn at the track's own rate. Faster would
 * draw the same sample twice; slower would make the specialist stutter next
 * to a customer moving smoothly. */
const REFERENCE_HZ = 15;
const PREVIEW_TIME_MS = 100;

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

type Phase = 'intro' | 'countdown' | 'running' | 'done';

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
  const previewSample = useMemo(
    () => selectPreviewSample(reference?.track ?? null, drawnEdges),
    [reference, drawnEdges],
  );
  const previewTimeMs = previewSample?.t ?? PREVIEW_TIME_MS;
  const previewPoints = useMemo(() => pointsFromSample(previewSample), [previewSample]);

  const [phase, setPhase] = useState<Phase>('intro');
  const [counter, setCounter] = useState(COUNTDOWN);
  const [granted, setGranted] = useState(() => getCameraPermissionStatus() === 'granted');
  const [cameraState, setCameraState] = useState<PoseStatus | null>(null);
  const [userPoints, setUserPoints] = useState<PosePoint[]>([]);
  const [referencePoints, setReferencePoints] = useState<PosePoint[]>([]);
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
  const screenSize = useWindowDimensions();
  const insets = useSafeAreaInsets();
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
    // A demonstration loops: it has no end to reach, and the customer's
    // attention belongs on the two bodies rather than on a progress bar.
    instance.loop = true;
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

  // One config, used for both the comparison and for deciding which bones
  // are worth drawing — so the skeleton shows exactly the part of the body
  // the exercise is scored on, and nothing the colour could not explain.
  const displayedReferencePoints = phase === 'intro' || phase === 'countdown'
    ? previewPoints
    : referencePoints;

  useEffect(() => {
    comparatorRef.current = reference && compareConfig ? createComparator(reference.track, compareConfig) : null;
  }, [reference, compareConfig]);

  // The specialist's skeleton, read out of the track at whatever moment the
  // clip is actually at. Polled rather than pushed because expo-video has no
  // per-frame callback — and at 15Hz against a native property read, it does
  // not need one.
  useEffect(() => {
    if (phase !== 'running' || !reference) return;
    const timer = setInterval(() => {
      const ms = player.currentTime * 1000;
      clipTimeRef.current = ms;
      const sample = sampleAt(reference.track, ms);
      if (!sample) return;
      setReferencePoints(pointsFromSample(sample));
    }, 1000 / REFERENCE_HZ);
    return () => clearInterval(timer);
  }, [phase, player, reference]);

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

  function stop() {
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

  async function begin() {
    // LiveKit owns the camera for the length of a call, and two owners is a
    // black preview and a confused customer. CallButton checks the same
    // way before starting one.
    if (getCallSession()) return;
    if (!granted) {
      const ok = await requestCameraPermission();
      setGranted(ok);
      if (!ok) return;
    }
    setCounter(tvMode ? COUNTDOWN_TV : COUNTDOWN);
    setPhase('countdown');
  }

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

  const scoreText = lost || verdict === null ? '—' : String(verdict.score);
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
        <BackBar tone="glass" onBack={() => router.back()} title={t('trainTitle')} />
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

  // TELEVISION MODE — the layout the owner asked for: the television split
  // down the middle, the specialist on the left, you on the right, both
  // halves exactly the same width.
  //
  // It only reaches a television by being the phone's own screen, because
  // mirroring copies the screen and nothing else. So the phone itself turns
  // sideways; there is no second layout being sent anywhere.
  //
  // A separate tree rather than conditional styles on the portrait one.
  // Almost every rule differs: the panes go from stacked to side by side,
  // the score moves off the footer and on to the camera, the header and
  // footer disappear, and the controls move into the dead space the 16:9
  // clip leaves inside its own half. Threading that through one tree with a
  // ternary on every style was unreadable.
  if (tvLayout) {
    return (
      // The SAME inset on both sides, pinned rather than taken as they come.
      // iOS already reports them symmetric in landscape on a notched iPhone
      // — measured 62pt each on an iPhone 17 Pro, 2026-11-11 — so this
      // changes nothing today. It is here because equal halves is the one
      // property the whole layout rests on, and a safe area that ever came
      // back lopsided would break it silently, by a few points, in a way
      // nobody would read as a bug.
      //
      // Measured on that device: halves of 437pt each, the boundary dead
      // centre of 874. The clip is 375 of its 437 because the notch's 62 is
      // honoured — honoured because somebody has to look at the phone to
      // press Bắt đầu, even though the exercise itself is watched on the
      // television.
      <View
        style={[
          styles.tvRoot,
          { backgroundColor: homeGlassColors.sky[4], paddingHorizontal: Math.max(insets.left, insets.right) },
        ]}
      >
        <Stack.Screen options={{ orientation: TV_ORIENTATION }} />
        {/* Nothing of the operating system on the television. */}
        <StatusBar style="light" hidden />

        {/* LEFT — the specialist. The clip keeps its own 16:9 shape and
            sits in the middle of the half; what is above and below it is
            background, not a panel. Cropping it to fill the half instead
            would throw away 39% of the frame's width, and on the exercises
            where the specialist's arms go out wide that is the part of the
            picture carrying the movement. */}
        <View style={styles.tvHalf}>
          <Text style={[theme.type.bodyStrong, styles.tvTag, { color: homeGlassColors.textMuted }]}>
            {t('trainSpecialist')}
          </Text>
          <View style={[styles.tvClip, { aspectRatio: reference.track.frameWidth / reference.track.frameHeight }]}>
            <VideoView player={player} style={StyleSheet.absoluteFill} nativeControls={false} contentFit="contain" />
            {poster && (phase === 'intro' || phase === 'countdown') ? (
              <Image source={poster} style={StyleSheet.absoluteFill} contentFit="contain" transition={150} />
            ) : null}
            <ReferenceOverlay points={displayedReferencePoints} only={drawnEdges} />
            {!clipReady || !posterDone ? (
              <View style={[styles.cover, { backgroundColor: homeGlassColors.surfaceRaised }]}>
                <ActivityIndicator color={homeGlassColors.tick} />
              </View>
            ) : null}
          </View>

          {/* The controls live in the clip's letterbox. It is the one part
              of the television that is dead whatever we do, and these are
              the buttons somebody has to reach BEFORE walking to the far
              end of the room. */}
          {/* Two buttons of the same size, sharing the width of the clip.
              The way out used to be a line of grey text beside a small
              button: lopsided, and a poor target for a thumb on a phone
              lying on its side (owner, 2026-11-12). */}
          <View style={styles.tvControls}>
            <Pressable
              onPress={phase === 'running' ? stop : begin}
              style={[styles.pairButton, { backgroundColor: homeGlassColors.tick, borderRadius: theme.radius.md }]}
            >
              <Icon name={phase === 'running' ? 'square' : 'play'} size={18} color={homeGlassColors.text} />
              <OneLine style={[theme.type.button, { color: homeGlassColors.text }]}>
                {phase === 'running' ? t('trainStop') : phase === 'done' ? t('trainAgain') : t('trainStart')}
              </OneLine>
            </Pressable>
            {phase === 'running' ? null : (
              <Pressable
                onPress={() => setTvMode(false)}
                style={[
                  styles.pairButton,
                  styles.outlined,
                  { borderColor: homeGlassColors.hairline, borderRadius: theme.radius.md },
                ]}
              >
                <Icon name="x" size={18} color={homeGlassColors.text} />
                <OneLine style={[theme.type.button, { color: homeGlassColors.text }]}>{t('trainTvExit')}</OneLine>
              </Pressable>
            )}
          </View>

          {phase === 'done' && summary ? (
            <OneLine style={[theme.type.body, styles.tvTag, { color: homeGlassColors.textMuted }]}>
              {summary.frames === 0
                ? t('trainSummaryNone')
                : `${t('trainSummaryGood', { percent: Math.round(summary.goodRatio * 100) })} · ${t('trainSummaryAverage', { score: summary.averageScore })}`}
            </OneLine>
          ) : null}
        </View>

        {/* RIGHT — you, filling the half. */}
        <View
          style={[styles.tvHalf, styles.tvCamera, { backgroundColor: homeGlassColors.surfaceRaised }]}
          onLayout={(event) => {
            const { width, height } = event.nativeEvent.layout;
            setPane({ w: width, h: height });
          }}
        >
          <PoseCamera
            active={phase === 'countdown' || phase === 'running'}
            facing="front"
            targetFps={TRACK_FPS}
            onPose={onPose}
            onPoseStatus={onCameraStatus}
            style={StyleSheet.absoluteFill}
          />
          <PoseSkeleton
            points={userPoints}
            width={pane.w}
            height={pane.h}
            levels={edges}
            only={drawnEdges}
            level={phase === 'running' ? 'ok' : 'reference'}
          />

          <View style={[styles.tag, { backgroundColor: homeGlassColors.surface }]}>
            <Text style={[theme.type.bodyStrong, { color: homeGlassColors.textMuted }]}>{t('trainYou')}</Text>
          </View>

          {/* The score sits ON this half, because it is a fact about this
              half. It had its own block in the first draft and the owner
              threw it out: a third panel competing with the two pictures
              for the same television.
              
              `running` only, unlike the portrait footer. There the readout
              is drawn during the countdown too, so the camera pane does not
              change size at the moment scoring starts; here both of these
              are absolutely positioned over a half that is a fixed share of
              the screen, so nothing can resize and there is nothing to hold
              open. Drawing them during the countdown would instead put the
              countdown's own caption and the advice line — both of them
              "Vào tư thế nhé" at that moment — on screen at once, which is
              the duplication this screen was already caught doing once
              (2026-10-19). */}
          {phase === 'running' ? (
            // One line, not a card: number, unit, verdict. It was three
            // stacked rows under a "Độ khớp với chuyên viên" caption and
            // covered a corner of the picture the customer is watching
            // themselves in; the verdict word already says what the number
            // is.
            <View style={[styles.tvScore, { backgroundColor: homeGlassColors.surfaceNav, borderRadius: theme.radius.md }]}>
              <Text style={[theme.type.display, styles.tvScoreNumeral, { color: scoreTint }]}>{scoreText}</Text>
              {lost || verdict === null ? null : (
                <Text style={[theme.type.caption, { color: homeGlassColors.textFaint }]}>{t('trainScoreUnit')}</Text>
              )}
              {scoreWord ? (
                <Text style={[theme.type.bodyStrong, styles.tvScoreWord, { color: scoreTint }]}>{scoreWord}</Text>
              ) : null}
            </View>
          ) : null}

          {/* Opaque, not a tint. What is behind this text is a living room —
              a white wall, or a window with the afternoon in it — and pale
              text over that is nothing at all. It costs the bottom tenth of
              the picture, which is ankles; the scoring reads the camera
              frame, not what is drawn over it, so nothing is measured any
              differently. */}
          {phase === 'running' ? (
            <View style={[styles.tvHintBand, { backgroundColor: homeGlassColors.navGround, paddingBottom: 10 + insets.bottom }]}>
              <OneLine style={[theme.type.bodyStrong, styles.farText, styles.message, { color: homeGlassColors.text }]}>
                {hintText}
              </OneLine>
            </View>
          ) : null}

          {phase === 'intro' ? (
            <View style={[styles.cover, { backgroundColor: homeGlassColors.sky[4] }]}>
              <Icon name="user" size={28} color={homeGlassColors.tick} />
              <SetupLines side={reference.track.view === 'side'} />
            </View>
          ) : null}

          {phase === 'countdown' ? (
            <View style={styles.cover}>
              <Text style={[theme.type.display, styles.countdownNumeral, { color: homeGlassColors.tick }]}>{counter}</Text>
              <Text style={[theme.type.body, styles.message, { color: homeGlassColors.textMuted }]}>
                {t('trainGetReady')}
              </Text>
            </View>
          ) : null}

          {cameraState === 'denied' || cameraState === 'unavailable' ? (
            <View style={[styles.cover, { backgroundColor: homeGlassColors.sky[4] }]}>
              <Text style={[theme.type.body, styles.message, { color: homeGlassColors.textMuted }]}>
                {cameraState === 'denied' ? t('trainCameraDenied') : t('trainCameraUnavailable')}
              </Text>
            </View>
          ) : null}
        </View>
      </View>
    );
  }

  return (
    // 'bottom' as well as 'top': without it the action button sits UNDER
    // Android's navigation bar. Seen on a Galaxy A12, 2026-10-19 — the
    // gesture bar was drawn across "Dừng lại", which is the one control
    // somebody mid-exercise needs to be able to hit.
    <ScreenContainer tone="glass" edges={['top', 'bottom']}>
      <Stack.Screen
        options={{ orientation: tvMode && tvNudge % 2 === 0 ? TV_ORIENTATION : 'portrait' }}
      />
      <BackBar tone="glass" onBack={() => router.back()} title={t('trainTitle')} />

      {/* The specialist. Letterboxed to the clip's own shape so the
          precomputed keypoints land exactly on the body — `contentFit`
          anything but "contain" would crop the frame the track was
          measured in. */}
      <View style={[styles.referencePane, { aspectRatio: reference.track.frameWidth / reference.track.frameHeight }]}>
        <VideoView
          player={player}
          style={StyleSheet.absoluteFill}
          nativeControls={false}
          contentFit="contain"
        />
        {/* The still, over the player and under the skeleton. It goes away
            when the clip starts moving — by then the player has frames of
            its own, and at `done` it is paused on the last one. Same
            `contain` as the VideoView, so the two line up exactly. */}
        {poster && (phase === 'intro' || phase === 'countdown') ? (
          <Image source={poster} style={StyleSheet.absoluteFill} contentFit="contain" transition={150} />
        ) : null}
        <ReferenceOverlay points={displayedReferencePoints} only={drawnEdges} />
        {!clipReady || !posterDone ? (
          // Something to look at while the clip loads, rather than a black
          // rectangle with a label floating on it.
          <View style={[styles.cover, { backgroundColor: homeGlassColors.surfaceRaised }]}>
            <ActivityIndicator color={homeGlassColors.tick} />
            <Text style={[theme.type.caption, styles.message, { color: homeGlassColors.textMuted }]}>
              {t('loading')}
            </Text>
          </View>
        ) : null}
        {/* Which half is which. It had no counterpart on the camera pane,
            which was fine on a phone held in one hand and is not fine on a
            television showing two bodies: the owner's own word for this
            screen is "hai nửa", and a half with no name is a guess. */}
        <View style={[styles.tag, { backgroundColor: homeGlassColors.surface }]}>
          <Text style={[theme.type.bodyStrong, { color: homeGlassColors.textMuted }]}>{t('trainSpecialist')}</Text>
        </View>
      </View>

      {/* You. */}
      <View
        style={[styles.cameraPane, { backgroundColor: homeGlassColors.surfaceRaised }]}
        onLayout={(event) => {
          const { width, height } = event.nativeEvent.layout;
          setPane({ w: width, h: height });
        }}
      >
        <PoseCamera
          active={phase === 'countdown' || phase === 'running'}
          facing="front"
          targetFps={TRACK_FPS}
          onPose={onPose}
          onPoseStatus={onCameraStatus}
          style={StyleSheet.absoluteFill}
        />
        <PoseSkeleton
          points={userPoints}
          width={pane.w}
          height={pane.h}
          levels={edges}
          only={drawnEdges}
          level={phase === 'running' ? 'ok' : 'reference'}
        />

        <View style={[styles.tag, { backgroundColor: homeGlassColors.surface }]}>
          <Text style={[theme.type.bodyStrong, { color: homeGlassColors.textMuted }]}>{t('trainYou')}</Text>
        </View>

        {phase === 'intro' ? (
          <View style={[styles.cover, { backgroundColor: homeGlassColors.sky[4] }]}>
            <Icon name="user" size={28} color={homeGlassColors.tick} />
            <SetupLines side={reference.track.view === 'side'} />
            <OneLine style={[theme.type.caption, styles.message, styles.privacy, { color: homeGlassColors.textMuted }]}>
              {t('trainPrivacy')}
            </OneLine>
          </View>
        ) : null}

        {phase === 'countdown' ? (
          <View style={styles.cover}>
            {/* 22pt was a countdown read while stepping backwards out of
                one's own camera shot. */}
            <Text style={[theme.type.display, styles.countdownNumeral, { color: homeGlassColors.tick }]}>{counter}</Text>
            <Text style={[theme.type.body, styles.message, { color: homeGlassColors.textMuted }]}>
              {t('trainGetReady')}
            </Text>
          </View>
        ) : null}

        {/* No banner over the camera. The footer already carries one line of
            advice, in bold, in the place the customer is already reading —
            and when the line was "we cannot see you" the screen printed the
            identical sentence twice, once here and once below (seen on the
            device, 2026-10-19). One message, one place. */}

        {/* A camera that cannot open at all looks exactly like one that is
            merely slow: a black rectangle. Without this the screen sat on
            black and the footer cheered the customer on (seen on the
            emulator, 2026-11-04, where CameraX reported "No available
            camera can be found"). Say it instead. */}
        {cameraState === 'denied' || cameraState === 'unavailable' ? (
          <View style={[styles.cover, { backgroundColor: homeGlassColors.sky[4] }]}>
            <Text style={[theme.type.body, styles.message, { color: homeGlassColors.textMuted }]}>
              {cameraState === 'denied' ? t('trainCameraDenied') : t('trainCameraUnavailable')}
            </Text>
          </View>
        ) : null}
      </View>

      <View style={styles.footer}>
        {phase === 'countdown' || phase === 'running' ? (
          // Side by side rather than stacked, which costs no height: the
          // numeral is now tall enough to carry the advice beside it.
          // Stacked, the same two things needed a third line and were both
          // still too small to read from where the exercise is done.
          //
          // Drawn during the COUNTDOWN as well, showing a dash, so the
          // camera pane stops changing size at the exact moment scoring
          // starts — `paneAspect` is what the comparator divides by, and a
          // pane that resizes on the first scored frame is a pane measured
          // a frame late.
          <View style={styles.readoutRow}>
            <View style={styles.score}>
              {/* A dash, not a zero, when nobody is in shot. The engine
                  reports 0 for an unscorable frame, and printing that under
                  "điểm" tells somebody who simply stepped out of frame that
                  they scored nothing — a verdict on a measurement that was
                  never taken. */}
              <View style={styles.scoreLine}>
                <Text style={[theme.type.display, styles.scoreNumeral, { color: scoreTint }]}>{scoreText}</Text>
                {lost || verdict === null ? null : (
                  <Text style={[theme.type.caption, styles.scoreUnit, { color: homeGlassColors.textFaint }]}>
                    {t('trainScoreUnit')}
                  </Text>
                )}
              </View>
              {scoreWord ? (
                <Text style={[theme.type.bodyStrong, styles.scoreWord, { color: scoreTint }]}>{scoreWord}</Text>
              ) : null}
            </View>
            <Text style={[theme.type.bodyStrong, styles.hintBeside, styles.farText, { color: homeGlassColors.text }]} numberOfLines={3}>
              {hintText}
            </Text>
          </View>
        ) : null}

        {phase === 'done' && summary ? (
          <View style={styles.readout}>
            {/* `frames` counts only the frames a body was actually measured
                in, so zero means the camera never saw anybody — a dead
                camera, a phone pointed at the ceiling, somebody out of
                frame the whole time. "Đúng động tác 0% thời gian" reads as
                a verdict on the customer, and it is the same mistake as
                cheering them on over a black rectangle, just the other way
                round (seen on the Android emulator, 2026-11-05). */}
            <Text style={[theme.type.display, styles.message, { color: homeGlassColors.text }]}>
              {summary.frames === 0
                ? t('trainSummaryNone')
                : t('trainSummaryGood', { percent: Math.round(summary.goodRatio * 100) })}
            </Text>
            {summary.frames > 0 ? (
              <Text style={[theme.type.bodyStrong, styles.hint, { color: scoreColour(summary.averageScore) }]}>
                {t('trainSummaryAverage', { score: summary.averageScore })}
              </Text>
            ) : null}
            {summary.frames > 0 && summary.worst ? (
              <Text style={[theme.type.body, styles.hint, { color: homeGlassColors.textMuted }]}>
                {t('trainSummaryWorst', { part: t(partOf(summary.worst)) })}
              </Text>
            ) : null}
          </View>
        ) : null}

        {/* The way back into the free challenge, once this session has
            been counted. */}
        {phase === 'done' && trialDayNumber && trialSaved ? (
          <Pressable
            onPress={() => router.back()}
            style={[styles.stackButton, styles.trialBack, { backgroundColor: homeGlassColors.tick, borderRadius: theme.radius.md }]}
          >
            <Icon name="check" size={18} color={homeGlassColors.text} />
            <OneLine style={[theme.type.button, { color: homeGlassColors.text }]}>{t('trainTrialBack')}</OneLine>
          </Pressable>
        ) : null}

        {/* One row, two buttons of the same size. The television used to be
            a line of grey text under a full-width button — easy to miss and
            small to hit, and the footer looked bottom-heavy on one side
            (owner, 2026-11-12). Bắt đầu is on the right, under the thumb.

            The television is offered before and after, never during:
            mid-session the customer is across the room, and the one thing
            they may need to hit is Dừng lại, which then has the whole row. */}
        <View style={styles.actions}>
          {phase === 'intro' || phase === 'done' ? (
            <Pressable
              onPress={() => setCastHelp(true)}
              style={[
                styles.pairButton,
                styles.outlined,
                { borderColor: homeGlassColors.hairline, borderRadius: theme.radius.md },
              ]}
            >
              <Icon name="tv" size={18} color={homeGlassColors.text} />
              <OneLine style={[theme.type.button, { color: homeGlassColors.text }]}>{t('trainCastCta')}</OneLine>
            </Pressable>
          ) : null}
          <Pressable
            onPress={phase === 'running' ? stop : begin}
            style={[styles.pairButton, { backgroundColor: homeGlassColors.tick, borderRadius: theme.radius.md }]}
          >
            <Icon name={phase === 'running' ? 'square' : 'play'} size={18} color={homeGlassColors.text} />
            <OneLine style={[theme.type.button, { color: homeGlassColors.text }]}>
              {phase === 'running' ? t('trainStop') : phase === 'done' ? t('trainAgain') : t('trainStart')}
            </OneLine>
          </Pressable>
        </View>
      </View>
      {/* Over the WHOLE screen, not just the camera pane: five short
          paragraphs do not fit in a pane with a specialist above it and a
          footer below, and `cameraPane` clips whatever overflows it — the
          close button would have been the part that vanished. Absolute
          either way, so opening it still moves nothing. */}
      {castHelp ? (
        <View style={[styles.cover, { backgroundColor: homeGlassColors.sky[4] }]}>
          <Icon name="tv" size={28} color={homeGlassColors.tick} />
          <OneLine style={[theme.type.h2, styles.message, { color: homeGlassColors.text }]}>{t('trainCastTitle')}</OneLine>
          <Text style={[theme.type.body, styles.message, styles.castSteps, { color: homeGlassColors.text }]}>
            {Platform.OS === 'ios' ? t('trainCastIos') : t('trainCastAndroid')}
          </Text>
          {/* Two paragraphs used to sit here: one restating that the
              television shows whatever the phone shows, one promising the
              picture never passes through a TheraHOME server. Both were
              reasoning from the conversation that produced this feature,
              not instructions — the owner called them out on the device
              (2026-11-11), and he was right. Somebody who opens this panel
              wants to know which button to press. */}
          <OneLine style={[theme.type.body, styles.message, { color: homeGlassColors.textMuted }]}>
            {t('trainTvAbout')}
          </OneLine>
          <Pressable
            onPress={() => {
              setTvNudge(0);
              setTvMode(true);
              setCastHelp(false);
            }}
            style={[styles.stackButton, { backgroundColor: homeGlassColors.tick, borderRadius: theme.radius.md }]}
          >
            <Icon name="tv" size={18} color={homeGlassColors.text} />
            <OneLine style={[theme.type.button, { color: homeGlassColors.text }]}>{t('trainTvCta')}</OneLine>
          </Pressable>
          <Pressable
            onPress={() => setCastHelp(false)}
            style={[
              styles.stackButton,
              styles.outlined,
              { borderColor: homeGlassColors.hairline, borderRadius: theme.radius.md },
            ]}
          >
            <OneLine style={[theme.type.button, { color: homeGlassColors.text }]}>{t('trainCastClose')}</OneLine>
          </Pressable>
        </View>
      ) : null}
    </ScreenContainer>
  );
}

/** A sentence that is ONE line, whatever the language and whatever the
 * width. The owner's complaint (2026-11-12) was single sentences set large
 * enough to spill a word or two onto a second line; the copy was shortened
 * to fit, and this is what keeps it fitting in English and Malay, on a
 * narrower phone, and at a larger system text size — it gives up a little
 * size before it gives up the line. */
function OneLine({ style, children }: { style: StyleProp<TextStyle>; children: ReactNode }) {
  return (
    <Text style={[styles.oneLine, style]} numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.7}>
      {children}
    </Text>
  );
}

/** What to do before pressing Bắt đầu, as four short lines instead of two
 * paragraphs: where the phone goes, what the camera must see, where "right"
 * starts, what the two sounds are. Shared by both layouts so they cannot
 * drift apart. */
function SetupLines({ side }: { side: boolean }) {
  const theme = useTheme();
  const { t } = useI18n();
  return (
    <>
      <OneLine style={[theme.type.h2, styles.message, styles.farText, { color: homeGlassColors.text }]}>
        {side ? t('trainSetupSide') : t('trainSetupFront')}
      </OneLine>
      <OneLine style={[theme.type.body, styles.message, { color: homeGlassColors.text }]}>
        {side ? t('trainSetupSideSub') : t('trainSetupFrontSub')}
      </OneLine>
      <View style={styles.setupGap} />
      <OneLine style={[theme.type.body, styles.message, { color: homeGlassColors.textMuted }]}>
        {t('trainScoreAbout')}
      </OneLine>
      <OneLine style={[theme.type.body, styles.message, { color: homeGlassColors.textMuted }]}>
        {t('trainSoundAbout')}
      </OneLine>
    </>
  );
}

/** The specialist's skeleton. Its own component so the reference pane does
 * not re-render when the customer's does — the two update at different
 * rates and for different reasons. */
function ReferenceOverlay({ points, only }: { points: PosePoint[]; only?: Set<string> }) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  return (
    <View
      style={StyleSheet.absoluteFill}
      pointerEvents="none"
      onLayout={(event) => {
        const { width, height } = event.nativeEvent.layout;
        setSize({ w: width, h: height });
      }}
    >
      <PoseSkeleton points={points} width={size.w} height={size.h} only={only} level="reference" />
    </View>
  );
}

function pointsFromSample(sample: TrackSample | null): PosePoint[] {
  if (!sample) return [];
  const points: PosePoint[] = [];
  for (const [key, value] of Object.entries(sample.p)) {
    if (!value) continue;
    // Track coordinates are normalized against the clip frame; the video,
    // thumbnail and overlay all use that same aspect ratio.
    points.push({ k: key as PosePoint['k'], x: value[0], y: value[1], c: value[2] });
  }
  return points;
}

function selectPreviewSample(track: ExerciseReference['track'] | null, only?: Set<string>): TrackSample | null {
  if (!track) return null;
  // The first video frame can have no detected joints. Choose the closest
  // early frame that actually draws a scored bone, then request its matching
  // thumbnail. This keeps preview image and keypoints in sync.
  let nearest: TrackSample | null = null;
  for (const sample of track.samples) {
    if (sample.t > 3_000) break;
    if (!POSE_EDGES.some(([from, to]) =>
      (!only || only.has(`${from}-${to}`)) &&
      (sample.p[from]?.[2] ?? 0) >= POSE_HIDDEN &&
      (sample.p[to]?.[2] ?? 0) >= POSE_HIDDEN,
    )) continue;
    if (!nearest || Math.abs(sample.t - PREVIEW_TIME_MS) < Math.abs(nearest.t - PREVIEW_TIME_MS)) {
      nearest = sample;
    }
  }
  return nearest ?? sampleAt(track, PREVIEW_TIME_MS);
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
  referencePane: { width: '100%', backgroundColor: '#000', overflow: 'hidden' },
  cameraPane: { flex: 1, overflow: 'hidden' },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  cover: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 24 },
  message: { textAlign: 'center' },
  tag: { position: 'absolute', left: 10, top: 10, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 999 },
  footer: { padding: 20, gap: 12 },
  readout: { alignItems: 'center', gap: 2 },
  // A fixed height, so the camera pane above it keeps the same shape for
  // the whole session however many lines of advice there are. It used to
  // breathe by a line at a time, which moved the picture the customer is
  // trying to hold a pose in front of.
  readoutRow: { flexDirection: 'row', alignItems: 'center', gap: 14, height: 84 },
  score: { minWidth: 112 },
  scoreLine: { flexDirection: 'row', alignItems: 'baseline', gap: 4 },
  scoreWord: { fontSize: 16, lineHeight: 20 },
  hint: { textAlign: 'center' },
  hintBeside: { flex: 1 },
  // Sizes, not a style choice: the distance.
  //
  // Every other screen in this app is read at arm's length. This one never
  // is — the camera cannot see a pair of shoulders and a pair of knees from
  // closer than about two and a half metres, which is where the reference
  // clips were measured from. At that range the type scale's 16pt advice is
  // a grey smudge and its 22pt countdown is a dot. Further still once the
  // screen is mirrored onto a television across the room, which is the
  // point of all four of these.
  farText: { fontSize: 20, lineHeight: 27 },
  countdownNumeral: { fontSize: 88, lineHeight: 96 },
  // 60/66 before the word sat under it; the row is 84 tall and does not grow.
  scoreNumeral: { fontSize: 56, lineHeight: 60 },
  scoreUnit: { fontSize: 18, lineHeight: 24 },
  // Television mode. Two halves of one row, so they are the same width by
  // construction rather than by arithmetic that a notch could spoil.
  tvRoot: { flex: 1, flexDirection: 'row' },
  tvHalf: { flex: 1, justifyContent: 'center' },
  tvCamera: { overflow: 'hidden' },
  tvClip: { width: '100%', backgroundColor: '#000', overflow: 'hidden' },
  tvTag: { paddingHorizontal: 14, paddingVertical: 6 },
  tvControls: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 14, paddingTop: 12 },
  tvScore: { position: 'absolute', right: 12, top: 10, flexDirection: 'row', alignItems: 'baseline', gap: 5, paddingHorizontal: 12, paddingVertical: 4 },
  // A strip in a corner of the camera half, about a tenth of its height.
  // The numeral is still the biggest type on that half after the countdown.
  tvScoreNumeral: { fontSize: 34, lineHeight: 40 },
  tvScoreWord: { marginLeft: 6 },
  tvHintBand: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingVertical: 10 },
  // Buttons. `pairButton` is one of two (or one alone) sharing a row: each
  // takes an equal share, so a pair is balanced by construction and a single
  // one fills the row. 52pt is a comfortable thumb target with the phone
  // lying on its side; Apple's floor is 44.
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
  trialBack: { marginHorizontal: 0 },
  oneLine: { flexShrink: 1 },
  setupGap: { height: 6 },
  privacy: { marginTop: 6 },
  castSteps: { marginBottom: 2 },
});
