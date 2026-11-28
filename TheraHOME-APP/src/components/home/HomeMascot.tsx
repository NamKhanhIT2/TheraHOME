import React from 'react';
import { router } from 'expo-router';
import { AssistantBubble } from '@/components/AssistantBubble';
import type { MascotCue, MascotMood } from './MascotFace';
import { useGlance } from './glanceStore';
import { useSession } from '@/hooks/useSession';
import { useIsStaff } from '@/hooks/useWebRoles';

export interface HomeMascotProps {
  cue: MascotCue | null;
  mood: MascotMood;
  /** Ignored when false: the mascot asks for itself, so the copies on
   * Roadmap, Store and Cộng đồng (which pass `false`) offer staff the
   * conversations list too, not only Home's. */
  isStaff: boolean;
}

/**
 * The mascot in Home's nav row, and the only subscriber to the glance store.
 *
 * It exists so that following the user's finger costs one small re-render
 * instead of re-rendering Home — see glanceStore.ts.
 */
export const HomeMascot = React.memo(function HomeMascot({ cue, mood, isStaff: isStaffProp }: HomeMascotProps) {
  const lookAt = useGlance();
  const isStaff = useIsStaff(useSession().session?.user.id) || isStaffProp;
  return (
    <AssistantBubble
      placement="inline"
      appearance="glass"
      lookAt={lookAt}
      cue={cue}
      mood={mood}
      isStaff={isStaff}
      onOpenAIChat={() => router.push('/chat/ai')}
      onOpenSupportChat={() => router.push(isStaff ? '/chat/admin-conversations' : '/chat/human')}
    />
  );
});
