import React from 'react';
import { Platform } from 'react-native';
import { Stack } from 'expo-router';

export const unstable_settings = {
  initialRouteName: 'login',
};

// Nested stacks do not inherit the root's screenOptions, so this repeats the
// Android/iOS transition match made in app/_layout.tsx — without it the
// questionnaire still bloomed in place on Android while every screen outside
// onboarding slid in from the right.
export default function OnboardingLayout() {
  return (
    <Stack
      screenOptions={{
        headerShown: false,
        animation: Platform.OS === 'android' ? 'slide_from_right' : 'default',
        // And it repeats the orientation lock, for the same reason. The root
        // Stack locks portrait because app.json now permits all four (one
        // screen, app/train/[dayId].tsx, needs landscape) — but orientation
        // is answered by the TOPMOST native screen, and these are nested
        // inside the root's, so they answered "default" and the login screen
        // turned over with the device. Seen in the simulator, 2026-11-11.
        orientation: 'portrait',
      }}
    >
      <Stack.Screen name="login" />
      <Stack.Screen name="create-account" />
      <Stack.Screen name="verify-code" />
      <Stack.Screen name="forgot-password" />
      <Stack.Screen name="questions" />
      <Stack.Screen name="consent" />
      <Stack.Screen name="country" />
      <Stack.Screen name="welcome" />
    </Stack>
  );
}
