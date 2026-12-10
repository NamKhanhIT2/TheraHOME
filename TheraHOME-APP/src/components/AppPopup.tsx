// The popup that greets a customer when they open the app (owner,
// 2026-12-10: "khi người dùng vào app là cứ thấy banner/popup ... quảng cáo
// hiện lên"). Written by staff in the console's Popup tab; the rules on who
// is due which one live in src/lib/appPopups.ts.
//
// How it behaves, and why:
//   - AT MOST ONE per launch, and only on Home, a moment after Home has
//     appeared — never over a screen the customer opened on purpose, never
//     two in a row. It waits while another popup of the tabs is up (the
//     reminder prompt, "Mời bạn bè") and while the update card is.
//   - A poster is shown only once its picture has downloaded, so nobody is
//     shown an empty frame; offline means no popup this launch.
//   - Remembered on the phone per account (useAppStore.appPopupsSeen) the
//     moment it opens, so killing the app with it on screen does not bring
//     it back on a "once" popup. A popup that repeats (daily, every launch)
//     carries "Không hiện lại", which silences that popup for good.
//   - One tap anywhere outside it, the X, or Android's back closes it.
//
// Looks: the same dark panel and scrim as the gift popup
// (StoreCampaignPopup.tsx), so the console's preview can share its tokens.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Linking, Modal, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { router, usePathname } from 'expo-router';
import * as WebBrowser from 'expo-web-browser';
import Reanimated from 'react-native-reanimated';
import { Image } from 'expo-image';
import { storeColors } from '@/theme';
import { useI18n } from '@/lib/i18n';
import { fadeUpEntering } from '@/lib/motion';
import { useMarket } from '@/hooks/useMarket';
import { recordAppPopupEvent, useAppPopups } from '@/hooks/useAppPopups';
import { useAppStore } from '@/store/useAppStore';
import { MUTED, pickAppPopup, screenRoute, seenKey, type AppPopup } from '@/lib/appPopups';
import { useUpdatePrompt } from '@/components/UpdateGate';
import { Icon } from '@/components/icons/Icon';
import { ScalePressable } from '@/components/motion/ScalePressable';
import { heroFont } from '@/components/home/glass';

/** How long Home has to have been on screen first: past its own entrance,
 * so the popup reads as a message and not as part of the screen loading. */
const SETTLE_MS = 1500;
/** Long enough for the Modal to finish leaving before a route is pushed. */
const LEAVE_MS = 380;

// Module scope, not state: one popup per launch of the JS, whatever remounts.
let shownThisLaunch = false;

function openScreen(popup: AppPopup) {
  const route = screenRoute(popup.linkTarget);
  if (route && route !== '/home') router.push(route);
}

/** Resolves once the browser is closed again (on iOS; Android returns as soon
 * as the custom tab is up, which is fine there). */
async function openUrl(url: string) {
  try {
    await WebBrowser.openBrowserAsync(url);
  } catch {
    await Linking.openURL(url).catch(() => undefined);
  }
}

export function AppPopupHost({
  userId,
  activated,
  blocked,
}: {
  userId: string | undefined;
  /** Has at least one roadmap; null while that is still loading. */
  activated: boolean | null;
  /** Another popup of the tabs is up or about to be. */
  blocked: boolean;
}) {
  const pathname = usePathname();
  const market = useMarket();
  const seen = useAppStore((s) => s.appPopupsSeen);
  const markSeen = useAppStore((s) => s.markAppPopupSeen);
  const updatePrompt = useUpdatePrompt();
  const { data: popups } = useAppPopups(!!userId);
  const [shown, setShown] = useState<AppPopup | null>(null);
  const [visible, setVisible] = useState(false);
  const [browsing, setBrowsing] = useState(false);
  const leaving = useRef<ReturnType<typeof setTimeout> | null>(null);

  const ready = !!userId && pathname === '/home' && !blocked && !updatePrompt.visible && !shownThisLaunch && !shown;
  const candidate = useMemo(
    () =>
      ready && userId && popups?.length
        ? pickAppPopup(popups, { userId, market, activated, seen, now: new Date() })
        : null,
    [ready, userId, popups, market, activated, seen],
  );

  useEffect(() => {
    if (!candidate || !userId) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      void (async () => {
        if (candidate.imageUrl) {
          const loaded = await Image.prefetch(candidate.imageUrl).catch(() => false);
          // A card still reads without its picture; a poster is nothing else.
          if (!loaded && candidate.layout === 'image') return;
        }
        if (cancelled || shownThisLaunch) return;
        shownThisLaunch = true;
        markSeen(seenKey(userId, candidate.id), new Date().toISOString());
        recordAppPopupEvent(candidate.id, 'view');
        setShown(candidate);
        setVisible(true);
      })();
    }, SETTLE_MS);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
    // Keyed on the popup's id: `candidate` is a new object on every render
    // that touches `seen`, and restarting the wait for that would never end.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [candidate?.id, userId]);

  useEffect(() => () => {
    if (leaving.current) clearTimeout(leaving.current);
  }, []);

  if (!shown) return null;

  function close(then?: () => void) {
    setVisible(false);
    if (then) leaving.current = setTimeout(then, LEAVE_MS);
  }

  async function browse(url: string) {
    // The Modal stays presented (only its content goes) until the browser is
    // closed again. Dismissing it first and presenting the browser a few
    // hundred ms later lost the browser on iOS: UIKit picked the
    // half-dismissed modal as the presenter and logged "whose view is not in
    // the window hierarchy". Same rule as ExternalLinkModal.tsx.
    setBrowsing(true);
    await openUrl(url);
    setVisible(false);
    setBrowsing(false);
  }

  return (
    <AppPopupView
      popup={shown}
      visible={visible}
      browsing={browsing}
      onClose={() => close()}
      onOpen={() => {
        recordAppPopupEvent(shown.id, 'click');
        if (shown.linkKind === 'url' && shown.linkTarget) void browse(shown.linkTarget);
        else close(() => openScreen(shown));
      }}
      onMute={() => {
        if (userId) markSeen(seenKey(userId, shown.id), MUTED);
        close();
      }}
    />
  );
}

export function AppPopupView({
  popup,
  visible,
  browsing = false,
  onClose,
  onOpen,
  onMute,
}: {
  popup: AppPopup;
  visible: boolean;
  /** The link's browser is up on top: keep the Modal, drop its content. */
  browsing?: boolean;
  onClose: () => void;
  /** Follow the popup's link (only offered when it has one). */
  onOpen: () => void;
  /** "Không hiện lại" — offered on popups that repeat. */
  onMute: () => void;
}) {
  const { t } = useI18n();
  const window = useWindowDimensions();
  const hasLink = popup.linkKind !== 'none' && (popup.linkKind === 'url' || !!screenRoute(popup.linkTarget));
  const canMute = popup.frequency !== 'once';
  const aspect = popup.imageAspect ?? 0.8;

  return (
    <Modal visible={visible} transparent animationType="fade" statusBarTranslucent onRequestClose={onClose}>
      {browsing ? null : (
        <View style={styles.root}>
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={t('close')}
            style={[StyleSheet.absoluteFill, { backgroundColor: storeColors.campaignScrim }]}
            onPress={onClose}
          />
          {popup.layout === 'image' && popup.imageUrl ? (
            <PosterLayout
              popup={popup}
              aspect={aspect}
              hasLink={hasLink}
              canMute={canMute}
              windowWidth={window.width}
              windowHeight={window.height}
              onOpen={onOpen}
              onClose={onClose}
              onMute={onMute}
            />
          ) : (
            <CardLayout
              popup={popup}
              aspect={aspect}
              hasLink={hasLink}
              canMute={canMute}
              windowWidth={window.width}
              windowHeight={window.height}
              onOpen={onOpen}
              onClose={onClose}
              onMute={onMute}
            />
          )}
        </View>
      )}
    </Modal>
  );
}

interface LayoutProps {
  popup: AppPopup;
  aspect: number;
  hasLink: boolean;
  canMute: boolean;
  windowWidth: number;
  windowHeight: number;
  onOpen: () => void;
  onClose: () => void;
  onMute: () => void;
}

/** The picture alone, as large as the phone allows; tapping it follows the
 * link. The X sits under it, where a thumb finds it without reaching. */
function PosterLayout({ popup, aspect, hasLink, canMute, windowWidth, windowHeight, onOpen, onClose, onMute }: LayoutProps) {
  const { t } = useI18n();
  // At most 360 wide and 62% of the screen tall, at the picture's own
  // proportions — a tall poster on a short phone shrinks, it is not cropped.
  let width = Math.min(windowWidth - 56, 360);
  let height = width / aspect;
  const maxHeight = windowHeight * 0.62;
  if (height > maxHeight) {
    height = maxHeight;
    width = height * aspect;
  }
  return (
    <Reanimated.View entering={fadeUpEntering(40, 18, 300)} style={styles.posterColumn}>
      <Pressable
        accessibilityRole={hasLink ? 'link' : 'image'}
        accessibilityLabel={popup.title ?? undefined}
        disabled={!hasLink}
        onPress={onOpen}
      >
        <Image
          source={{ uri: popup.imageUrl! }}
          contentFit="cover"
          transition={120}
          style={{ width, height, borderRadius: 20 }}
        />
      </Pressable>
      <ScalePressable
        accessibilityRole="button"
        accessibilityLabel={t('close')}
        hitSlop={10}
        onPress={onClose}
        style={[styles.posterClose, { backgroundColor: storeColors.campaignChip, borderColor: storeColors.panelMuted }]}
      >
        <Icon name="x" size={20} color={storeColors.panelText} strokeWidth={2.4} />
      </ScalePressable>
      {canMute ? (
        // A solid chip, not bare text: under a poster this lands on whatever
        // Home shows through the scrim. Bare text ran straight into the
        // greeting line there, and a see-through chip still let it read through.
        <Pressable
          accessibilityRole="button"
          hitSlop={8}
          onPress={onMute}
          style={[styles.muteChip, { backgroundColor: storeColors.panel, borderColor: storeColors.panelTrack }]}
        >
          <Text style={[styles.muteText, { color: storeColors.panelText }]}>{t('appPopupMute')}</Text>
        </Pressable>
      ) : null}
    </Reanimated.View>
  );
}

/** Picture (optional), title, text, one button. */
function CardLayout({ popup, aspect, hasLink, canMute, windowWidth, windowHeight, onOpen, onClose, onMute }: LayoutProps) {
  const { t } = useI18n();
  const width = Math.min(windowWidth - 40, 380);
  const photoHeight = popup.imageUrl ? Math.round(Math.min(width / aspect, windowHeight * 0.3)) : 0;
  return (
    <Reanimated.View
      entering={fadeUpEntering(40, 18, 300)}
      style={[styles.card, { width, backgroundColor: storeColors.panel }]}
    >
      {popup.imageUrl ? (
        <Image source={{ uri: popup.imageUrl }} contentFit="cover" transition={120} style={{ width, height: photoHeight }} />
      ) : null}
      <ScalePressable
        accessibilityRole="button"
        accessibilityLabel={t('close')}
        hitSlop={10}
        onPress={onClose}
        style={[styles.cardClose, { backgroundColor: storeColors.campaignChip }]}
      >
        <Icon name="x" size={18} color={storeColors.panelText} strokeWidth={2.4} />
      </ScalePressable>
      <View style={[styles.cardBody, popup.imageUrl ? null : styles.cardBodyNoPhoto]}>
        <Text
          style={[styles.title, heroFont('700'), { color: storeColors.panelText }, popup.imageUrl ? null : styles.titleNoPhoto]}
          numberOfLines={2}
        >
          {popup.title}
        </Text>
        {popup.body ? (
          <Text style={[styles.copy, { color: storeColors.panelMuted }]} numberOfLines={5}>
            {popup.body}
          </Text>
        ) : null}
        <ScalePressable
          accessibilityRole="button"
          onPress={hasLink ? onOpen : onClose}
          style={[styles.cta, { backgroundColor: storeColors.panelAction }]}
        >
          <Text style={[styles.ctaText, { color: storeColors.actionText }]} numberOfLines={1}>
            {popup.ctaLabel || t('appPopupOk')}
          </Text>
        </ScalePressable>
        {canMute ? (
          <Pressable accessibilityRole="button" hitSlop={8} onPress={onMute} style={styles.mute}>
            <Text style={[styles.muteText, { color: storeColors.panelMuted }]}>{t('appPopupMute')}</Text>
          </Pressable>
        ) : null}
      </View>
    </Reanimated.View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 20 },

  posterColumn: { alignItems: 'center' },
  posterClose: {
    width: 40,
    height: 40,
    borderRadius: 20,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 18,
  },

  card: { borderRadius: 28, overflow: 'hidden' },
  cardClose: { position: 'absolute', right: 12, top: 12, width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
  cardBody: { paddingHorizontal: 20, paddingTop: 18, paddingBottom: 18 },
  cardBodyNoPhoto: { paddingTop: 24 },
  title: { fontSize: 22, lineHeight: 28 },
  // No picture: leave the X its own corner instead of running the title
  // under it.
  titleNoPhoto: { marginRight: 36 },
  copy: { fontSize: 15, lineHeight: 21, marginTop: 8 },
  cta: { height: 50, borderRadius: 25, alignItems: 'center', justifyContent: 'center', marginTop: 18, paddingHorizontal: 16 },
  ctaText: { fontSize: 16, fontWeight: '700' },

  mute: { alignSelf: 'center', marginTop: 12, paddingVertical: 4 },
  muteChip: {
    alignSelf: 'center',
    marginTop: 12,
    paddingVertical: 7,
    paddingHorizontal: 14,
    borderRadius: 16,
    borderWidth: StyleSheet.hairlineWidth,
  },
  muteText: { fontSize: 13, fontWeight: '600' },
});
