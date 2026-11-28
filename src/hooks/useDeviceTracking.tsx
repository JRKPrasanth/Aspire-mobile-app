/**
 * useDeviceTracking Hook
 * Integrates device tracking and analytics into your React Native components
 * 
 * Usage:
 * const { deviceInfo, isDuplicate, userDevices, logFeature } = useDeviceTracking();
 */

import { useEffect, useState } from 'react';
import DeviceTrackingService, { DeviceInfo } from '../services/DeviceTrackingService';
import InstallationAnalyticsService, { InstallationRecord } from '../services/InstallationAnalyticsService';
import { useData } from './useData';

interface UseDeviceTrackingReturn {
  deviceInfo: DeviceInfo | null;
  isDuplicate: boolean;
  userDevices: InstallationRecord[];
  isInitialized: boolean;
  error: string | null;
  logFeature: (featureName: string) => Promise<void>;
  syncAnalytics: (apiCall: (events: any[]) => Promise<any>) => Promise<boolean>;
  getAnalyticsSummary: () => Promise<Record<string, any>>;
}

export const useDeviceTracking = (): UseDeviceTrackingReturn => {
  const { user } = useData();
  const [deviceInfo, setDeviceInfo] = useState<DeviceInfo | null>(null);
  const [isDuplicate, setIsDuplicate] = useState(false);
  const [userDevices, setUserDevices] = useState<InstallationRecord[]>([]);
  const [isInitialized, setIsInitialized] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Initialize device tracking on component mount
  useEffect(() => {
    if (user?.id) {
      initializeDeviceTracking();
    }
  }, [user?.id]);

  const initializeDeviceTracking = async () => {
    try {
      setError(null);

      // Initialize device tracking
      const info = await DeviceTrackingService.initializeDeviceTracking(user.id);
      setDeviceInfo(info);

      // Check for duplicate installation
      const duplicate = await DeviceTrackingService.checkDuplicateInstallation(
        user.id,
        info.appVersion
      );
      setIsDuplicate(duplicate);

      // Get user's device history
      const devices = await DeviceTrackingService.getUserDeviceHistory(user.id);
      setUserDevices(devices);

      // Log app opened
      await InstallationAnalyticsService.logAppOpened(
        user.id,
        info.deviceId,
        info.appVersion
      );

      setIsInitialized(true);

      console.log('✅ Device tracking initialized:', {
        deviceId: info.deviceId,
        isDuplicate,
        totalDevices: new Set(devices.map(d => d.deviceId)).size,
      });
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : 'Unknown error';
      setError(errorMsg);
      console.error('❌ Error initializing device tracking:', err);
    }
  };

  const logFeature = async (featureName: string) => {
    if (deviceInfo && user?.id) {
      try {
        await InstallationAnalyticsService.logFeatureUsage(
          user.id,
          deviceInfo.deviceId,
          featureName,
          deviceInfo.appVersion
        );
        console.log(`✅ Feature logged: ${featureName}`);
      } catch (err) {
        console.error(`Error logging feature ${featureName}:`, err);
      }
    }
  };

  const syncAnalytics = async (
    apiCall: (events: any[]) => Promise<any>
  ): Promise<boolean> => {
    try {
      const success = await InstallationAnalyticsService.sendAnalyticsToBackend(apiCall);
      if (success) {
        console.log('✅ Analytics synced successfully');
      }
      return success;
    } catch (err) {
      console.error('Error syncing analytics:', err);
      return false;
    }
  };

  const getAnalyticsSummary = async () => {
    try {
      return await InstallationAnalyticsService.getAnalyticsSummary();
    } catch (err) {
      console.error('Error getting analytics summary:', err);
      return {};
    }
  };

  return {
    deviceInfo,
    isDuplicate,
    userDevices,
    isInitialized,
    error,
    logFeature,
    syncAnalytics,
    getAnalyticsSummary,
  };
};
