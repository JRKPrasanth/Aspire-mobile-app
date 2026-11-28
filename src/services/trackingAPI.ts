/**
 * Device & Analytics API Service
 * Connects React Native app to Laravel backend tracking APIs
 * 
 * Usage:
 * import { deviceAPI, analyticsAPI } from './services/trackingAPI';
 */

import axios from 'axios';
import { API_CONFIG } from '../config/api';
import TokenService from './tokenService';

const getAxiosStatus = (error: unknown): number | null => {
  if (axios.isAxiosError(error)) {
    return error.response?.status ?? null;
  }

  return null;
};

/**
 * Get authenticated headers for API calls
 */
const getAuthHeaders = async () => {
  const token = await TokenService.getToken();
  return {
    'Content-Type': 'application/json',
    'Accept': 'application/json',
    'Authorization': token ? `Bearer ${token}` : '',
  };
};

// ============================================================
// DEVICE TRACKING API
// ============================================================

export const deviceAPI = {
  /**
   * Register device with backend
   * Called after device tracking initialization
   */
  registerDevice: async (deviceData: {
    userId: string;
    deviceId: string;
    osType: 'ios' | 'android' | 'web';
    osVersion: string;
    appVersion: string;
    buildNumber: string;
    deviceModel: string;
    deviceBrand: string;
    screenSize: string;
    uniqueDeviceFingerprint: string;
    installationDate: string;
  }) => {
    try {
      const headers = await getAuthHeaders();
      const response = await axios.post(
        `${API_CONFIG.baseURL}/devices/register`,
        deviceData,
        {
          headers,
          timeout: API_CONFIG.timeout,
        }
      );
      return response.data;
    } catch (error) {
      console.error('Error registering device:', error);
      throw error;
    }
  },

  /**
   * Check if installation is duplicate
   */
  checkDuplicate: async (
    userId: string,
    deviceId: string,
    version: string
  ) => {
    try {
      const headers = await getAuthHeaders();
      const response = await axios.post(
        `${API_CONFIG.baseURL}/devices/check-duplicate`,
        { userId, deviceId, version },
        {
          headers,
          timeout: API_CONFIG.timeout,
        }
      );
      return response.data;
    } catch (error) {
      console.error('Error checking duplicate:', error);
      throw error;
    }
  },

  /**
   * Get user's device list
   */
  getUserDevices: async (userId: string) => {
    try {
      const headers = await getAuthHeaders();
      const response = await axios.get(
        `${API_CONFIG.baseURL}/users/${userId}/devices`,
        {
          headers,
          timeout: API_CONFIG.timeout,
        }
      );
      return response.data;
    } catch (error) {
      console.error('Error fetching user devices:', error);
      throw error;
    }
  },

  /**
   * Update device last active date
   */
  updateDeviceActivity: async (deviceId: string) => {
    try {
      const headers = await getAuthHeaders();
      const response = await axios.put(
        `${API_CONFIG.baseURL}/devices/${deviceId}/update-activity`,
        {},
        {
          headers,
          timeout: API_CONFIG.timeout,
        }
      );
      return response.data;
    } catch (error) {
      console.error('Error updating device activity:', error);
      throw error;
    }
  },

  /**
   * Get installation statistics
   */
  getStatistics: async (userId?: string) => {
    try {
      const headers = await getAuthHeaders();
      const url = userId
        ? `${API_CONFIG.baseURL}/devices/statistics?userId=${userId}`
        : `${API_CONFIG.baseURL}/devices/statistics`;

      const response = await axios.get(url, {
        headers,
        timeout: API_CONFIG.timeout,
      });
      return response.data;
    } catch (error) {
      console.error('Error fetching statistics:', error);
      throw error;
    }
  },
};

// ============================================================
// ANALYTICS API
// ============================================================

export const analyticsAPI = {
  /**
   * Send analytics events in batch
   * More efficient than sending one by one
   */
  sendBatchEvents: async (
    events: Array<{
      eventType: 'app_opened' | 'app_closed' | 'installation' | 'upgrade' | 'crash' | 'feature_used';
      userId: string;
      deviceId: string;
      version: string;
      timestamp: string;
      metadata?: Record<string, any>;
    }>
  ) => {
    try {
      const headers = await getAuthHeaders();
      const response = await axios.post(
        `${API_CONFIG.baseURL}/analytics/batch`,
        { events },
        {
          headers,
          timeout: API_CONFIG.timeout,
        }
      );
      return response.data;
    } catch (error) {
      console.error('Error sending batch events:', error);
      throw error;
    }
  },

  /**
   * Start user session
   */
  startSession: async (sessionData: {
    sessionId: string;
    userId: string;
    deviceId: string;
    startTime: string;
  }) => {
    try {
      const headers = await getAuthHeaders();
      const response = await axios.post(
        `${API_CONFIG.baseURL}/user/session/start`,
        sessionData,
        {
          headers,
          timeout: API_CONFIG.timeout,
        }
      );
      return response.data;
    } catch (error) {
      console.error('Error starting session:', error);
      throw error;
    }
  },

  /**
   * End user session
   */
  endSession: async (
    sessionId: string,
    sessionData: {
      endTime: string;
      duration: number;
      features?: string[];
      screensVisited?: string[];
      actionsCount?: number;
    }
  ) => {
    try {
      const token = await TokenService.getToken();
      if (!token) {
        return {success: false, skipped: true, reason: 'missing_token'};
      }

      const headers = await getAuthHeaders();
      const response = await axios.put(
        `${API_CONFIG.baseURL}/user/session/${sessionId}/end`,
        sessionData,
        {
          headers,
          timeout: API_CONFIG.timeout,
        }
      );
      return response.data;
    } catch (error) {
      const status = getAxiosStatus(error);
      if (status === 401) {
        console.warn('Session end skipped due to expired/invalid token');
        return {success: false, skipped: true, reason: 'unauthorized'};
      }
      console.error('Error ending session:', error);
      throw error;
    }
  },

  /**
   * Log user activity
   */
  logActivity: async (activityData: {
    logId: string;
    userId: string;
    activityType: 'screen_view' | 'feature_use' | 'action' | 'error' | 'logout';
    timestamp: string;
    screenName?: string;
    featureName?: string;
    details?: Record<string, any>;
  }) => {
    try {
      const token = await TokenService.getToken();
      if (!token) {
        return {success: false, skipped: true, reason: 'missing_token'};
      }

      const headers = await getAuthHeaders();
      const response = await axios.post(
        `${API_CONFIG.baseURL}/user/activity/log`,
        activityData,
        {
          headers,
          timeout: API_CONFIG.timeout,
        }
      );
      return response.data;
    } catch (error) {
      const status = getAxiosStatus(error);
      if (status === 401) {
        console.warn(`Activity log skipped due to expired/invalid token: ${activityData.activityType}`);
        return {success: false, skipped: true, reason: 'unauthorized'};
      }
      if (status === 429) {
        console.warn(`Activity log throttled by server: ${activityData.activityType}`);
        return {success: false, skipped: true, reason: 'rate_limited'};
      }
      console.error('Error logging activity:', error);
      throw error;
    }
  },

  /**
   * Get user engagement metrics
   */
  getUserEngagement: async (userId: string) => {
    try {
      const headers = await getAuthHeaders();
      const response = await axios.get(
        `${API_CONFIG.baseURL}/user/${userId}/engagement`,
        {
          headers,
          timeout: API_CONFIG.timeout,
        }
      );
      return response.data;
    } catch (error) {
      console.error('Error fetching engagement metrics:', error);
      throw error;
    }
  },

  /**
   * Get user activity log
   */
  getUserActivityLog: async (
    userId: string,
    options?: {
      limit?: number;
      activityType?: 'screen_view' | 'feature_use' | 'action' | 'error' | 'logout';
    }
  ) => {
    try {
      const headers = await getAuthHeaders();
      const params = new URLSearchParams();
      if (options?.limit) params.append('limit', options.limit.toString());
      if (options?.activityType) params.append('activityType', options.activityType);

      const url = `${API_CONFIG.baseURL}/user/${userId}/activity-log${
        params.toString() ? '?' + params.toString() : ''
      }`;

      const response = await axios.get(url, {
        headers,
        timeout: API_CONFIG.timeout,
      });
      return response.data;
    } catch (error) {
      console.error('Error fetching activity log:', error);
      throw error;
    }
  },

  /**
   * Get analytics dashboard summary
   */
  getDashboard: async (userId?: string) => {
    try {
      const headers = await getAuthHeaders();
      const url = userId
        ? `${API_CONFIG.baseURL}/analytics/dashboard?userId=${userId}`
        : `${API_CONFIG.baseURL}/analytics/dashboard`;

      const response = await axios.get(url, {
        headers,
        timeout: API_CONFIG.timeout,
      });
      return response.data;
    } catch (error) {
      console.error('Error fetching dashboard:', error);
      throw error;
    }
  },
};

// ============================================================
// INTEGRATION HELPERS
// ============================================================

/**
 * Complete device tracking initialization with backend sync
 */
export const initializeDeviceTracking = async (userId: string) => {
  try {
    // Import services
    const DeviceTrackingService = require('./DeviceTrackingService').default;
    const InstallationAnalyticsService = require('./InstallationAnalyticsService').default;

    // Initialize local device tracking
    const deviceInfo = await DeviceTrackingService.initializeDeviceTracking(userId);

    // Register with backend
    const registrationResult = await deviceAPI.registerDevice({
      userId: deviceInfo.userId,
      deviceId: deviceInfo.deviceId,
      osType: deviceInfo.osType,
      osVersion: deviceInfo.osVersion,
      appVersion: deviceInfo.appVersion,
      buildNumber: deviceInfo.buildNumber,
      deviceModel: deviceInfo.deviceModel,
      deviceBrand: deviceInfo.deviceBrand,
      screenSize: deviceInfo.screenSize,
      uniqueDeviceFingerprint: deviceInfo.uniqueDeviceFingerprint,
      installationDate: deviceInfo.installationDate,
    });

    console.log('✅ Device registered with backend:', registrationResult);

    // Log app opened event
    await InstallationAnalyticsService.logAppOpened(
      userId,
      deviceInfo.deviceId,
      deviceInfo.appVersion
    );

    return {
      deviceInfo,
      registrationResult,
    };
  } catch (error) {
    console.error('❌ Error initializing device tracking:', error);
    throw error;
  }
};

/**
 * Sync analytics with backend
 * Call this periodically (e.g., every 1 minute)
 */
export const syncAnalyticsWithBackend = async () => {
  try {
    const InstallationAnalyticsService = require('./InstallationAnalyticsService').default;

    // Get pending events from local storage
    const events = await InstallationAnalyticsService.getAnalyticsQueue();

    if (events.length === 0) {
      console.log('No analytics events to sync');
      return { success: true, eventsSynced: 0 };
    }

    // Send to backend
    const result = await analyticsAPI.sendBatchEvents(events);

    if (result.success) {
      // Clear local queue after successful sync
      await InstallationAnalyticsService.clearAnalyticsData();
      console.log(`✅ Synced ${events.length} analytics events`);
    }

    return {
      success: result.success,
      eventsSynced: events.length,
    };
  } catch (error) {
    console.error('❌ Error syncing analytics:', error);
    return {
      success: false,
      eventsSynced: 0,
      error: error.message,
    };
  }
};

// Module-level reference so it can be cleared from anywhere (e.g. on logout)
let _syncInterval: ReturnType<typeof setInterval> | null = null;

/**
 * Setup periodic analytics sync
 * Call this once after login
 */
export const setupPeriodicSync = (intervalMinutes: number = 1) => {
  // Clear any existing interval before starting a new one
  if (_syncInterval !== null) {
    clearInterval(_syncInterval);
    _syncInterval = null;
  }

  const intervalMs = intervalMinutes * 60 * 1000;

  _syncInterval = setInterval(async () => {
    await syncAnalyticsWithBackend();
  }, intervalMs);

  console.log(`✅ Analytics sync scheduled every ${intervalMinutes} minute(s)`);

  // Return cleanup function
  return () => stopPeriodicSync();
};

/**
 * Stop the periodic analytics sync
 * Call this on logout to prevent 401 errors after the token is cleared
 */
export const stopPeriodicSync = () => {
  if (_syncInterval !== null) {
    clearInterval(_syncInterval);
    _syncInterval = null;
    console.log('Analytics sync stopped');
  }
};

export default {
  deviceAPI,
  analyticsAPI,
  initializeDeviceTracking,
  syncAnalyticsWithBackend,
  setupPeriodicSync,
  stopPeriodicSync,
};
