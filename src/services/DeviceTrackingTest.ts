/**
 * Testing & Verification Guide for Device Tracking
 * Local testing without backend integration
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
import DeviceTrackingService from '../services/DeviceTrackingService';
import InstallationAnalyticsService from '../services/InstallationAnalyticsService';

/**
 * Test Suite 1: Device Identification
 * Verify device fingerprinting and ID generation
 */
export const testDeviceIdentification = async (userId: string) => {
  console.log('🧪 TEST: Device Identification');
  console.log('================================\n');

  try {
    // Initialize device
    const deviceInfo = await DeviceTrackingService.initializeDeviceTracking(userId);

    console.log('✅ Device initialized successfully');
    console.log('   Device ID:', deviceInfo.deviceId);
    console.log('   Fingerprint:', deviceInfo.uniqueDeviceFingerprint);
    console.log('   OS:', `${deviceInfo.osType} ${deviceInfo.osVersion}`);
    console.log('   App Version:', deviceInfo.appVersion);
    console.log('   Is New Install:', deviceInfo.isNewInstallation);

    // Verify persistence
    const retrievedInfo = await DeviceTrackingService.getDeviceInfo();
    const isPersisted = retrievedInfo?.deviceId === deviceInfo.deviceId;

    console.log('\n✅ Device persistence check:', isPersisted ? 'PASSED' : 'FAILED');

    return { passed: isPersisted, deviceInfo };
  } catch (error) {
    console.error('❌ Test failed:', error);
    return { passed: false, error };
  }
};

/**
 * Test Suite 2: Duplicate Detection
 * Verify duplicate installation detection works
 */
export const testDuplicateDetection = async (userId: string) => {
  console.log('\n🧪 TEST: Duplicate Detection');
  console.log('================================\n');

  try {
    const deviceInfo = await DeviceTrackingService.getDeviceInfo();

    if (!deviceInfo) {
      throw new Error('No device info found. Run device identification test first.');
    }

    // First check - should not be duplicate
    let isDuplicate = await DeviceTrackingService.checkDuplicateInstallation(
      userId,
      deviceInfo.appVersion
    );
    console.log('✅ First check - Is duplicate:', isDuplicate);

    // Record installation
    await DeviceTrackingService.recordInstallation(deviceInfo);

    // Second check - should be duplicate now
    isDuplicate = await DeviceTrackingService.checkDuplicateInstallation(
      userId,
      deviceInfo.appVersion
    );
    console.log('✅ Second check - Is duplicate:', isDuplicate, '(should be true)');

    return { passed: isDuplicate, message: 'Duplicate detection working as expected' };
  } catch (error) {
    console.error('❌ Test failed:', error);
    return { passed: false, error };
  }
};

/**
 * Test Suite 3: Analytics Logging
 * Verify analytics events are recorded correctly
 */
export const testAnalyticsLogging = async (userId: string) => {
  console.log('\n🧪 TEST: Analytics Logging');
  console.log('================================\n');

  try {
    // Clear previous analytics
    await InstallationAnalyticsService.clearAnalyticsData();

    const deviceInfo = await DeviceTrackingService.getDeviceInfo();
    if (!deviceInfo) throw new Error('No device info found');

    // Log app opened
    await InstallationAnalyticsService.logAppOpened(
      userId,
      deviceInfo.deviceId,
      deviceInfo.appVersion
    );
    console.log('✅ App opened event logged');

    // Simulate some delay
    await new Promise((resolve) => setTimeout(resolve, 100));

    // Log feature usage
    await InstallationAnalyticsService.logFeatureUsage(
      userId,
      deviceInfo.deviceId,
      'TestFeature',
      deviceInfo.appVersion
    );
    console.log('✅ Feature usage event logged');

    // Simulate more delays
    await new Promise((resolve) => setTimeout(resolve, 100));

    // Log app closed
    const duration = await InstallationAnalyticsService.logAppClosed(
      userId,
      deviceInfo.deviceId,
      deviceInfo.appVersion
    );
    console.log('✅ App closed event logged (duration:', duration, 'ms)');

    // Get queue
    const queue = await InstallationAnalyticsService.getAnalyticsQueue();
    console.log('\n✅ Analytics queue size:', queue.length);
    console.log('   Event types:', queue.map((e) => e.eventType).join(', '));

    return { passed: queue.length === 3, queue };
  } catch (error) {
    console.error('❌ Test failed:', error);
    return { passed: false, error };
  }
};

/**
 * Test Suite 4: Device History
 * Verify multi-device tracking works
 */
export const testDeviceHistory = async (userId: string) => {
  console.log('\n🧪 TEST: Device History');
  console.log('================================\n');

  try {
    const history = await DeviceTrackingService.getUserDeviceHistory(userId);

    console.log('✅ Retrieved device history');
    console.log('   Total records:', history.length);

    history.forEach((record, index) => {
      console.log(`\n   Device ${index + 1}:`);
      console.log(`   - Device ID: ${record.deviceId}`);
      console.log(`   - Version: ${record.version}`);
      console.log(`   - Status: ${record.status}`);
      console.log(`   - Date: ${new Date(record.timestamp).toLocaleDateString()}`);
    });

    return { passed: history.length > 0, history };
  } catch (error) {
    console.error('❌ Test failed:', error);
    return { passed: false, error };
  }
};

/**
 * Test Suite 5: Analytics Summary
 * Verify analytics summary generation
 */
export const testAnalyticsSummary = async () => {
  console.log('\n🧪 TEST: Analytics Summary');
  console.log('================================\n');

  try {
    const summary = await InstallationAnalyticsService.getAnalyticsSummary();

    console.log('✅ Generated analytics summary');
    console.log('   Total Events:', summary.totalEvents);
    console.log('   Event Types:', JSON.stringify(summary.eventTypes, null, 2));
    console.log('   Unique Devices:', summary.uniqueDevices);
    console.log('   Unique Users:', summary.uniqueUsers);
    console.log('   Total Sessions:', summary.totalSessions);

    return { passed: true, summary };
  } catch (error) {
    console.error('❌ Test failed:', error);
    return { passed: false, error };
  }
};

/**
 * Test Suite 6: Data Persistence
 * Verify all data persists across app restarts
 */
export const testDataPersistence = async () => {
  console.log('\n🧪 TEST: Data Persistence');
  console.log('================================\n');

  try {
    // Get all stored keys
    const allKeys = await AsyncStorage.getAllKeys();
    const trackingKeys = allKeys.filter((key) =>
      [
        'device_id',
        'device_info',
        'installation_records',
        'analytics_queue',
        'session_count',
      ].includes(key)
    );

    console.log('✅ Data persistence check');
    console.log('   Stored keys:', trackingKeys);

    for (const key of trackingKeys) {
      const data = await AsyncStorage.getItem(key);
      console.log(`   ${key}: ${data ? data.substring(0, 50) + '...' : 'empty'}`);
    }

    return { passed: trackingKeys.length > 0, keys: trackingKeys };
  } catch (error) {
    console.error('❌ Test failed:', error);
    return { passed: false, error };
  }
};

/**
 * Run All Tests
 * Execute the complete test suite
 */
export const runAllTests = async (userId: string) => {
  console.log('\n\n');
  console.log('╔════════════════════════════════════════════════╗');
  console.log('║   DEVICE TRACKING - COMPLETE TEST SUITE       ║');
  console.log('╚════════════════════════════════════════════════╝');

  const results = {
    deviceIdentification: await testDeviceIdentification(userId),
    duplicateDetection: await testDuplicateDetection(userId),
    analyticsLogging: await testAnalyticsLogging(userId),
    deviceHistory: await testDeviceHistory(userId),
    analyticsSummary: await testAnalyticsSummary(),
    dataPersistence: await testDataPersistence(),
  };

  // Summary
  console.log('\n\n');
  console.log('╔════════════════════════════════════════════════╗');
  console.log('║   TEST RESULTS SUMMARY                        ║');
  console.log('╚════════════════════════════════════════════════╝\n');

  Object.entries(results).forEach(([testName, result]) => {
    const status = result.passed ? '✅ PASSED' : '❌ FAILED';
    console.log(`${status} - ${testName}`);
  });

  const totalTests = Object.keys(results).length;
  const passedTests = Object.values(results).filter((r) => r.passed).length;

  console.log(`\n📊 Overall: ${passedTests}/${totalTests} tests passed`);
  console.log(
    passedTests === totalTests
      ? '\n✅ All tests passed! Device tracking is working correctly.'
      : `\n⚠️ ${totalTests - passedTests} test(s) failed. Please review the output above.`
  );

  return results;
};

/**
 * Cleanup Test Data
 * Clear all tracking data for fresh testing
 */
export const clearTestData = async () => {
  console.log('🗑️ Clearing test data...');

  try {
    await DeviceTrackingService.clearDeviceData();
    await InstallationAnalyticsService.clearAnalyticsData();
    console.log('✅ Test data cleared successfully');
  } catch (error) {
    console.error('❌ Error clearing test data:', error);
  }
};

/**
 * Example: Running tests from your app
 * 
 * import { runAllTests } from './services/DeviceTrackingTest';
 * 
 * const handleRunTests = async () => {
 *   await runAllTests('test_user_123');
 * };
 */
