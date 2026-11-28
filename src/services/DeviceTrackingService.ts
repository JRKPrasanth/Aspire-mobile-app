/**
 * Device Tracking Service
 * Handles device identification, installation tracking, and analytics
 * 
 * This service provides:
 * - Unique device ID generation (fingerprinting)
 * - Multi-device user mapping
 * - Duplicate installation detection
 * - Device metadata collection
 * - Installation history tracking
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform, Dimensions } from 'react-native';
import Constants from 'expo-constants';

// Optional import - works without expo-application in Expo Go
let Application: any = null;
try {
  Application = require('expo-application');
} catch (e) {
  console.log('📱 expo-application not available, using fallback methods');
}

export interface DeviceInfo {
  deviceId: string;
  userId: string;
  osType: 'ios' | 'android' | 'web';
  osVersion: string;
  appVersion: string;
  buildNumber: string;
  deviceModel: string;
  deviceBrand: string;
  screenSize: string;
  uniqueDeviceFingerprint: string;
  installationDate: string;
  lastActiveDate: string;
  isNewInstallation: boolean;
  previousDeviceIds?: string[]; // Track if user installed on other devices
}

export interface InstallationRecord {
  deviceId: string;
  userId: string;
  installationId: string;
  version: string;
  timestamp: string;
  status: 'active' | 'duplicated' | 'uninstalled';
}

class DeviceTrackingService {
  private readonly DEVICE_ID_KEY = 'device_id';
  private readonly DEVICE_INFO_KEY = 'device_info';
  private readonly INSTALLATION_RECORDS_KEY = 'installation_records';
  private readonly DEVICE_FINGERPRINT_KEY = 'device_fingerprint';
  private readonly INSTALLATION_SENTINEL = 'installation_sentinel';

  /**
   * Generate a unique device fingerprint using multiple identifiers
   * Strategy: Combine multiple hardware/software attributes for uniqueness
   */
  private async generateDeviceFingerprint(): Promise<string> {
    try {
      const components = [
        Constants.sessionId || 'session-unknown',
        Application?.androidId || Application?.default?.androidId || '',
        Platform.OS,
        Platform.Version?.toString() || '',
        Dimensions.get('screen').width,
        Dimensions.get('screen').height,
        Constants.expoVersion || '',
        Application?.nativeBuildVersion || Application?.default?.nativeBuildVersion || '',
        Constants.deviceId || '',
        Constants.installationId || '',
      ].filter(Boolean).join('|');

      // Create a simple hash-like string
      return this.simpleHash(components);
    } catch (error) {
      console.error('Error generating device fingerprint:', error);
      return this.generateFallbackId();
    }
  }

  /**
   * Simple hash function for creating fingerprint
   */
  private simpleHash(str: string): string {
    let hash = 0;
    for (let i = 0; i < str.length; i++) {
      const char = str.charCodeAt(i);
      hash = ((hash << 5) - hash) + char;
      hash = hash & hash;
    }
    return `fp_${Math.abs(hash).toString(16)}`;
  }

  /**
   * Generate fallback device ID if fingerprinting fails
   */
  private generateFallbackId(): string {
    return `device_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;
  }

  /**
   * Initialize device tracking on first app launch
   */
  async initializeDeviceTracking(userId: string): Promise<DeviceInfo> {
    try {
      // Check if device was previously tracked
      let existingDeviceId = await AsyncStorage.getItem(this.DEVICE_ID_KEY);
      let isNewInstallation = !existingDeviceId;

      if (!existingDeviceId) {
        existingDeviceId = this.generateFallbackId();
        await AsyncStorage.setItem(this.DEVICE_ID_KEY, existingDeviceId);
      }

      // Generate fingerprint
      const fingerprint = await this.generateDeviceFingerprint();

      // Create device info object
      const deviceInfo: DeviceInfo = {
        deviceId: existingDeviceId,
        userId,
        osType: (Platform.OS as 'ios' | 'android' | 'web'),
        osVersion: Platform.Version?.toString() || 'unknown',
        appVersion: Application?.nativeApplicationVersion || Application?.default?.nativeApplicationVersion || Constants.expoConfig?.version || '1.0.0',
        buildNumber: Application?.nativeBuildVersion || Application?.default?.nativeBuildVersion || '1',
        deviceModel: Constants.deviceName || 'Unknown Model',
        deviceBrand: Platform.OS === 'android' ? 'android' : 'apple',
        screenSize: `${Dimensions.get('screen').width}x${Dimensions.get('screen').height}`,
        uniqueDeviceFingerprint: fingerprint,
        installationDate: new Date().toISOString(),
        lastActiveDate: new Date().toISOString(),
        isNewInstallation,
      };

      // Save device info
      await AsyncStorage.setItem(
        this.DEVICE_INFO_KEY,
        JSON.stringify(deviceInfo)
      );

      // Record installation
      await this.recordInstallation(deviceInfo);

      return deviceInfo;
    } catch (error) {
      console.error('Error initializing device tracking:', error);
      throw error;
    }
  }

  /**
   * Record each installation attempt
   * Helps detect duplicate installations (same version on same device)
   */
  async recordInstallation(deviceInfo: DeviceInfo): Promise<void> {
    try {
      const installationRecord: InstallationRecord = {
        deviceId: deviceInfo.deviceId,
        userId: deviceInfo.userId,
        installationId: `inst_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        version: deviceInfo.appVersion,
        timestamp: new Date().toISOString(),
        status: 'active',
      };

      // Get existing records
      const existingRecords = await this.getInstallationRecords();
      
      // Check for duplicate installations (same user, same device, same version)
      const isDuplicate = existingRecords.some(
        (record) =>
          record.userId === installationRecord.userId &&
          record.deviceId === installationRecord.deviceId &&
          record.version === installationRecord.version &&
          record.status === 'active'
      );

      if (!isDuplicate) {
        existingRecords.push(installationRecord);
        await AsyncStorage.setItem(
          this.INSTALLATION_RECORDS_KEY,
          JSON.stringify(existingRecords)
        );
      }
    } catch (error) {
      console.error('Error recording installation:', error);
    }
  }

  /**
   * Get installation records for the current device
   */
  async getInstallationRecords(): Promise<InstallationRecord[]> {
    try {
      const records = await AsyncStorage.getItem(this.INSTALLATION_RECORDS_KEY);
      return records ? JSON.parse(records) : [];
    } catch (error) {
      console.error('Error getting installation records:', error);
      return [];
    }
  }

  /**
   * Get current device info
   */
  async getDeviceInfo(): Promise<DeviceInfo | null> {
    try {
      const info = await AsyncStorage.getItem(this.DEVICE_INFO_KEY);
      return info ? JSON.parse(info) : null;
    } catch (error) {
      console.error('Error getting device info:', error);
      return null;
    }
  }

  /**
   * Update last active date for analytics
   */
  async updateLastActiveDate(): Promise<void> {
    try {
      const deviceInfo = await this.getDeviceInfo();
      if (deviceInfo) {
        deviceInfo.lastActiveDate = new Date().toISOString();
        await AsyncStorage.setItem(
          this.DEVICE_INFO_KEY,
          JSON.stringify(deviceInfo)
        );
      }
    } catch (error) {
      console.error('Error updating last active date:', error);
    }
  }

  /**
   * Check if this is a duplicate installation
   * (same user, same device, same app version)
   */
  async checkDuplicateInstallation(userId: string, version: string): Promise<boolean> {
    try {
      const deviceInfo = await this.getDeviceInfo();
      const records = await this.getInstallationRecords();

      if (!deviceInfo) return false;

      const isDuplicate = records.some(
        (record) =>
          record.userId === userId &&
          record.deviceId === deviceInfo.deviceId &&
          record.version === version &&
          record.status === 'active'
      );

      return isDuplicate;
    } catch (error) {
      console.error('Error checking duplicate installation:', error);
      return false;
    }
  }

  /**
   * Get all devices used by a specific user (tracked locally)
   * For complete multi-device tracking, sync with backend
   */
  async getUserDeviceHistory(userId: string): Promise<InstallationRecord[]> {
    try {
      const records = await this.getInstallationRecords();
      return records.filter((record) => record.userId === userId);
    } catch (error) {
      console.error('Error getting user device history:', error);
      return [];
    }
  }

  /**
   * Generate analytics payload for backend
   */
  async generateAnalyticsPayload(userId: string): Promise<any> {
    try {
      const deviceInfo = await this.getDeviceInfo();
      const installationRecords = await this.getInstallationRecords();

      return {
        userId,
        deviceInfo,
        installationCount: installationRecords.length,
        installationHistory: installationRecords,
        totalDevices: new Set(installationRecords.map(r => r.deviceId)).size,
        timestamp: new Date().toISOString(),
      };
    } catch (error) {
      console.error('Error generating analytics payload:', error);
      return null;
    }
  }

  /**
   * Sync device data with backend
   * Call this after user authentication
   */
  async syncDeviceWithBackend(userId: string, apiCall: (payload: any) => Promise<any>): Promise<void> {
    try {
      const payload = await this.generateAnalyticsPayload(userId);
      if (payload) {
        const response = await apiCall(payload);
        console.log('Device tracking synced with backend:', response);
      }
    } catch (error) {
      console.error('Error syncing device with backend:', error);
    }
  }

  /**
   * Clear local device data (for logout/uninstall scenarios)
   */
  async clearDeviceData(): Promise<void> {
    try {
      await AsyncStorage.removeItem(this.DEVICE_ID_KEY);
      await AsyncStorage.removeItem(this.DEVICE_INFO_KEY);
      await AsyncStorage.removeItem(this.INSTALLATION_RECORDS_KEY);
      await AsyncStorage.removeItem(this.DEVICE_FINGERPRINT_KEY);
    } catch (error) {
      console.error('Error clearing device data:', error);
    }
  }
}

export default new DeviceTrackingService();
