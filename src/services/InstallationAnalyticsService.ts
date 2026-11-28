/**
 * Installation Analytics Service
 * Tracks and reports installation metrics to backend
 * 
 * Features:
 * - Installation trends
 * - User device count
 * - Version distribution
 * - Device OS distribution
 * - Duplicate installation detection
 * - User engagement metrics
 */

import AsyncStorage from '@react-native-async-storage/async-storage';

export interface AnalyticsEvent {
  eventType: 'app_opened' | 'app_closed' | 'installation' | 'upgrade' | 'crash' | 'feature_used';
  userId: string;
  deviceId: string;
  version: string;
  timestamp: string;
  metadata?: Record<string, any>;
}

export interface UserInstallationStats {
  userId: string;
  totalDevices: number;
  devices: Array<{
    deviceId: string;
    osType: string;
    osVersion: string;
    firstInstallation: string;
    lastActive: string;
  }>;
  currentVersion: string;
  totalSessions: number;
  averageSessionDuration: number;
}

class InstallationAnalyticsService {
  private readonly ANALYTICS_QUEUE_KEY = 'analytics_queue';
  private readonly SESSION_START_TIME_KEY = 'session_start_time';
  private readonly SESSION_COUNT_KEY = 'session_count';
  private readonly MAX_QUEUE_SIZE = 100;

  /**
   * Log an analytics event
   */
  async logEvent(event: AnalyticsEvent): Promise<void> {
    try {
      const queue = await this.getAnalyticsQueue();
      
      if (queue.length >= this.MAX_QUEUE_SIZE) {
        // Remove oldest events if queue is full
        queue.shift();
      }

      queue.push(event);
      await AsyncStorage.setItem(
        this.ANALYTICS_QUEUE_KEY,
        JSON.stringify(queue)
      );
    } catch (error) {
      console.error('Error logging analytics event:', error);
    }
  }

  /**
   * Log app opened event (session start)
   */
  async logAppOpened(userId: string, deviceId: string, version: string): Promise<void> {
    try {
      const startTime = Date.now();
      await AsyncStorage.setItem(
        this.SESSION_START_TIME_KEY,
        startTime.toString()
      );

      // Increment session count
      const sessionCount = await AsyncStorage.getItem(this.SESSION_COUNT_KEY);
      const newCount = parseInt(sessionCount || '0', 10) + 1;
      await AsyncStorage.setItem(this.SESSION_COUNT_KEY, newCount.toString());

      await this.logEvent({
        eventType: 'app_opened',
        userId,
        deviceId,
        version,
        timestamp: new Date().toISOString(),
        metadata: { sessionNumber: newCount },
      });
    } catch (error) {
      console.error('Error logging app opened:', error);
    }
  }

  /**
   * Log app closed event (session end) and calculate duration
   */
  async logAppClosed(userId: string, deviceId: string, version: string): Promise<number> {
    try {
      const sessionStartStr = await AsyncStorage.getItem(this.SESSION_START_TIME_KEY);
      const sessionStart = parseInt(sessionStartStr || '0', 10);
      const sessionDuration = sessionStart > 0 ? Date.now() - sessionStart : 0;

      await this.logEvent({
        eventType: 'app_closed',
        userId,
        deviceId,
        version,
        timestamp: new Date().toISOString(),
        metadata: { sessionDuration },
      });

      return sessionDuration;
    } catch (error) {
      console.error('Error logging app closed:', error);
      return 0;
    }
  }

  /**
   * Log feature usage for engagement tracking
   */
  async logFeatureUsage(
    userId: string,
    deviceId: string,
    featureName: string,
    version: string
  ): Promise<void> {
    await this.logEvent({
      eventType: 'feature_used',
      userId,
      deviceId,
      version,
      timestamp: new Date().toISOString(),
      metadata: { featureName },
    });
  }

  /**
   * Get analytics queue for backend sync
   */
  async getAnalyticsQueue(): Promise<AnalyticsEvent[]> {
    try {
      const queue = await AsyncStorage.getItem(this.ANALYTICS_QUEUE_KEY);
      return queue ? JSON.parse(queue) : [];
    } catch (error) {
      console.error('Error getting analytics queue:', error);
      return [];
    }
  }

  /**
   * Send analytics events to backend and clear queue
   */
  async sendAnalyticsToBackend(
    apiCall: (events: AnalyticsEvent[]) => Promise<any>
  ): Promise<boolean> {
    try {
      const queue = await this.getAnalyticsQueue();
      
      if (queue.length === 0) {
        return true;
      }

      const response = await apiCall(queue);
      
      if (response?.success) {
        // Clear queue after successful upload
        await AsyncStorage.removeItem(this.ANALYTICS_QUEUE_KEY);
        console.log(`Analytics synced: ${queue.length} events`);
        return true;
      }
      
      return false;
    } catch (error) {
      console.error('Error sending analytics to backend:', error);
      return false;
    }
  }

  /**
   * Get local analytics summary (before sync)
   */
  async getAnalyticsSummary(): Promise<Record<string, any>> {
    try {
      const queue = await this.getAnalyticsQueue();
      const sessionCount = await AsyncStorage.getItem(this.SESSION_COUNT_KEY);

      const eventCounts = queue.reduce((acc, event) => {
        acc[event.eventType] = (acc[event.eventType] || 0) + 1;
        return acc;
      }, {} as Record<string, number>);

      const deviceIds = new Set(queue.map((e) => e.deviceId));
      const userIds = new Set(queue.map((e) => e.userId));

      return {
        totalEvents: queue.length,
        eventTypes: eventCounts,
        uniqueDevices: deviceIds.size,
        uniqueUsers: userIds.size,
        totalSessions: parseInt(sessionCount || '0', 10),
      };
    } catch (error) {
      console.error('Error getting analytics summary:', error);
      return {};
    }
  }

  /**
   * Clear all analytics data (for testing)
   */
  async clearAnalyticsData(): Promise<void> {
    try {
      await AsyncStorage.removeItem(this.ANALYTICS_QUEUE_KEY);
    } catch (error) {
      console.error('Error clearing analytics queue:', error);
    }
  }

  /**
   * Clear analytics queue plus local counters/state (testing/reset only)
   */
  async clearAllAnalyticsData(): Promise<void> {
    try {
      await AsyncStorage.removeItem(this.ANALYTICS_QUEUE_KEY);
      await AsyncStorage.removeItem(this.SESSION_START_TIME_KEY);
      await AsyncStorage.removeItem(this.SESSION_COUNT_KEY);
    } catch (error) {
      console.error('Error clearing analytics data:', error);
    }
  }
}

export default new InstallationAnalyticsService();
