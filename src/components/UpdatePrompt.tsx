import React, {useEffect} from 'react';
import {Alert, Modal, Platform, Pressable, StyleSheet} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {BlurView} from 'expo-blur';
import {LinearGradient} from 'expo-linear-gradient';
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  SlideInDown,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import Block from './Block';
import Button from './Button';
import Text from './Text';
import {useTheme} from '../hooks';
import versionCheckService, {VersionInfo} from '../services/versionCheckService';

interface UpdatePromptProps {
  visible: boolean;
  versionInfo: VersionInfo;
  onDismiss?: () => void;
}

const formatReleaseNotes = (notes?: string) => {
  if (!notes) {
    return '';
  }

  return notes
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/p>\s*<p>/gi, '\n\n')
    .replace(/<[^>]+>/g, '')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/\r\n/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
};

const UpdatePrompt: React.FC<UpdatePromptProps> = ({
  visible,
  versionInfo,
  onDismiss,
}) => {
  const {gradients, sizes} = useTheme();
  const iconScale = useSharedValue(1);
  const releaseNotesText = formatReleaseNotes(versionInfo.releaseNotes);

  useEffect(() => {
    iconScale.value = withRepeat(
      withTiming(1.08, {duration: 1600, easing: Easing.inOut(Easing.ease)}),
      -1,
      true,
    );
  }, [iconScale]);

  const iconAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{scale: iconScale.value}],
  }));

  const handleUpdate = async () => {
    try {
      await versionCheckService.openStore();

      if (!versionInfo.forceUpdate && onDismiss) {
        onDismiss();
      }
    } catch (error) {
      console.error('Error opening store:', error);
      Alert.alert('Error', 'Could not open store. Please try again.');
    }
  };

  const handleDismiss = () => {
    if (!versionInfo.forceUpdate && onDismiss) {
      onDismiss();
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent
      onRequestClose={handleDismiss}>
      <Animated.View entering={FadeIn} exiting={FadeOut} style={styles.overlay}>
        <Pressable style={styles.backdrop} onPress={handleDismiss} />
        <Animated.View
          entering={SlideInDown.springify().damping(14)}
          style={styles.modalShell}>
          <BlurView intensity={36} tint="dark" style={styles.blurCard}>
            <LinearGradient
              colors={['rgba(17, 28, 61, 0.92)', 'rgba(36, 68, 120, 0.78)']}
              start={{x: 0, y: 0}}
              end={{x: 1, y: 1}}
              style={styles.gradientCard}>
              <Block
                flex={0}
                row
                align="center"
                justify="space-between"
                marginBottom={sizes.sm}>
                <Block flex={0}>
                  <Text style={styles.eyebrowText}>Mobile Update</Text>
                  <Text style={styles.titleText}>
                    {versionInfo.forceUpdate ? 'Update required' : 'Small update available'}
                  </Text>
                </Block>
                <Animated.View style={iconAnimatedStyle}>
                  <Block
                    flex={0}
                    align="center"
                    justify="center"
                    width={56}
                    height={56}
                    radius={28}
                    style={styles.iconBadge}>
                    <Ionicons
                      name="cloud-download-outline"
                      size={28}
                      color="#FFFFFF"
                    />
                  </Block>
                </Animated.View>
              </Block>

              <Block
                flex={0}
                row
                align="center"
                justify="space-between"
                marginBottom={sizes.sm}
                style={styles.versionRow}>
                <Block flex={0}>
                  <Text style={styles.versionLabel}>Current</Text>
                  <Text style={styles.versionValue}>{versionInfo.currentVersion}</Text>
                </Block>
                <Block flex={0} style={styles.versionArrow}>
                  <Ionicons name="arrow-forward" size={16} color="rgba(255,255,255,0.72)" />
                </Block>
                <Block flex={0} align="flex-end">
                  <Text style={styles.versionLabel}>Latest</Text>
                  <Text style={styles.versionValueAccent}>{versionInfo.latestVersion}</Text>
                </Block>
              </Block>

              <Text style={styles.messageText}>
                {versionInfo.forceUpdate
                  ? 'Please update now to continue using the app without interruption.'
                  : 'A fresher build is ready with improvements and fixes.'}
              </Text>

              {releaseNotesText ? (
                <Block flex={0} marginTop={sizes.sm} style={styles.releaseNotesCard}>
                  {/* <Text style={styles.releaseNotesTitle}>What&apos;s new</Text> */}
                  <Text style={styles.releaseNotesText}>
                    {releaseNotesText}
                  </Text>
                </Block>
              ) : null}

              <Block flex={0} row marginTop={sizes.sm}>
                {!versionInfo.forceUpdate ? (
                  <Button
                    flex={1}
                    onPress={handleDismiss}
                    style={styles.secondaryButton}
                    marginRight={sizes.s}>
                    <Text style={styles.secondaryButtonText}>Later</Text>
                  </Button>
                ) : null}
                <Button
                  flex={1}
                  onPress={handleUpdate}
                  gradient={gradients.primary}
                  style={styles.primaryButton}>
                  <Text style={styles.primaryButtonText}>Update Now</Text>
                </Button>
              </Block>
            </LinearGradient>
          </BlurView>
        </Animated.View>
      </Animated.View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: 'rgba(4, 10, 28, 0.55)',
    padding: 20,
  },
  backdrop: {
    ...StyleSheet.absoluteFillObject,
  },
  modalShell: {
    width: '100%',
    maxWidth: 340,
  },
  blurCard: {
    borderRadius: 26,
    overflow: 'hidden',
  },
  gradientCard: {
    paddingHorizontal: 18,
    paddingVertical: 18,
    borderRadius: 26,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    ...Platform.select({
      ios: {
        shadowColor: '#050816',
        shadowOffset: {width: 0, height: 18},
        shadowOpacity: 0.28,
        shadowRadius: 24,
      },
      android: {
        elevation: 10,
      },
    }),
  },
  eyebrowText: {
    color: 'rgba(255,255,255,0.65)',
    fontSize: 11,
    letterSpacing: 0.8,
    textTransform: 'uppercase',
    marginBottom: 4,
  },
  titleText: {
    color: '#FFFFFF',
    fontSize: 20,
    fontWeight: '700',
    lineHeight: 24,
    maxWidth: 200,
  },
  iconBadge: {
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  versionRow: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 12,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.10)',
  },
  versionLabel: {
    color: 'rgba(255,255,255,0.62)',
    fontSize: 11,
    marginBottom: 4,
    textTransform: 'uppercase',
  },
  versionValue: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '600',
  },
  versionValueAccent: {
    color: '#C9F4FF',
    fontSize: 16,
    fontWeight: '700',
  },
  versionArrow: {
    marginHorizontal: 12,
    marginTop: 12,
  },
  messageText: {
    color: 'rgba(255,255,255,0.82)',
    fontSize: 14,
    lineHeight: 21,
  },
  releaseNotesCard: {
    backgroundColor: 'rgba(255,255,255,0.07)',
    borderRadius: 16,
    padding: 14,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.09)',
  },
  releaseNotesTitle: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
    marginBottom: 6,
  },
  releaseNotesText: {
    color: 'rgba(255,255,255,0.72)',
    fontSize: 12,
    lineHeight: 18,
  },
  secondaryButton: {
    minHeight: 46,
    borderRadius: 16,
    backgroundColor: 'rgba(255,255,255,0.09)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.16)',
  },
  secondaryButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '600',
  },
  primaryButton: {
    minHeight: 46,
    borderRadius: 16,
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
});

export default UpdatePrompt;
