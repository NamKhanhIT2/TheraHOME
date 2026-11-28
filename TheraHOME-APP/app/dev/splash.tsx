import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useLocalSearchParams } from 'expo-router';
import { AppSplashScreen } from '@/components/onboarding/AppSplashScreen';
import { splashColors } from '@/theme';

/**
 * Replays the cold-launch splash on demand — `therahome://dev/splash`.
 *
 * The real thing plays once per install and then only in its short cut, so
 * without this the only way to see the long piece again is to delete the app.
 */
export default function SplashPreviewScreen() {
  const insets = useSafeAreaInsets();
  const params = useLocalSearchParams<{ at?: string; replay?: string; cut?: string; capture?: string }>();
  const [cut, setCut] = useState<'cinematic' | 'brief'>('cinematic');
  const [run, setRun] = useState(0);
  const [done, setDone] = useState(false);
  const [ignoreSeek, setIgnoreSeek] = useState(false);
  // Expo Router keeps this screen mounted when the same deep link is opened
  // again. A fresh replay id must reset a prior button choice or seek state.
  useEffect(() => {
    setIgnoreSeek(false);
    setCut(params.cut === 'brief' ? 'brief' : 'cinematic');
    setDone(false);
  }, [params.replay, params.cut]);
  const requestedAt = Number(params.at);
  const previewAtMs = !ignoreSeek && params.at !== undefined && Number.isFinite(requestedAt)
    ? Math.max(0, requestedAt)
    : undefined;
  const activeCut = !ignoreSeek && params.cut === 'brief' ? 'brief' : cut;
  const capture = params.capture === '1';

  const play = (next: 'cinematic' | 'brief') => {
    setIgnoreSeek(true);
    setCut(next);
    setDone(false);
    setRun((n) => n + 1);
  };

  return (
    <View style={styles.container}>
      <AppSplashScreen
        key={`${activeCut}-${run}-${params.replay ?? ''}-${previewAtMs ?? 'play'}`}
        force={activeCut}
        previewAtMs={previewAtMs}
        onFinished={() => setDone(true)}
      />
      {!capture ? <View style={[styles.bar, { bottom: insets.bottom + 24 }]} pointerEvents="box-none">
        <Pressable style={styles.button} onPress={() => play('cinematic')}>
          <Text style={styles.label}>Bản đầy đủ</Text>
        </Pressable>
        <Pressable style={styles.button} onPress={() => play('brief')}>
          <Text style={styles.label}>Bản rút gọn</Text>
        </Pressable>
      </View> : null}
      {!capture && (done || previewAtMs !== undefined) ? (
        <Text style={[styles.done, { bottom: insets.bottom + 76 }]}>
          {previewAtMs !== undefined ? `${(previewAtMs / 1000).toFixed(3)} s` : 'xong'}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: splashColors.field },
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    flexDirection: 'row',
    justifyContent: 'center',
    gap: 12,
  },
  button: {
    backgroundColor: splashColors.brand,
    borderRadius: 999,
    paddingHorizontal: 22,
    paddingVertical: 12,
  },
  label: { color: splashColors.field, fontFamily: 'Inter_600SemiBold', fontSize: 14 },
  done: {
    position: 'absolute',
    left: 0,
    right: 0,
    textAlign: 'center',
    color: splashColors.tagline,
    fontFamily: 'Inter_400Regular',
    fontSize: 13,
  },
});
