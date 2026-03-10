/**
 * Version Check Service
 * Checks if a new version of the app is available and prompts user to update
 */

import Constants from 'expo-constants';
import { Platform, Linking } from 'react-native';
import ApiService from './api';

export interface VersionInfo {
  currentVersion: string;
  latestVersion: string;
  updateRequired: boolean;
  updateAvailable: boolean;
  updateUrl?: string;
  releaseNotes?: string;
  forceUpdate?: boolean;
}

class VersionCheckService {
  /**
   * Get current app version from app.json
   */
  getCurrentVersion(): string {
    return Constants.expoConfig?.version || '1.0.0';
  }

  /**
   * Get build number (versionCode for Android)
   */
  getBuildNumber(): string {
    return Constants.expoConfig?.android?.versionCode?.toString() || '1';
  }

  /**
   * Check for app updates from backend API
   * Your backend should have an endpoint that returns latest version info
   */
  async checkForUpdates(): Promise<VersionInfo> {
    try {
      const currentVersion = this.getCurrentVersion();
      const platform = Platform.OS;

      console.log('[VersionCheck] Checking for updates...', {
        currentVersion,
        platform,
      });

      // Call your backend API to get latest version info
      const response = await ApiService.get('/app/version/check', {
        params: {
          current_version: currentVersion,
          platform: platform,
        },
      });

      if (response.success && response.data) {
        const versionInfo: VersionInfo = {
          currentVersion,
          latestVersion: response.data.latest_version,
          updateRequired: response.data.force_update || false,
          updateAvailable: this.compareVersions(currentVersion, response.data.latest_version) < 0,
          updateUrl: response.data.update_url || this.getStoreUrl(),
          releaseNotes: response.data.release_notes,
          forceUpdate: response.data.force_update || false,
        };

        console.log('[VersionCheck] Version info:', versionInfo);
        return versionInfo;
      }

      // If backend doesn't respond, return no update available
      return {
        currentVersion,
        latestVersion: currentVersion,
        updateRequired: false,
        updateAvailable: false,
      };
    } catch (error) {
      console.error('[VersionCheck] Error checking for updates:', error);
      
      // Return no update on error
      return {
        currentVersion: this.getCurrentVersion(),
        latestVersion: this.getCurrentVersion(),
        updateRequired: false,
        updateAvailable: false,
      };
    }
  }

  /**
   * Compare two version strings (semantic versioning)
   * Returns: -1 if v1 < v2, 0 if v1 === v2, 1 if v1 > v2
   */
  private compareVersions(v1: string, v2: string): number {
    const parts1 = v1.split('.').map(Number);
    const parts2 = v2.split('.').map(Number);

    for (let i = 0; i < Math.max(parts1.length, parts2.length); i++) {
      const part1 = parts1[i] || 0;
      const part2 = parts2[i] || 0;

      if (part1 < part2) return -1;
      if (part1 > part2) return 1;
    }

    return 0;
  }

  /**
   * Get Play Store or App Store URL for the app
   */
  getStoreUrl(): string {
    if (Platform.OS === 'android') {
      // Internal testing URL (replace with market:// URL when published to production)
      // Production URL format: market://details?id=testaspire.one.com
      return 'https://play.google.com/apps/internaltest/4701533552178048234';
    } else {
      // For iOS - replace with your App Store ID
      return 'itms-apps://itunes.apple.com/app/id<YOUR_APP_STORE_ID>';
    }
  }

  /**
   * Open the app in Play Store / App Store
   */
  async openStore(): Promise<void> {
    const url = this.getStoreUrl();
    
    try {
      const supported = await Linking.canOpenURL(url);
      
      if (supported) {
        await Linking.openURL(url);
      } else {
        // Fallback to web URL if market:// doesn't work
        const webUrl = Platform.OS === 'android'
          ? `https://play.google.com/store/apps/details?id=${Constants.expoConfig?.android?.package}`
          : `https://apps.apple.com/app/id<YOUR_APP_STORE_ID>`;
        
        await Linking.openURL(webUrl);
      }
    } catch (error) {
      console.error('[VersionCheck] Error opening store:', error);
    }
  }

  /**
   * Check if update check should be performed (e.g., not too frequent)
   * You can implement throttling logic here
   */
  shouldCheckForUpdates(): boolean {
    // Check once per day or app launch
    // You can store last check time in AsyncStorage
    return true;
  }
}

export default new VersionCheckService();
