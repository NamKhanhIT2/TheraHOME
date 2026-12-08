import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Image, KeyboardAvoidingView, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import * as ImagePicker from 'expo-image-picker';
import { router } from 'expo-router';
import { homeGlassColors, useTheme } from '@/theme';
import { useSession } from '@/hooks/useSession';
import { requestAIVoiceTurn, useChatThread, useChatMessages, useAISuggestedReplies, type ChatMessageRow } from '@/hooks/useChat';
import { useChatOutbox } from '@/hooks/useChatOutbox';
import { ScreenContainer } from '@/components/ui/ScreenContainer';
import { Icon } from '@/components/icons/Icon';
import { Button } from '@/components/ui/Button';
import { ChatMessageBubble } from '@/components/chat/ChatMessageBubble';
import { ChatComposer, type ChatComposerHandle } from '@/components/chat/ChatComposer';
import { ChatOfflineBanner } from '@/components/chat/ChatOfflineBanner';
import { resetChatChannelStatus } from '@/lib/chatConnection';
import { useAppStore } from '@/store/useAppStore';
import { useI18n } from '@/lib/i18n';
import { CHAT_FOLLOW_NEW_MESSAGES } from '@/lib/chatListProps';
import { ChatMediaViewer } from '@/components/ChatMediaViewer';
import { AI_ACTIONS_VERSION, parseAiActions, quickScreenCommand } from '@/lib/aiActions';
import { VoiceStage } from '@/components/chat/VoiceStage';
import { useAiActions } from '@/hooks/useAiActions';
import { useVoiceInput, type VoiceInputProblem } from '@/lib/voice';

// Localized at render — see t('aiGreeting').
const AI_ASSISTANT_IMAGE = require('../../assets/ai-assistant.png');

export default function AIChatScreen() {
  const theme = useTheme();
  const { t } = useI18n();
  const { session } = useSession();
  const userId = session?.user.id;
  // App Review: chat content is processed by a third-party AI service, so
  // the user must be told what is sent and agree before first use. The
  // flag is persisted — the notice shows exactly once.
  const aiConsentAccepted = useAppStore((state) => state.aiConsentV2Accepted);
  const acceptAiConsent = useAppStore((state) => state.acceptAiConsent);

  const threadQuery = useChatThread('ai', userId);
  const threadId = threadQuery.data;
  const messagesQuery = useChatMessages(threadId);
  const messages = useMemo(() => messagesQuery.data?.pages.flatMap((page) => page.messages) ?? [], [messagesQuery.data]);
  const language = useAppStore((state) => state.language);
  const runActions = useAiActions(userId);
  const outbox = useChatOutbox(threadId, userId, 'ai', 'user', {
    actionsVersion: AI_ACTIONS_VERSION,
    onReply: (reply, info) => {
      void runActions(parseAiActions(reply.actions), { navigate: !info.screenGone });
    },
  });
  const items = useMemo(() => [...outbox.rows, ...messages], [outbox.rows, messages]);
  const suggestions = useAISuggestedReplies().data ?? [];

  const [text, setText] = useState('');
  // A photo for the assistant to look at (the device, an app screen, where a
  // pad goes). Pictures only: the model reads images, not video.
  const [attachment, setAttachment] = useState<ImagePicker.ImagePickerAsset | null>(null);
  const [viewer, setViewer] = useState<string | null>(null);
  const composerRef = useRef<ChatComposerHandle>(null);
  const listRef = useRef<FlatList<ChatMessageRow>>(null);
  const latestOwnId = messages.find((message) => message.senderType === 'user' && !message.deletedAt)?.id;

  useEffect(() => resetChatChannelStatus, []);

  // "Chưa nghe rõ" in the header's second line for a few seconds. Not an
  // alert: saying nothing after tapping the mic is not an error worth a
  // dialog.
  const [voiceHint, setVoiceHint] = useState<'voiceNotHeard' | 'voiceTurnFailed' | null>(null);
  useEffect(() => {
    if (!voiceHint) return;
    const timer = setTimeout(() => setVoiceHint(null), 4000);
    return () => clearTimeout(timer);
  }, [voiceHint]);

  function onVoiceProblem(problem: VoiceInputProblem) {
    if (problem === 'no-speech') return setVoiceHint('voiceNotHeard');
    if (problem === 'permission') {
      return Alert.alert(t('voicePermissionTitle'), t('voicePermissionBody'), [
        { text: t('cancel'), style: 'cancel' },
        { text: t('openSettings'), onPress: () => void Linking.openSettings() },
      ]);
    }
    Alert.alert(t('voiceUnavailableTitle'), t(problem === 'unavailable' ? 'voiceUnavailable' : 'voiceFailed'));
  }

  const queryClient = useQueryClient();
  // What was just said, while the assistant works out what to do with it
  // (VoiceStage's second phase). Null the rest of the time.
  const [thinking, setThinking] = useState<string | null>(null);
  // Bumped by every spoken turn and by the stage's X, so an answer that
  // arrives for a turn the customer has walked away from is recognised.
  const voiceRun = useRef(0);
  const screenGone = useRef(false);
  useEffect(() => {
    screenGone.current = false;
    return () => {
      screenGone.current = true;
    };
  }, []);

  /**
   * A spoken turn. Acted on as it was heard — making the customer review a
   * transcript and press send would put the keyboard's two steps back into
   * the one thing that is supposed to need neither.
   *
   * A COMMAND leaves nothing in the chat (owner, 2026-12-04): a plain "mở
   * cộng đồng" is recognised here and opens at once; anything else goes to
   * the assistant unstored, and the function stores it only if it turns out
   * to be a question (see `requestAIVoiceTurn`).
   */
  async function onHeard(heard: string) {
    const quick = quickScreenCommand(heard);
    if (quick) return void runActions([quick], { navigate: true, immediate: true });
    // The thread is still loading: keep the words rather than drop them.
    if (!threadId) {
      setText(heard);
      return setVoiceHint('voiceTurnFailed');
    }
    const run = ++voiceRun.current;
    setThinking(heard);
    try {
      const reply = await requestAIVoiceTurn(threadId, heard, AI_ACTIONS_VERSION);
      // A question is in the thread now, whoever is still watching.
      if (reply.stored) await queryClient.invalidateQueries({ queryKey: ['chat_messages', threadId] });
      // The X while it was thinking withdraws the turn: nothing is carried
      // out. Nothing is read aloud either way — a command is answered by
      // being done, a question by its answer in the thread (owner,
      // 2026-12-04: no reply voice). A command the app could not carry out
      // still gets `runActions`' own alert.
      if (run !== voiceRun.current) return;
      void runActions(parseAiActions(reply.actions), { navigate: !screenGone.current, immediate: !reply.stored });
    } catch {
      if (run !== voiceRun.current || screenGone.current) return;
      // Nothing was stored, so nothing is lost: the words go to the composer,
      // one tap from being sent the ordinary way.
      setText(heard);
      setVoiceHint('voiceTurnFailed');
    } finally {
      if (run === voiceRun.current) setThinking(null);
    }
  }

  const voice = useVoiceInput({
    language,
    onHeard: (heard) => void onHeard(heard),
    onProblem: onVoiceProblem,
  });
  const voiceEnabled = voice.available && aiConsentAccepted;

  /** Queues and returns. The assistant may still be composing an answer to
   * the previous question — that is no reason to refuse this one. */
  function send(value?: string, options?: { viaVoice?: boolean }) {
    const body = (value ?? text).trim();
    // A suggestion chip sends its own text and never the picked photo.
    const selected = value === undefined ? attachment : null;
    if ((!body && !selected) || !threadId || !userId) return;
    if (value === undefined) {
      setText('');
      setAttachment(null);
    }
    composerRef.current?.closeEmojis();
    requestAnimationFrame(() => listRef.current?.scrollToOffset({ offset: 0, animated: true }));
    outbox.send(
      {
        body,
        ...(selected
          ? {
              attachmentLocalUri: selected.uri,
              attachmentKind: 'image' as const,
              attachmentMimeType: selected.mimeType,
              attachmentWidth: selected.width,
              attachmentHeight: selected.height,
            }
          : {}),
      },
      { viaVoice: options?.viaVoice },
    );
  }


  async function pickPhoto() {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) return Alert.alert(t('photoPermissionTitle'), t('chatPhotoPermissionBody'));
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], quality: 0.82 });
    if (!result.canceled) setAttachment(result.assets[0]);
  }

  const loading = threadQuery.isPending || messagesQuery.isPending;

  function renderMessage({ item: message, index }: { item: ChatMessageRow; index: number }) {
    const newerMessage = index > 0 ? items[index - 1] : null;
    const olderMessage = index < items.length - 1 ? items[index + 1] : null;
    return (
      <ChatMessageBubble
        tone="glass"
        message={message}
        own={message.senderType === 'user'}
        showStatus={message.id === latestOwnId}
        joinsNewer={newerMessage?.senderType === message.senderType}
        joinsOlder={olderMessage?.senderType === message.senderType}
        onOpenMedia={(uri) => setViewer(uri)}
        onRetry={outbox.retry}
      />
    );
  }

  const greeting = (
    <View style={[styles.greeting, { backgroundColor: homeGlassColors.surfaceRaised }]}>
      <Text style={[theme.type.body, { color: homeGlassColors.text }]}>{t('aiGreeting')}</Text>
    </View>
  );

  return (
    <ScreenContainer tone="glass">
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <View style={[styles.header, { borderBottomColor: homeGlassColors.hairline }]}>
          {/* Same 42pt disc the shared BackBar uses. This header is custom
              (avatar + two-line title), so it cannot BE a BackBar — but a
              bare chevron here was the only back button in the app that
              looked different and answered nothing when pressed. */}
          <Pressable
            accessibilityRole="button"
            onPress={() => {
              // Opened from a link while the app was closed, the chat is the
              // only screen in the stack and `router.back()` does nothing —
              // the back button looked dead (owner, 2026-12-04; same trap as
              // the day screen).
              if (router.canGoBack()) router.back();
              else router.replace('/home');
            }}
            hitSlop={12}
            style={({ pressed }) => [styles.backBtn, pressed ? { opacity: 0.55 } : null]}
          >
            <Icon name="chevron-left" size={23} color={homeGlassColors.text} strokeWidth={2.2} />
          </Pressable>
          <Image source={AI_ASSISTANT_IMAGE} style={styles.avatar} resizeMode="cover" />
          <View style={styles.headerText}>
            <Text style={[theme.type.bodyStrong, { color: homeGlassColors.text, fontFamily: theme.fontFamily.bold }]}>
              {t('aiAssistant')}
            </Text>
            <Text numberOfLines={1} style={[theme.type.captionSm, { color: homeGlassColors.textFaint }]}>
              {voice.listening ? t('voiceListening') : outbox.aiReplying ? t('aiTyping') : voiceHint ? t(voiceHint) : t('aiInstantNoDoctor')}
            </Text>
          </View>
        </View>

        {aiConsentAccepted ? <ChatOfflineBanner /> : null}

        {!aiConsentAccepted ? (
          <View style={styles.consentBox}>
            <View style={[styles.consentCard, { borderWidth: 1, borderColor: homeGlassColors.hairline, backgroundColor: homeGlassColors.surface, borderRadius: theme.radius.lg }]}>
              <View style={[styles.consentIcon, { backgroundColor: homeGlassColors.hairline }]}>
                <Icon name="shield-check" size={24} color={homeGlassColors.tick} />
              </View>
              <Text style={[theme.type.h2, { color: homeGlassColors.text, textAlign: 'center' }]}>{t('aiConsentTitle')}</Text>
              <Text style={[theme.type.caption, { color: homeGlassColors.textMuted, lineHeight: 20, marginTop: 8 }]}>
                {t('aiConsentBody')}
              </Text>
              <Pressable onPress={() => router.push({ pathname: '/profile/legal/[doc]', params: { doc: 'privacy' } })} hitSlop={6}>
                <Text style={[theme.type.caption, { color: homeGlassColors.tick, marginTop: 10, fontFamily: theme.fontFamily.semiBold }]}>
                  {t('viewPrivacy')}
                </Text>
              </Pressable>
              <Button tone="glass" style={{ width: '100%', marginTop: 16 }} onPress={acceptAiConsent}>
                {t('aiConsentAgree')}
              </Button>
            </View>
          </View>
        ) : loading ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator color={homeGlassColors.tick} />
          </View>
        ) : (
          <FlatList
            ref={listRef}
            inverted
            data={items}
            keyExtractor={(item) => item.id}
            renderItem={renderMessage}
            contentContainerStyle={styles.body}
            keyboardDismissMode="interactive"
            keyboardShouldPersistTaps="handled"
            maintainVisibleContentPosition={CHAT_FOLLOW_NEW_MESSAGES}
            onTouchStart={() => composerRef.current?.closeEmojis()}
            onScrollBeginDrag={() => composerRef.current?.closeEmojis()}
            onEndReached={() => {
              if (messagesQuery.hasNextPage && !messagesQuery.isFetchingNextPage) void messagesQuery.fetchNextPage();
            }}
            onEndReachedThreshold={0.2}
            ListHeaderComponent={
              outbox.aiReplying ? (
                <View style={[styles.typing, { backgroundColor: homeGlassColors.surfaceRaised }]}>
                  {[0, 1, 2].map((i) => (
                    <View key={i} style={[styles.typingDot, { backgroundColor: homeGlassColors.textFaint }]} />
                  ))}
                  <Text style={[theme.type.captionSm, { color: homeGlassColors.textFaint }]}>{t('aiTyping')}</Text>
                </View>
              ) : outbox.aiFailed ? (
                <Pressable onPress={() => void outbox.retryAIReply()} style={[styles.typing, { backgroundColor: homeGlassColors.surfaceRaised }]}>
                  <Text style={[theme.type.captionSm, { color: homeGlassColors.dotMissed }]}>{t('aiReplyFailed')}</Text>
                  <Icon name="refresh-cw" size={12} color={homeGlassColors.dotMissed} />
                  <Text style={[theme.type.captionSm, { color: homeGlassColors.dotMissed, fontFamily: theme.fontFamily.semiBold }]}>{t('retry')}</Text>
                </Pressable>
              ) : null
            }
            ListFooterComponent={
              messagesQuery.isFetchingNextPage ? (
                <ActivityIndicator color={homeGlassColors.tick} style={{ marginVertical: 8 }} />
              ) : !messagesQuery.hasNextPage && items.length > 0 ? (
                greeting
              ) : null
            }
            ListEmptyComponent={
              <View style={{ gap: 10 }}>
                {greeting}
                <View style={styles.suggestions}>
                  {suggestions.map((s) => (
                    <Pressable
                      key={s.id}
                      onPress={() => send(s.text)}
                      style={[styles.suggestionChip, { borderColor: homeGlassColors.hairline, backgroundColor: homeGlassColors.surface }]}
                    >
                      <Text style={[theme.type.captionSm, { color: homeGlassColors.tick }]}>{s.text}</Text>
                    </Pressable>
                  ))}
                </View>
              </View>
            }
          />
        )}

        {aiConsentAccepted ? (
          <>
            <Pressable onPress={() => router.push('/chat/human')} style={styles.escalateBtn}>
              <Text style={[theme.type.captionSm, { color: homeGlassColors.textMuted, textDecorationLine: 'underline' }]}>
                {t('aiNeedHuman')}
              </Text>
            </Pressable>
            <ChatComposer
              tone="glass"
              ref={composerRef}
              value={text}
              onChangeValue={setText}
              onSend={() => send()}
              voice={voiceEnabled ? { listening: voice.listening, onStart: () => void voice.start(), onStop: voice.stop } : undefined}
              placeholder={t('aiInputPlaceholder')}
              attachment={attachment ? { uri: attachment.uri, kind: 'image' } : null}
              onPickMedia={() => void pickPhoto()}
              onRemoveAttachment={() => setAttachment(null)}
            />
          </>
        ) : null}
        {viewer ? <ChatMediaViewer uri={viewer} kind="image" onClose={() => setViewer(null)} /> : null}
      </KeyboardAvoidingView>
      {voice.listening || thinking !== null ? (
        <VoiceStage
          phase={voice.listening ? 'listening' : 'thinking'}
          transcript={voice.listening ? voice.transcript : thinking ?? ''}
          level={voice.level}
          onDone={voice.stop}
          onCancel={() => {
            if (voice.listening) return voice.cancel();
            voiceRun.current += 1;
            setThinking(null);
          }}
        />
      ) : null}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  consentBox: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  consentCard: {
    alignItems: 'center',
    padding: 22,
  },
  consentIcon: {
    width: 52,
    height: 52,
    borderRadius: 26,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 12,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 20,
    paddingBottom: 12,
    paddingTop: 4,
    borderBottomWidth: 1,
  },
  backBtn: {
    width: 42,
    height: 42,
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    backgroundColor: homeGlassColors.surfaceRaised,
  },
  avatar: {
    width: 36,
    height: 36,
    borderRadius: 18,
  },
  headerText: {
    flex: 1,
    minWidth: 0,
  },
  loadingBox: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: {
    paddingHorizontal: 12,
    paddingVertical: 14,
    gap: 2,
    flexGrow: 1,
    // 'flex-end' on an inverted list is the visual TOP — see human.tsx.
    justifyContent: 'flex-end',
  },
  greeting: {
    alignSelf: 'flex-start',
    maxWidth: '82%',
    borderRadius: 18,
    paddingVertical: 9,
    paddingHorizontal: 13,
    marginTop: 6,
  },
  typing: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    borderRadius: 18,
    paddingVertical: 9,
    paddingHorizontal: 13,
    marginBottom: 6,
  },
  typingDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    opacity: 0.5,
  },
  suggestions: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  suggestionChip: {
    borderWidth: 1,
    borderRadius: 999,
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  escalateBtn: {
    alignSelf: 'center',
    paddingVertical: 8,
  },
});
