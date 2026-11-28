/**
 * User Analytics Service
 * Tracks returning users, usage patterns, and user engagement metrics
 * 
 * Features:
 * - Identify returning vs new users
 * - Track user activity history
 * - Calculate engagement metrics
 * - User cohort analysis
 * - Usage pattern detection
 * - User retention tracking
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import DeviceTrackingService from './DeviceTrackingService';
import InstallationAnalyticsService from './InstallationAnalyticsService';
import { analyticsAPI } from './trackingAPI';
import TokenService from './tokenService';

export interface UserSession {
  sessionId: string;
  userId: string;
  deviceId: string;
  startTime: string;
  endTime?: string;
  duration?: number; // in milliseconds
  features: string[];
  screensVisited: string[];
  actionsCount: number;
}

export interface UserActivityLog {
  logId: string;
  userId: string;
  timestamp: string;
  activityType: 'screen_view' | 'feature_use' | 'action' | 'error' | 'logout';
  screenName?: string;
  featureName?: string;
  details?: Record<string, any>;
}

export interface UserEngagementMetrics {
  userId: string;
  totalSessions: number;
  totalSessionDuration: number; // milliseconds
  averageSessionDuration: number;
  lastSessionDate: string;
  firstSessionDate: string;
  daysActive: number;
  sessionFrequency: 'daily' | 'weekly' | 'monthly' | 'inactive';
  mostUsedFeatures: Array<{ name: string; count: number }>;
  mostVisitedScreens: Array<{ name: string; count: number }>;
  deviceCount: number;
  isReturningUser: boolean;
  userCohort: string; // 'new' | 'month-1' | 'month-3' | 'month-6' | 'month-12' | 'longterm'
}

export interface UserRetention {
  userId: string;
  installationDate: string;
  daysSinceInstall: number;
  isActive: boolean;
  lastActivityDate: string;
  retentionCohort: string;
}

class UserAnalyticsService {
  private readonly USER_SESSIONS_KEY = 'user_sessions';
  private readonly ACTIVITY_LOG_KEY = 'activity_log';
  private readonly CURRENT_SESSION_KEY = 'current_session';
  private readonly USER_PROFILE_KEY = 'user_profile';
  private readonly USER_RETENTION_KEY = 'user_retention';
  private readonly ACTIVITY_SYNC_QUEUE_KEY = 'activity_sync_queue';
  private readonly LAST_TRACKED_SCREEN_KEY = 'last_tracked_screen';
  private flushTimer: ReturnType<typeof setTimeout> | null = null;
  private isFlushingActivities = false;
  private readonly API_HIT_THROTTLE_MS = 15000;
  private lastApiHitAt = new Map<string, number>();

  /**
   * Start a new user session
   * Called when app opens with login
   */
  async startUserSession(userId: string, deviceId: string): Promise<UserSession> {
    try {
      const existingSession = await this.getCurrentSession();
      if (existingSession && existingSession.userId === userId) {
        return existingSession;
      }

      const sessionId = `session_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`;

      const userSession: UserSession = {
        sessionId,
        userId,
        deviceId,
        startTime: new Date().toISOString(),
        features: [],
        screensVisited: [],
        actionsCount: 0,
      };

      // Save current session
      await AsyncStorage.setItem(this.CURRENT_SESSION_KEY, JSON.stringify(userSession));

      // Track in retention
      await this.updateUserRetention(userId);

      const deviceInfo = await DeviceTrackingService.getDeviceInfo();
      const appVersion = deviceInfo?.appVersion || '1.0.0';
      await InstallationAnalyticsService.logAppOpened(userId, deviceId, appVersion);

      void analyticsAPI.startSession({
        sessionId,
        userId,
        deviceId,
        startTime: userSession.startTime,
      }).catch((error) => {
        console.warn('Session start sync failed:', error?.message || error);
      });

      return userSession;
    } catch (error) {
      console.error('Error starting user session:', error);
      throw error;
    }
  }

  /**
   * End current user session and save to history
   */
  async endUserSession(duration: number): Promise<void> {
    try {
      const currentSession = await AsyncStorage.getItem(this.CURRENT_SESSION_KEY);
      if (!currentSession) return;

      const session = JSON.parse(currentSession) as UserSession;
      session.endTime = new Date().toISOString();
      session.duration = duration;

      // Get all sessions
      const allSessions = await this.getUserSessions(session.userId);
      allSessions.push(session);

      // Save to history
      await AsyncStorage.setItem(
        this.USER_SESSIONS_KEY,
        JSON.stringify(allSessions)
      );

      // Clear current session
      await AsyncStorage.removeItem(this.CURRENT_SESSION_KEY);

      const deviceInfo = await DeviceTrackingService.getDeviceInfo();
      const appVersion = deviceInfo?.appVersion || '1.0.0';
      await InstallationAnalyticsService.logAppClosed(session.userId, session.deviceId, appVersion);

      const token = await TokenService.getToken();
      const tokenExpired = token ? await TokenService.isTokenExpired() : true;

      if (token && !tokenExpired) {
        void analyticsAPI.endSession(session.sessionId, {
          endTime: session.endTime,
          duration: session.duration || duration,
          features: Array.from(new Set(session.features)),
          screensVisited: Array.from(new Set(session.screensVisited)),
          actionsCount: session.actionsCount,
        }).catch((error) => {
          console.warn('Session end sync failed:', error?.message || error);
        });
      } else {
        console.log('Session end sync skipped because auth token is missing or expired');
      }

      console.log(`Session ended: ${duration}ms`);
    } catch (error) {
      console.error('Error ending user session:', error);
    }
  }

  /**
   * Log user activity (screen view, feature use, etc.)
   */
  async logUserActivity(
    userId: string,
    activityType: 'screen_view' | 'feature_use' | 'action' | 'error' | 'logout',
    details?: { screenName?: string; featureName?: string; [key: string]: any }
  ): Promise<void> {
    try {
      if (activityType === 'screen_view' && details?.screenName) {
        const lastScreen = await AsyncStorage.getItem(this.LAST_TRACKED_SCREEN_KEY);
        if (lastScreen === details.screenName) {
          return;
        }
        await AsyncStorage.setItem(this.LAST_TRACKED_SCREEN_KEY, details.screenName);
      }

      // Add to current session
      const currentSessionStr = await AsyncStorage.getItem(this.CURRENT_SESSION_KEY);
      if (currentSessionStr) {
        const session = JSON.parse(currentSessionStr) as UserSession;

        if (details?.screenName) {
          session.screensVisited.push(details.screenName);
        }
        if (details?.featureName) {
          session.features.push(details.featureName);
        }
        session.actionsCount += 1;

        await AsyncStorage.setItem(this.CURRENT_SESSION_KEY, JSON.stringify(session));
      }

      // Log to activity log
      const activity: UserActivityLog = {
        logId: `log_${Date.now()}_${Math.random().toString(36).substr(2, 9)}`,
        userId,
        timestamp: new Date().toISOString(),
        activityType,
        screenName: details?.screenName,
        featureName: details?.featureName,
        details,
      };

      const activityLog = await this.getActivityLog(userId);
      activityLog.push(activity);

      // Keep only last 1000 activities
      if (activityLog.length > 1000) {
        activityLog.splice(0, activityLog.length - 1000);
      }

      await AsyncStorage.setItem(
        `${this.ACTIVITY_LOG_KEY}_${userId}`,
        JSON.stringify(activityLog)
      );

      await this.enqueueActivityForSync(activity);

      if (activityType === 'feature_use' && details?.featureName) {
        const deviceInfo = await DeviceTrackingService.getDeviceInfo();
        if (deviceInfo) {
          await InstallationAnalyticsService.logFeatureUsage(
            userId,
            deviceInfo.deviceId,
            details.featureName,
            deviceInfo.appVersion
          );
        }
      }

      this.scheduleActivityFlush();
    } catch (error) {
      console.error('Error logging user activity:', error);
    }
  }

  /**
   * Track screen view
   */
  async trackScreenView(userId: string, screenName: string): Promise<void> {
    await this.logUserActivity(userId, 'screen_view', { screenName });
  }

  /**
   * Track feature usage
   */
  async trackFeatureUsage(userId: string, featureName: string, details?: any): Promise<void> {
    await this.logUserActivity(userId, 'feature_use', { featureName, ...details });
  }

  /**
   * Track user action
   */
  async trackUserAction(userId: string, actionName: string, details?: any): Promise<void> {
    await this.logUserActivity(userId, 'action', { actionName, ...details });
  }

  async trackApiHit(
    userId: string,
    endpoint: string,
    method: string,
    statusCode: number,
    durationMs: number,
    success: boolean
  ): Promise<void> {
    const signature = `${userId}|${method}|${endpoint}|${statusCode}|${success ? '1' : '0'}`;
    const now = Date.now();
    const lastTrackedAt = this.lastApiHitAt.get(signature) ?? 0;
    if (now - lastTrackedAt < this.API_HIT_THROTTLE_MS) {
      return;
    }

    this.lastApiHitAt.set(signature, now);

    await this.logUserActivity(userId, 'action', {
      featureName: 'api_hit',
      endpoint,
      method,
      statusCode,
      durationMs,
      success,
    });
  }

  async ensureActiveSession(userId: string): Promise<UserSession | null> {
    const currentSession = await this.getCurrentSession();
    if (currentSession && currentSession.userId === userId) {
      return currentSession;
    }

    const deviceInfo = await DeviceTrackingService.getDeviceInfo();
    if (!deviceInfo?.deviceId) {
      return null;
    }

    return this.startUserSession(userId, deviceInfo.deviceId);
  }

  async pauseCurrentSession(reason: string = 'app_background'): Promise<void> {
    const currentSession = await this.getCurrentSession();
    if (!currentSession) {
      return;
    }

    const token = await TokenService.getToken();
    const tokenExpired = token ? await TokenService.isTokenExpired() : true;

    if (token && !tokenExpired) {
      await this.logUserActivity(currentSession.userId, 'action', {
        featureName: 'session_pause',
        reason,
      });
    }

    const duration = Math.max(0, Date.now() - new Date(currentSession.startTime).getTime());
    await this.endUserSession(duration);
  }

  async getCurrentSession(): Promise<UserSession | null> {
    try {
      const session = await AsyncStorage.getItem(this.CURRENT_SESSION_KEY);
      return session ? JSON.parse(session) : null;
    } catch (error) {
      console.error('Error getting current session:', error);
      return null;
    }
  }

  async flushPendingActivities(limit: number = 20): Promise<void> {
    if (this.isFlushingActivities) {
      return;
    }

    this.isFlushingActivities = true;

    try {
      const queue = await this.getPendingActivityQueue();
      if (queue.length === 0) {
        return;
      }

      const processing = queue.slice(0, limit);
      const remaining = queue.slice(limit);

      for (const activity of processing) {
        try {
          await analyticsAPI.logActivity({
            logId: activity.logId,
            userId: activity.userId,
            activityType: activity.activityType,
            timestamp: activity.timestamp,
            screenName: activity.screenName,
            featureName: activity.featureName,
            details: activity.details,
          });
        } catch (error) {
          remaining.unshift(activity);
          break;
        }
      }

      await AsyncStorage.setItem(this.ACTIVITY_SYNC_QUEUE_KEY, JSON.stringify(remaining));

      if (remaining.length > 0) {
        this.scheduleActivityFlush(5000);
      }
    } catch (error) {
      console.error('Error flushing activity queue:', error);
    } finally {
      this.isFlushingActivities = false;
    }
  }

  /**
   * Get all sessions for a user
   */
  async getUserSessions(userId: string): Promise<UserSession[]> {
    try {
      const sessions = await AsyncStorage.getItem(this.USER_SESSIONS_KEY);
      if (!sessions) return [];

      const allSessions: UserSession[] = JSON.parse(sessions);
      return allSessions.filter((s) => s.userId === userId);
    } catch (error) {
      console.error('Error getting user sessions:', error);
      return [];
    }
  }

  /**
   * Get activity log for a user
   */
  async getActivityLog(userId: string): Promise<UserActivityLog[]> {
    try {
      const log = await AsyncStorage.getItem(`${this.ACTIVITY_LOG_KEY}_${userId}`);
      return log ? JSON.parse(log) : [];
    } catch (error) {
      console.error('Error getting activity log:', error);
      return [];
    }
  }

  /**
   * Check if user is returning (has sessions before today)
   */
  async isReturningUser(userId: string): Promise<boolean> {
    try {
      const sessions = await this.getUserSessions(userId);
      if (sessions.length <= 1) return false;

      // If more than one session, user is returning
      return true;
    } catch (error) {
      console.error('Error checking returning user:', error);
      return false;
    }
  }

  /**
   * Get user engagement metrics
   */
  async calculateEngagementMetrics(userId: string): Promise<UserEngagementMetrics> {
    try {
      const sessions = await this.getUserSessions(userId);
      const activityLog = await this.getActivityLog(userId);
      const deviceHistory = await DeviceTrackingService.getUserDeviceHistory(userId);

      if (sessions.length === 0) {
        throw new Error(`No sessions found for user ${userId}`);
      }

      // Calculate basic metrics
      const totalSessions = sessions.length;
      const totalSessionDuration = sessions.reduce((sum, s) => sum + (s.duration || 0), 0);
      const averageSessionDuration = totalSessionDuration / totalSessions;

      // Get date range
      const sessionDates = sessions.map((s) => new Date(s.startTime));
      const firstSessionDate = new Date(Math.min(...sessionDates.map((d) => d.getTime())));
      const lastSessionDate = new Date(Math.max(...sessionDates.map((d) => d.getTime())));

      // Calculate days active
      const daysActive = this.calculateDaysActive(sessions);

      // Calculate session frequency
      const sessionFrequency = this.calculateSessionFrequency(sessions);

      // Get most used features
      const mostUsedFeatures = this.getTopItems(
        sessions.flatMap((s) => s.features)
      );

      // Get most visited screens
      const mostVisitedScreens = this.getTopItems(
        sessions.flatMap((s) => s.screensVisited)
      );

      // Determine if returning user
      const isReturningUser = sessions.length > 1;

      // Determine user cohort
      const daysSinceInstall = Math.floor(
        (Date.now() - firstSessionDate.getTime()) / (1000 * 60 * 60 * 24)
      );
      const userCohort = this.determineCohort(daysSinceInstall);

      return {
        userId,
        totalSessions,
        totalSessionDuration,
        averageSessionDuration,
        lastSessionDate: lastSessionDate.toISOString(),
        firstSessionDate: firstSessionDate.toISOString(),
        daysActive,
        sessionFrequency,
        mostUsedFeatures,
        mostVisitedScreens,
        deviceCount: new Set(deviceHistory.map((d) => d.deviceId)).size,
        isReturningUser,
        userCohort,
      };
    } catch (error) {
      console.error('Error calculating engagement metrics:', error);
      throw error;
    }
  }

  /**
   * Update user retention tracking
   */
  async updateUserRetention(userId: string): Promise<UserRetention> {
    try {
      const deviceInfo = await DeviceTrackingService.getDeviceInfo();
      if (!deviceInfo) {
        throw new Error('Device info not found');
      }

      const retention: UserRetention = {
        userId,
        installationDate: deviceInfo.installationDate,
        daysSinceInstall: Math.floor(
          (Date.now() - new Date(deviceInfo.installationDate).getTime()) / (1000 * 60 * 60 * 24)
        ),
        isActive: true,
        lastActivityDate: new Date().toISOString(),
        retentionCohort: this.determineCohort(
          Math.floor(
            (Date.now() - new Date(deviceInfo.installationDate).getTime()) / (1000 * 60 * 60 * 24)
          )
        ),
      };

      // Save retention data
      const allRetention = await this.getRetentionData();
      const index = allRetention.findIndex((r) => r.userId === userId);
      if (index >= 0) {
        allRetention[index] = retention;
      } else {
        allRetention.push(retention);
      }

      await AsyncStorage.setItem(this.USER_RETENTION_KEY, JSON.stringify(allRetention));

      return retention;
    } catch (error) {
      console.error('Error updating user retention:', error);
      throw error;
    }
  }

  /**
   * Get all retention data
   */
  async getRetentionData(): Promise<UserRetention[]> {
    try {
      const data = await AsyncStorage.getItem(this.USER_RETENTION_KEY);
      return data ? JSON.parse(data) : [];
    } catch (error) {
      console.error('Error getting retention data:', error);
      return [];
    }
  }

  /**
   * Calculate days user was active (unique days with sessions)
   */
  private calculateDaysActive(sessions: UserSession[]): number {
    const uniqueDays = new Set(
      sessions.map((s) => new Date(s.startTime).toLocaleDateString())
    );
    return uniqueDays.size;
  }

  /**
   * Calculate session frequency based on last activity
   */
  private calculateSessionFrequency(
    sessions: UserSession[]
  ): 'daily' | 'weekly' | 'monthly' | 'inactive' {
    if (sessions.length === 0) return 'inactive';

    const lastSession = new Date(sessions[sessions.length - 1].startTime);
    const daysSinceLastSession = Math.floor(
      (Date.now() - lastSession.getTime()) / (1000 * 60 * 60 * 24)
    );

    if (daysSinceLastSession <= 1) return 'daily';
    if (daysSinceLastSession <= 7) return 'weekly';
    if (daysSinceLastSession <= 30) return 'monthly';
    return 'inactive';
  }

  /**
   * Get top N items from array
   */
  private getTopItems(
    items: string[],
    n: number = 5
  ): Array<{ name: string; count: number }> {
    const counts = items.reduce(
      (acc, item) => {
        acc[item] = (acc[item] || 0) + 1;
        return acc;
      },
      {} as Record<string, number>
    );

    return Object.entries(counts)
      .map(([name, count]) => ({ name, count }))
      .sort((a, b) => b.count - a.count)
      .slice(0, n);
  }

  /**
   * Determine user cohort based on days since install
   */
  private determineCohort(daysSinceInstall: number): string {
    if (daysSinceInstall < 1) return 'new';
    if (daysSinceInstall < 30) return 'month-1';
    if (daysSinceInstall < 90) return 'month-3';
    if (daysSinceInstall < 180) return 'month-6';
    if (daysSinceInstall < 365) return 'month-12';
    return 'longterm';
  }

  /**
   * Get user profile summary
   */
  async getUserProfile(userId: string): Promise<any> {
    try {
      const metrics = await this.calculateEngagementMetrics(userId);
      const retention = await this.updateUserRetention(userId);
      const activitiesCount = (await this.getActivityLog(userId)).length;

      return {
        userId,
        profile: {
          status: metrics.isReturningUser ? 'returning' : 'new',
          cohort: metrics.userCohort,
          engagement: {
            sessionCount: metrics.totalSessions,
            daysActive: metrics.daysActive,
            frequency: metrics.sessionFrequency,
            avgSessionDuration: `${Math.round(metrics.averageSessionDuration / 60000)}min`,
          },
          features: metrics.mostUsedFeatures,
          screens: metrics.mostVisitedScreens,
          devices: metrics.deviceCount,
          activities: activitiesCount,
          retention,
          firstSeen: metrics.firstSessionDate,
          lastSeen: metrics.lastSessionDate,
        },
      };
    } catch (error) {
      console.error('Error getting user profile:', error);
      throw error;
    }
  }

  /**
   * Clear user data (for logout/testing)
   */
  async clearUserData(userId: string): Promise<void> {
    try {
      await AsyncStorage.removeItem(this.CURRENT_SESSION_KEY);
      await AsyncStorage.removeItem(`${this.ACTIVITY_LOG_KEY}_${userId}`);
      await AsyncStorage.removeItem(this.ACTIVITY_SYNC_QUEUE_KEY);
      await AsyncStorage.removeItem(this.LAST_TRACKED_SCREEN_KEY);
    } catch (error) {
      console.error('Error clearing user data:', error);
    }
  }

  private scheduleActivityFlush(delayMs: number = 1500): void {
    if (this.flushTimer) {
      return;
    }

    this.flushTimer = setTimeout(() => {
      this.flushTimer = null;
      void this.flushPendingActivities();
    }, delayMs);
  }

  private async enqueueActivityForSync(activity: UserActivityLog): Promise<void> {
    const queue = await this.getPendingActivityQueue();
    queue.push(activity);

    if (queue.length > 500) {
      queue.splice(0, queue.length - 500);
    }

    await AsyncStorage.setItem(this.ACTIVITY_SYNC_QUEUE_KEY, JSON.stringify(queue));
  }

  private async getPendingActivityQueue(): Promise<UserActivityLog[]> {
    try {
      const queue = await AsyncStorage.getItem(this.ACTIVITY_SYNC_QUEUE_KEY);
      return queue ? JSON.parse(queue) : [];
    } catch (error) {
      console.error('Error getting pending activity queue:', error);
      return [];
    }
  }
}

export default new UserAnalyticsService();
