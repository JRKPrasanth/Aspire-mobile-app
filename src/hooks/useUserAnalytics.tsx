/**
 * useUserAnalytics Hook
 * Tracks existing/returning users, their activity, and engagement metrics
 * 
 * Usage:
 * const { trackScreen, trackFeature, getUserEngagement } = useUserAnalytics();
 */

import { useEffect, useCallback, useState } from 'react';
import UserAnalyticsService, { UserEngagementMetrics } from '../services/UserAnalyticsService';
import { useData } from './useData';

interface UseUserAnalyticsReturn {
  trackScreenView: (screenName: string) => Promise<void>;
  trackFeature: (featureName: string, details?: any) => Promise<void>;
  trackAction: (actionName: string, details?: any) => Promise<void>;
  getUserEngagement: () => Promise<UserEngagementMetrics | null>;
  isReturningUser: boolean;
  isInitialized: boolean;
  userProfile: any;
  error: string | null;
}

export const useUserAnalytics = (): UseUserAnalyticsReturn => {
  const { user } = useData();
  const [isReturningUser, setIsReturningUser] = useState(false);
  const [isInitialized, setIsInitialized] = useState(false);
  const [userProfile, setUserProfile] = useState<any>(null);
  const [error, setError] = useState<string | null>(null);

  // Initialize user analytics on mount
  useEffect(() => {
    if (user?.id) {
      initializeUserAnalytics();
    }
  }, [user?.id]);

  const initializeUserAnalytics = async () => {
    try {
      setError(null);

      // Start session
      const deviceInfo = await (
        await import('../services/DeviceTrackingService').then((m) => m.default)
      ).getDeviceInfo();

      if (!deviceInfo) {
        throw new Error('Device info not found');
      }

      await UserAnalyticsService.startUserSession(user.id, deviceInfo.deviceId);

      // Check if returning user
      const returning = await UserAnalyticsService.isReturningUser(user.id);
      setIsReturningUser(returning);

      // Get user profile
      const profile = await UserAnalyticsService.getUserProfile(user.id);
      setUserProfile(profile);

      setIsInitialized(true);

      console.log('✅ User analytics initialized:', {
        userId: user.id,
        isReturning: returning,
        cohort: profile?.profile?.cohort,
      });
    } catch (err) {
      const errorMsg = err instanceof Error ? err.message : 'Unknown error';
      setError(errorMsg);
      console.error('❌ Error initializing user analytics:', err);
    }
  };

  const trackScreenView = useCallback(
    async (screenName: string) => {
      if (!isInitialized || !user?.id) return;

      try {
        await UserAnalyticsService.trackScreenView(user.id, screenName);
        console.log(`📱 Screen tracked: ${screenName}`);
      } catch (err) {
        console.error(`Error tracking screen ${screenName}:`, err);
      }
    },
    [isInitialized, user?.id]
  );

  const trackFeature = useCallback(
    async (featureName: string, details?: any) => {
      if (!isInitialized || !user?.id) return;

      try {
        await UserAnalyticsService.trackFeatureUsage(user.id, featureName, details);
        console.log(`✨ Feature tracked: ${featureName}`);
      } catch (err) {
        console.error(`Error tracking feature ${featureName}:`, err);
      }
    },
    [isInitialized, user?.id]
  );

  const trackAction = useCallback(
    async (actionName: string, details?: any) => {
      if (!isInitialized || !user?.id) return;

      try {
        await UserAnalyticsService.trackUserAction(user.id, actionName, details);
        console.log(`⚡ Action tracked: ${actionName}`);
      } catch (err) {
        console.error(`Error tracking action ${actionName}:`, err);
      }
    },
    [isInitialized, user?.id]
  );

  const getUserEngagement = useCallback(async () => {
    if (!user?.id) return null;

    try {
      const metrics = await UserAnalyticsService.calculateEngagementMetrics(user.id);
      return metrics;
    } catch (err) {
      console.error('Error getting engagement metrics:', err);
      return null;
    }
  }, [user?.id]);

  return {
    trackScreenView,
    trackFeature,
    trackAction,
    getUserEngagement,
    isReturningUser,
    isInitialized,
    userProfile,
    error,
  };
};
