import React, {useEffect, useState} from 'react';
import {Modal, Pressable, StyleSheet, View} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {BlurView} from 'expo-blur';
import {LinearGradient} from 'expo-linear-gradient';
import Animated, {FadeIn, FadeOut, ZoomIn} from 'react-native-reanimated';

import Text from './Text';

export type RdFeedbackKind = 'success' | 'warning' | 'error';

export interface RdFeedbackState {
  kind: RdFeedbackKind;
  title: string;
  message: string;
  details?: string[];
  actionLabel?: string;
  onAction?: () => void;
}

interface RdFeedbackModalProps {
  feedback: RdFeedbackState | null;
  onClose: () => void;
}

const appearance: Record<
  RdFeedbackKind,
  {icon: React.ComponentProps<typeof Ionicons>['name']; accent: string; colors: [string, string]}
> = {
  success: {
    icon: 'checkmark-circle',
    accent: '#54E3B3',
    colors: ['rgba(9, 75, 68, 0.95)', 'rgba(20, 54, 100, 0.90)'],
  },
  warning: {
    icon: 'alert-circle',
    accent: '#FFD166',
    colors: ['rgba(105, 69, 9, 0.96)', 'rgba(68, 46, 92, 0.90)'],
  },
  error: {
    icon: 'close-circle',
    accent: '#FF8C9B',
    colors: ['rgba(114, 29, 52, 0.96)', 'rgba(49, 39, 100, 0.90)'],
  },
};

const RdFeedbackModal = ({feedback, onClose}: RdFeedbackModalProps) => {
  const [mounted, setMounted] = useState(Boolean(feedback));

  useEffect(() => {
    if (feedback) {
      setMounted(true);
      return;
    }

    const timeout = setTimeout(() => setMounted(false), 180);
    return () => clearTimeout(timeout);
  }, [feedback]);

  if (!mounted) return null;

  const item = feedback ? appearance[feedback.kind] : appearance.warning;
  const close = () => {
    if (feedback?.onAction) {
      feedback.onAction();
    }
    onClose();
  };

  return (
    <Modal visible transparent statusBarTranslucent animationType="none" onRequestClose={onClose}>
      {feedback ? (
        <Animated.View
          entering={FadeIn.duration(180)}
          exiting={FadeOut.duration(180)}
          style={styles.overlay}>
          <Pressable style={styles.backdrop} onPress={onClose} />
          <Animated.View entering={ZoomIn.duration(220)} style={styles.shell}>
            <BlurView intensity={34} tint="dark" style={styles.card}>
              <LinearGradient colors={item.colors} style={styles.gradient}>
                <View style={[styles.icon, {borderColor: item.accent}]}>
                  <Ionicons name={item.icon} size={34} color={item.accent} />
                </View>
                <Text h4 semibold style={styles.title}>
                  {feedback.title}
                </Text>
                <Text style={styles.message}>{feedback.message}</Text>
                {feedback.details?.length ? (
                  <View style={styles.details}>
                    {feedback.details.slice(0, 6).map((detail, index) => (
                      <View key={`${detail}-${index}`} style={styles.detailRow}>
                        <View style={[styles.dot, {backgroundColor: item.accent}]} />
                        <Text size={12} style={styles.detailText}>{detail}</Text>
                      </View>
                    ))}
                  </View>
                ) : null}
                <Pressable
                  style={[styles.action, {backgroundColor: item.accent}]}
                  onPress={close}>
                  <Text semibold style={styles.actionText}>
                    {feedback.actionLabel || 'Okay'}
                  </Text>
                </Pressable>
              </LinearGradient>
            </BlurView>
          </Animated.View>
        </Animated.View>
      ) : null}
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24},
  backdrop: {...StyleSheet.absoluteFillObject, backgroundColor: 'rgba(8, 10, 30, 0.62)'},
  shell: {width: '100%', maxWidth: 420},
  card: {borderRadius: 26, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(255,255,255,0.28)'},
  gradient: {padding: 24, alignItems: 'center'},
  icon: {width: 66, height: 66, borderRadius: 33, borderWidth: 1.5, alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(255,255,255,0.12)'},
  title: {color: '#FFFFFF', marginTop: 14, textAlign: 'center'},
  message: {color: 'rgba(255,255,255,0.84)', marginTop: 8, textAlign: 'center', lineHeight: 21},
  details: {width: '100%', marginTop: 16, padding: 14, borderRadius: 14, backgroundColor: 'rgba(0,0,0,0.16)'},
  detailRow: {flexDirection: 'row', alignItems: 'flex-start', marginVertical: 3},
  dot: {width: 6, height: 6, borderRadius: 3, marginTop: 6, marginRight: 8},
  detailText: {flex: 1, color: 'rgba(255,255,255,0.88)', lineHeight: 18},
  action: {alignSelf: 'stretch', alignItems: 'center', borderRadius: 14, paddingVertical: 13, marginTop: 22},
  actionText: {color: '#172038'},
});

export default RdFeedbackModal;
