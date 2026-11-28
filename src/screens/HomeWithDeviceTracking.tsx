/**
 * Example: Integration in Home Screen
 * Shows how to use device tracking and analytics in your screens
 */

import React, { useEffect } from 'react';
import { View, Text, ScrollView, StyleSheet, Alert } from 'react-native';
import { useDeviceTracking } from '../hooks/useDeviceTracking';
import { Button } from '../components';

export const HomeWithDeviceTracking = () => {
  const {
    deviceInfo,
    isDuplicate,
    userDevices,
    isInitialized,
    error,
    logFeature,
    syncAnalytics,
    getAnalyticsSummary,
  } = useDeviceTracking();

  // Example: Log feature usage when user accesses a features
  useEffect(() => {
    if (isInitialized) {
      logFeature('home_screen_viewed');
    }
  }, [isInitialized]);

  const handleLeaveRequestClick = async () => {
    // Log the feature usage
    await logFeature('leave_request_initiated');
    // Navigate to leave request screen
  };

  const handleSyncAnalytics = async () => {
    // Example API call - replace with your actual API
    const success = await syncAnalytics(async (events) => {
      // Simulated API call
      console.log('Sending events to backend:', events);
      return { success: true };
    });

    if (success) {
      Alert.alert('Success', 'Analytics synced with server');
    } else {
      Alert.alert('Error', 'Failed to sync analytics');
    }
  };

  const handleViewAnalytics = async () => {
    const summary = await getAnalyticsSummary();
    console.log('Analytics Summary:', summary);
    Alert.alert('Analytics', JSON.stringify(summary, null, 2));
  };

  if (error) {
    return (
      <View style={styles.container}>
        <Text style={styles.errorText}>Device tracking error: {error}</Text>
      </View>
    );
  }

  if (!isInitialized) {
    return (
      <View style={styles.container}>
        <Text style={styles.loadingText}>Initializing device tracking...</Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container}>
      {/* Duplicate Installation Warning */}
      {isDuplicate && (
        <View style={styles.warningBox}>
          <Text style={styles.warningTitle}>⚠️ Duplicate Installation</Text>
          <Text style={styles.warningText}>
            The same version of this app is already installed on this device. 
            This may indicate a reinstallation or cache issue.
          </Text>
        </View>
      )}

      {/* Device Information Section */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>📱 Device Information</Text>
        <View style={styles.infoBox}>
          <InfoRow label="Device ID" value={deviceInfo?.deviceId || 'N/A'} />
          <InfoRow label="OS Type" value={deviceInfo?.osType || 'N/A'} />
          <InfoRow label="OS Version" value={deviceInfo?.osVersion || 'N/A'} />
          <InfoRow label="App Version" value={deviceInfo?.appVersion || 'N/A'} />
          <InfoRow label="Device Model" value={deviceInfo?.deviceModel || 'N/A'} />
          <InfoRow label="Screen Size" value={deviceInfo?.screenSize || 'N/A'} />
        </View>
      </View>

      {/* Installation History Section */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>📦 Installation History</Text>
        <View style={styles.infoBox}>
          <InfoRow label="Total Devices" value={userDevices.length.toString()} />
          <InfoRow 
            label="Installation Date" 
            value={deviceInfo?.installationDate ? new Date(deviceInfo.installationDate).toLocaleDateString() : 'N/A'} 
          />
          <InfoRow 
            label="Last Active" 
            value={deviceInfo?.lastActiveDate ? new Date(deviceInfo.lastActiveDate).toLocaleDateString() : 'N/A'} 
          />
          <InfoRow 
            label="New Installation" 
            value={deviceInfo?.isNewInstallation ? 'Yes' : 'No'} 
          />
        </View>
      </View>

      {/* Devices List */}
      {userDevices.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>🔗 All Your Devices</Text>
          <View style={styles.devicesList}>
            {userDevices.map((device, index) => (
              <View key={`${device.deviceId}-${index}`} style={styles.deviceItem}>
                <Text style={styles.deviceItemText}>
                  Device {index + 1}: {device.deviceId.substring(0, 12)}...
                </Text>
                <Text style={styles.deviceItemMeta}>
                  Version: {device.version} • {device.status}
                </Text>
                <Text style={styles.deviceItemMeta}>
                  {new Date(device.timestamp).toLocaleDateString()}
                </Text>
              </View>
            ))}
          </View>
        </View>
      )}

      {/* Actions Section */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>⚙️ Actions</Text>
        
        <Button
          title="Sync Analytics with Server"
          onPress={handleSyncAnalytics}
          style={styles.actionButton}
          testID="sync-analytics-btn"
        />

        <Button
          title="View Analytics Summary"
          onPress={handleViewAnalytics}
          style={styles.actionButton}
          testID="view-analytics-btn"
        />

        <Button
          title="Log Feature Usage"
          onPress={() => logFeature('manual_action_logged')}
          style={styles.actionButton}
          testID="log-feature-btn"
        />
      </View>

      {/* Feature Quick Links */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>🚀 Quick Actions</Text>
        
        <Button
          title="Leave Request"
          onPress={handleLeaveRequestClick}
          style={styles.quickActionButton}
        />
        
        <Button
          title="Purchase Order"
          onPress={() => logFeature('purchase_order_viewed')}
          style={styles.quickActionButton}
        />

        <Button
          title="Sales Order"
          onPress={() => logFeature('sales_order_viewed')}
          style={styles.quickActionButton}
        />
      </View>

      {/* Footer Info */}
      <View style={styles.footer}>
        <Text style={styles.footerText}>
          Device tracking enabled ✅
        </Text>
        <Text style={styles.footerText}>
          All user interactions are tracked for analytics
        </Text>
      </View>
    </ScrollView>
  );
};

/**
 * Info Row Component
 * Displays label-value pairs in a formatted row
 */
const InfoRow = ({ label, value }: { label: string; value: string }) => (
  <View style={styles.infoRow}>
    <Text style={styles.infoLabel}>{label}:</Text>
    <Text style={styles.infoValue}>{value}</Text>
  </View>
);

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 16,
    backgroundColor: '#f5f5f5',
  },
  warningBox: {
    backgroundColor: '#fff3cd',
    borderLeftWidth: 4,
    borderLeftColor: '#ffc107',
    padding: 12,
    marginBottom: 16,
    borderRadius: 4,
  },
  warningTitle: {
    fontWeight: 'bold',
    marginBottom: 4,
    color: '#856404',
  },
  warningText: {
    color: '#856404',
    fontSize: 12,
  },
  section: {
    marginBottom: 20,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    marginBottom: 12,
    color: '#333',
  },
  infoBox: {
    backgroundColor: '#fff',
    borderRadius: 8,
    padding: 12,
    elevation: 1,
  },
  infoRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  infoLabel: {
    fontWeight: '600',
    color: '#555',
  },
  infoValue: {
    color: '#333',
    flex: 1,
    textAlign: 'right',
  },
  devicesList: {
    gap: 10,
  },
  deviceItem: {
    backgroundColor: '#fff',
    padding: 12,
    borderRadius: 8,
    marginBottom: 8,
    borderLeftWidth: 4,
    borderLeftColor: '#007AFF',
  },
  deviceItemText: {
    fontWeight: '600',
    marginBottom: 4,
    color: '#333',
  },
  deviceItemMeta: {
    fontSize: 12,
    color: '#666',
  },
  actionButton: {
    marginBottom: 10,
    backgroundColor: '#007AFF',
  },
  quickActionButton: {
    marginBottom: 10,
    backgroundColor: '#34C759',
  },
  footer: {
    padding: 16,
    backgroundColor: '#e8f5e9',
    borderRadius: 8,
    marginBottom: 20,
  },
  footerText: {
    color: '#2e7d32',
    fontSize: 12,
    marginBottom: 4,
  },
  loadingText: {
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
  },
  errorText: {
    color: 'red',
    fontSize: 14,
    textAlign: 'center',
  },
});

export default HomeWithDeviceTracking;
