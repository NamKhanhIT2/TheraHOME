// The face of the specialist side of a call, wherever the customer sees it:
// ringing, on the call screen, in the minimised bar. It replaced a headphones
// icon on 2026-12-06 — a visit call is with a person, and Messenger shows the
// person. The same picture heads the customer's support chat.
import React from 'react';
import { Image, StyleSheet } from 'react-native';

const SPECIALIST_IMAGE = require('../../../assets/therahome-specialist.png');

export function SpecialistAvatar({ size }: { size: number }) {
  return <Image source={SPECIALIST_IMAGE} resizeMode="cover" style={[styles.image, { width: size, height: size }]} />;
}

const styles = StyleSheet.create({
  image: { borderRadius: 999 },
});
