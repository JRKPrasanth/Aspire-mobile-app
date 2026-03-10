/**
 * UpdatePrompt Component
 * Displays a modal prompting user to update the app
 */

import React from 'react';
import { Modal, StyleSheet, Platform, Alert } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { Block, Button, Text } from '../components';
import { useTheme } from '../hooks';
import versionCheckService, { VersionInfo } from '../services/versionCheckService';

interface UpdatePromptProps {
  visible: boolean;
  versionInfo: VersionInfo;
  onDismiss?: () => void;
}

const UpdatePrompt: React.FC<UpdatePromptProps> = ({
  visible,
  versionInfo,
  onDismiss,
}) => {
  const { colors, sizes } = useTheme();

  const handleUpdate = async () => {
    try {
      await versionCheckService.openStore();
      
      // If force update, don't allow dismissal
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
      transparent={true}
      onRequestClose={handleDismiss}>
      <Block flex={1} style={styles.overlay} justify="center" align="center">
        <Block
          white
          padding={sizes.padding}
          radius={sizes.cardRadius * 2}
          style={styles.modal}>
          {/* Icon */}
          <Block flex={0} align="center" marginBottom={sizes.sm}>
            <Block
              flex={0}
              align="center"
              justify="center"
              width={80}
              height={80}
              radius={40}
              style={{ backgroundColor: `${String(colors.primary)}20` }}>
              <Ionicons
                name="cloud-download-outline"
                size={48}
                color={colors.primary}
              />
            </Block>
          </Block>

          {/* Title */}
          <Text h4 semibold center marginBottom={sizes.xs}>
            {versionInfo.forceUpdate ? 'Update Required' : 'Update Available'}
          </Text>

          {/* Current and Latest Version */}
          <Block flex={0} marginBottom={sizes.sm}>
            <Text p center gray>
              Current Version: {versionInfo.currentVersion}
            </Text>
            <Text p center primary semibold>
              Latest Version: {versionInfo.latestVersion}
            </Text>
          </Block>

          {/* Message */}
          <Text p center gray marginBottom={sizes.sm}>
            {versionInfo.forceUpdate
              ? 'This update is required to continue using the app. Please update now.'
              : 'A new version of the app is available. Update now to get the latest features and improvements.'}
          </Text>

          {/* Release Notes */}
          {versionInfo.releaseNotes && (
            <Block
              flex={0}
              padding={sizes.sm}
              radius={sizes.cardRadius}
              marginBottom={sizes.sm}
              style={{ backgroundColor: colors.background }}>
              <Text semibold marginBottom={sizes.xs}>
                What's New:
              </Text>
              <Text size={12} gray>
                {versionInfo.releaseNotes}
              </Text>
            </Block>
          )}

          {/* Buttons */}
          <Block flex={0} row marginTop={sizes.sm}>
            {!versionInfo.forceUpdate && (
              <Button
                flex={1}
                onPress={handleDismiss}
                outlined
                style={styles.button}
                marginRight={sizes.sm}>
                <Text semibold primary>
                  Later
                </Text>
              </Button>
            )}
            <Button
              flex={versionInfo.forceUpdate ? 1 : 1}
              onPress={handleUpdate}
              primary
              style={styles.button}>
              <Text semibold white>
                Update Now
              </Text>
            </Button>
          </Block>
        </Block>
      </Block>
    </Modal>
  );
};

const styles = StyleSheet.create({
  overlay: {
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    padding: 20,
  },
  modal: {
    width: '100%',
    maxWidth: 400,
    ...Platform.select({
      ios: {
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.25,
        shadowRadius: 3.84,
      },
      android: {
        elevation: 5,
      },
    }),
  },
  button: {
    marginHorizontal: 0,
  },
});

export default UpdatePrompt;
