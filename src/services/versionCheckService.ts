/**
 * Version Check Service
 * Checks the store directly for a newer version when the app opens.
 */

import Constants from 'expo-constants';
import * as Application from 'expo-application';
import {checkVersion} from 'react-native-check-version';
import {Platform, Linking} from 'react-native';
import SessionGuardService from './SessionGuardService';

export interface VersionInfo {
  currentVersion: string;
  latestVersion: string;
  updateRequired: boolean;
  updateAvailable: boolean;
  updateUrl?: string;
  releaseNotes?: string;
  forceUpdate?: boolean;
  updateType?: string;
}

class VersionCheckService {
  private readonly fallbackAndroidPackage = 'testaspire.one.com';
  private readonly fallbackAndroidStoreUrl =
    'https://play.google.com/store/apps/details?id=testaspire.one.com&hl=en_IN';

  /**
   * Get current app version from native app metadata when available.
   */
  getCurrentVersion(): string {
    return (
      Application.nativeApplicationVersion ||
      Constants.expoConfig?.version ||
      '1.0.0'
    );
  }

  /**
   * Get build number (versionCode for Android)
   */
  getBuildNumber(): string {
    return (
      Application.nativeBuildVersion ||
      Constants.expoConfig?.android?.versionCode?.toString() ||
      '1'
    );
  }

  /**
   * Resolve app identifier for store lookups.
   */
  private getBundleId(): string | undefined {
    if (Platform.OS === 'android') {
      return (
        Application.applicationId ||
        Constants.expoConfig?.android?.package ||
        this.fallbackAndroidPackage
      );
    }

    return (
      Application.applicationId || Constants.expoConfig?.ios?.bundleIdentifier
    );
  }

  /**
   * Check for app updates from Play Store / App Store.
   */
  async checkForUpdates(): Promise<VersionInfo> {
    const currentVersion = this.getCurrentVersion();
    const bundleId = this.getBundleId();
    const platform = Platform.OS;

    try {
      console.log('[VersionCheck] Checking store for updates...', {
        bundleId,
        currentVersion,
        platform,
      });

      const result = await checkVersion({
        bundleId,
        currentVersion,
        country: 'in',
        platform,
      });

      const versionInfo: VersionInfo = {
        currentVersion,
        latestVersion: result.version || currentVersion,
        updateRequired: false,
        updateAvailable: Boolean(result.needsUpdate),
        updateUrl: result.url || this.getStoreUrl(),
        releaseNotes: result.notes,
        forceUpdate: false,
        updateType: result.updateType,
      };

      console.log('[VersionCheck] Store version info:', versionInfo);
      return versionInfo;
    } catch (error) {
      console.error('[VersionCheck] Error checking store version:', error);

      return {
        currentVersion,
        latestVersion: currentVersion,
        updateRequired: false,
        updateAvailable: false,
        updateUrl: this.getStoreUrl(),
        forceUpdate: false,
      };
    }
  }

  /**
   * Get Play Store or App Store URL for the app
   */
  getStoreUrl(): string {
    if (Platform.OS === 'android') {
      const bundleId = this.getBundleId() || this.fallbackAndroidPackage;
      return `market://details?id=${bundleId}`;
    }

    return 'itms-apps://itunes.apple.com/app/id<YOUR_APP_STORE_ID>';
  }

  /**
   * Open the app in Play Store / App Store
   */
  async openStore(): Promise<void> {
    const url = this.getStoreUrl();

    try {
      const supported = await Linking.canOpenURL(url);

      if (supported) {
        await SessionGuardService.runExternalActivity(
          'application_store_viewer',
          () => Linking.openURL(url),
        );
      } else {
        const webUrl =
          Platform.OS === 'android'
            ? this.fallbackAndroidStoreUrl
            : `https://apps.apple.com/app/id<YOUR_APP_STORE_ID>`;

        await SessionGuardService.runExternalActivity(
          'application_store_viewer',
          () => Linking.openURL(webUrl),
        );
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
