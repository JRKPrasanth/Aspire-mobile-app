import React, {useEffect, useRef, useState} from 'react';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import {BlurView} from 'expo-blur';
import {LinearGradient} from 'expo-linear-gradient';
import * as WebBrowser from 'expo-web-browser';
import SessionGuardService from '../services/SessionGuardService';

const TAWK_CHAT_URL = 'https://tawk.to/chat/6a0595dbd90ae81c32459bb1/1joit2pbd';

const TawkChatView = () => {
  const hasOpenedRef = useRef(false);
  const [isOpening, setIsOpening] = useState(true);
  const [errorMessage, setErrorMessage] = useState('');

  const openSupportChat = async () => {
    try {
      setIsOpening(true);
      setErrorMessage('');

      await SessionGuardService.runExternalActivity('support_chat_viewer', () =>
        WebBrowser.openBrowserAsync(TAWK_CHAT_URL, {
          showTitle: true,
          enableDefaultShareMenuItem: false,
          controlsColor: '#206891',
        }),
      );
    } catch (error: any) {
      console.error('Failed to open Tawk chat in in-app browser:', error);
      setErrorMessage(
        'Support chat could not be opened inside the app. Try again or open it in your browser.',
      );
    } finally {
      setIsOpening(false);
    }
  };

  const openInExternalBrowser = async () => {
    try {
      await SessionGuardService.runExternalActivity(
        'support_chat_external_browser',
        () => Linking.openURL(TAWK_CHAT_URL),
      );
    } catch (error) {
      console.error('Failed to open Tawk chat in browser:', error);
    }
  };

  useEffect(() => {
    if (hasOpenedRef.current) {
      return;
    }

    hasOpenedRef.current = true;
    void openSupportChat();
  }, []);

  return (
    <LinearGradient
      colors={['#4a1d96', '#1e3a8a', '#312e81']}
      style={styles.container}
    >
      <View style={styles.blobTop} />
      <View style={styles.blobBottom} />

      {isOpening ? (
        <View style={styles.loader}>
          <BlurView intensity={28} tint="dark" style={styles.glassCard}>
            <ActivityIndicator size="large" color="#C9F4FF" />
            <Text style={styles.title}>Opening support chat...</Text>
            <Text style={styles.subtitle}>
              If nothing appears, please wait a moment.
            </Text>
          </BlurView>
        </View>
      ) : (
        <View style={styles.content}>
          <BlurView intensity={28} tint="dark" style={styles.glassCard}>
            <Text style={styles.eyebrow}>Help Desk</Text>
            <Text style={styles.title}>Support Chat</Text>
            <Text style={styles.subtitle}>
              The chat opens in a secure in-app browser because the embedded
              WebView is failing SSL validation on this device.
            </Text>

            {errorMessage ? (
              <Text style={styles.errorText}>{errorMessage}</Text>
            ) : null}

            <Pressable
              style={styles.primaryButtonWrap}
              onPress={() => void openSupportChat()}
            >
              <LinearGradient
                colors={[
                  'rgba(171, 242, 247, 0.92)',
                  'rgba(32, 104, 145, 0.95)',
                ]}
                start={{x: 0, y: 0}}
                end={{x: 1, y: 0}}
                style={styles.primaryButton}
              >
                <Text style={styles.primaryButtonText}>Open Chat</Text>
              </LinearGradient>
            </Pressable>

            <Pressable
              style={styles.secondaryButton}
              onPress={() => void openInExternalBrowser()}
            >
              <Text style={styles.secondaryButtonText}>Open in Browser</Text>
            </Pressable>
          </BlurView>
        </View>
      )}
    </LinearGradient>
  );
};

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  blobTop: {
    position: 'absolute',
    top: -90,
    right: -40,
    width: 220,
    height: 220,
    borderRadius: 110,
    backgroundColor: 'rgba(255,255,255,0.10)',
  },
  blobBottom: {
    position: 'absolute',
    bottom: -70,
    left: -30,
    width: 180,
    height: 180,
    borderRadius: 90,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  loader: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 22,
  },
  content: {
    flex: 1,
    justifyContent: 'center',
    paddingHorizontal: 22,
  },
  glassCard: {
    paddingHorizontal: 22,
    paddingVertical: 24,
    borderRadius: 24,
    overflow: 'hidden',
    backgroundColor: 'rgba(255,255,255,0.10)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
  },
  eyebrow: {
    textAlign: 'center',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1,
    textTransform: 'uppercase',
    color: 'rgba(255,255,255,0.68)',
  },
  title: {
    marginTop: 14,
    textAlign: 'center',
    fontSize: 24,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  subtitle: {
    marginTop: 12,
    textAlign: 'center',
    fontSize: 15,
    lineHeight: 22,
    color: 'rgba(255,255,255,0.76)',
  },
  errorText: {
    marginTop: 16,
    textAlign: 'center',
    fontSize: 14,
    lineHeight: 20,
    color: '#FECACA',
  },
  primaryButtonWrap: {
    marginTop: 28,
    borderRadius: 16,
    overflow: 'hidden',
  },
  primaryButton: {
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryButtonText: {
    fontSize: 16,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  secondaryButton: {
    marginTop: 12,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    backgroundColor: 'rgba(255,255,255,0.10)',
    paddingVertical: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  secondaryButtonText: {
    fontSize: 15,
    fontWeight: '600',
    color: '#FFFFFF',
  },
});

export default TawkChatView;
