/**
 * Example: User Analytics Dashboard
 * Shows how to track returning users and display engagement metrics
 */

import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView, StyleSheet, Alert, FlatList } from 'react-native';
import { useUserAnalytics } from '../hooks/useUserAnalytics';
import UserAnalyticsService, { UserEngagementMetrics } from '../services/UserAnalyticsService';
import { Button } from '../components';

export const UserAnalyticsDashboard = () => {
  const {
    trackScreenView,
    trackFeature,
    trackAction,
    getUserEngagement,
    isReturningUser,
    isInitialized,
    userProfile,
    error,
  } = useUserAnalytics();

  const [metrics, setMetrics] = useState<UserEngagementMetrics | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (isInitialized) {
      // Track that user viewed this dashboard
      trackScreenView('UserAnalyticsDashboard');
    }
  }, [isInitialized]);

  const handleRefreshMetrics = async () => {
    setLoading(true);
    try {
      const engagementMetrics = await getUserEngagement();
      setMetrics(engagementMetrics);
      Alert.alert('Success', 'Metrics refreshed');
    } catch (err) {
      Alert.alert('Error', 'Failed to get metrics');
    } finally {
      setLoading(false);
    }
  };

  const handleTrackFeature = async () => {
    await trackFeature('LeaveRequest', { action: 'view_example' });
    Alert.alert('Tracked', 'Feature usage logged');
  };

  const handleTrackAction = async () => {
    await trackAction('button_click', { buttonName: 'example_button' });
    Alert.alert('Tracked', 'Action logged');
  };

  if (error) {
    return (
      <View style={styles.container}>
        <Text style={styles.errorText}>Analytics Error: {error}</Text>
      </View>
    );
  }

  if (!isInitialized) {
    return (
      <View style={styles.container}>
        <Text style={styles.loadingText}>Initializing user analytics...</Text>
      </View>
    );
  }

  return (
    <ScrollView style={styles.container}>
      {/* User Status Badge */}
      <View style={styles.statusBadge}>
        <Text style={styles.badgeText}>
          {isReturningUser ? '👤 RETURNING USER' : '✨ NEW USER'}
        </Text>
      </View>

      {/* User Profile Section */}
      {userProfile && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>👥 User Profile</Text>
          <View style={styles.profileBox}>
            <ProfileRow label="Status" value={userProfile.profile.status} />
            <ProfileRow label="Cohort" value={userProfile.profile.cohort} />
            <ProfileRow label="Devices" value={userProfile.profile.devices.toString()} />
            <ProfileRow label="Total Activities" value={userProfile.profile.activities} />
            <ProfileRow label="First Seen" value={new Date(userProfile.profile.firstSeen).toLocaleDateString()} />
            <ProfileRow label="Last Seen" value={new Date(userProfile.profile.lastSeen).toLocaleDateString()} />
          </View>
        </View>
      )}

      {/* Engagement Metrics Section */}
      {metrics && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>📊 Engagement Metrics</Text>
          <View style={styles.metricsBox}>
            <MetricCard
              label="Total Sessions"
              value={metrics.totalSessions.toString()}
              icon="📱"
            />
            <MetricCard
              label="Avg Session"
              value={`${Math.round(metrics.averageSessionDuration / 60000)} min`}
              icon="⏱️"
            />
            <MetricCard
              label="Active Days"
              value={metrics.daysActive.toString()}
              icon="📅"
            />
            <MetricCard
              label="Frequency"
              value={metrics.sessionFrequency}
              icon="📈"
            />
          </View>
        </View>
      )}

      {/* Usage Patterns Section */}
      {metrics && metrics.mostUsedFeatures.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>⭐ Most Used Features</Text>
          <View style={styles.listBox}>
            {metrics.mostUsedFeatures.map((feature, index) => (
              <View key={`${feature.name}-${index}`} style={styles.listItem}>
                <Text style={styles.featureName}>{index + 1}. {feature.name}</Text>
                <Text style={styles.featureCount}>{feature.count} times</Text>
              </View>
            ))}
          </View>
        </View>
      )}

      {/* Visited Screens Section */}
      {metrics && metrics.mostVisitedScreens.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>🖥️ Most Visited Screens</Text>
          <View style={styles.listBox}>
            {metrics.mostVisitedScreens.map((screen, index) => (
              <View key={`${screen.name}-${index}`} style={styles.listItem}>
                <Text style={styles.screenName}>{index + 1}. {screen.name}</Text>
                <Text style={styles.screenCount}>{screen.count} visits</Text>
              </View>
            ))}
          </View>
        </View>
      )}

      {/* User Retention Section */}
      {userProfile?.profile?.retention && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>📌 Retention Status</Text>
          <View style={styles.retentionBox}>
            <RetentionRow
              label="Days Since Install"
              value={userProfile.profile.retention.daysSinceInstall.toString()}
            />
            <RetentionRow
              label="Active Status"
              value={userProfile.profile.retention.isActive ? 'Active' : 'Inactive'}
            />
            <RetentionRow
              label="Last Activity"
              value={new Date(userProfile.profile.retention.lastActivityDate).toLocaleDateString()}
            />
            <RetentionRow
              label="Retention Cohort"
              value={userProfile.profile.retention.retentionCohort}
            />
          </View>
        </View>
      )}

      {/* Actions Section */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>⚙️ Actions</Text>

        <Button
          title="Refresh Metrics"
          onPress={handleRefreshMetrics}
          style={styles.actionButton}
          testID="refresh-metrics-btn"
        />

        <Button
          title="Track Feature Usage"
          onPress={handleTrackFeature}
          style={styles.actionButton}
          testID="track-feature-btn"
        />

        <Button
          title="Track Action"
          onPress={handleTrackAction}
          style={styles.actionButton}
          testID="track-action-btn"
        />
      </View>

      {/* Debug Info */}
      <View style={styles.debugSection}>
        <Text style={styles.debugTitle}>🔍 Debug Info</Text>
        <DebugInfo
          label="User Type"
          value={isReturningUser ? 'Returning' : 'New'}
        />
        <DebugInfo
          label="Analytics Initialized"
          value={isInitialized ? 'Yes' : 'No'}
        />
        {userProfile && (
          <DebugInfo
            label="Sessions Count"
            value={userProfile.profile.engagement.sessionCount}
          />
        )}
      </View>
    </ScrollView>
  );
};

/**
 * Profile Row Component
 */
const ProfileRow = ({ label, value }: { label: string; value: any }) => (
  <View style={styles.profileRow}>
    <Text style={styles.profileLabel}>{label}:</Text>
    <Text style={styles.profileValue}>{value}</Text>
  </View>
);

/**
 * Metric Card Component
 */
const MetricCard = ({ label, value, icon }: { label: string; value: string; icon: string }) => (
  <View style={styles.metricCard}>
    <Text style={styles.metricIcon}>{icon}</Text>
    <Text style={styles.metricLabel}>{label}</Text>
    <Text style={styles.metricValue}>{value}</Text>
  </View>
);

/**
 * Retention Row Component
 */
const RetentionRow = ({ label, value }: { label: string; value: string }) => (
  <View style={styles.retentionRow}>
    <Text style={styles.retentionLabel}>{label}:</Text>
    <Text style={styles.retentionValue}>{value}</Text>
  </View>
);

/**
 * Debug Info Component
 */
const DebugInfo = ({ label, value }: { label: string; value: any }) => (
  <View style={styles.debugItem}>
    <Text style={styles.debugLabel}>{label}:</Text>
    <Text style={styles.debugValue}>{value}</Text>
  </View>
);

const styles = StyleSheet.create({
  container: {
    flex: 1,
    padding: 16,
    backgroundColor: '#f5f5f5',
  },
  statusBadge: {
    backgroundColor: '#e8f5e9',
    borderRadius: 8,
    padding: 12,
    marginBottom: 16,
    borderLeftWidth: 4,
    borderLeftColor: '#4caf50',
  },
  badgeText: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#2e7d32',
    textAlign: 'center',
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
  profileBox: {
    backgroundColor: '#fff',
    borderRadius: 8,
    padding: 12,
    elevation: 1,
  },
  profileRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  profileLabel: {
    fontWeight: '600',
    color: '#555',
  },
  profileValue: {
    color: '#333',
  },
  metricsBox: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
    justifyContent: 'space-between',
  },
  metricCard: {
    width: '48%',
    backgroundColor: '#fff',
    borderRadius: 8,
    padding: 12,
    alignItems: 'center',
    elevation: 1,
  },
  metricIcon: {
    fontSize: 28,
    marginBottom: 4,
  },
  metricLabel: {
    fontSize: 12,
    color: '#666',
    marginBottom: 4,
  },
  metricValue: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#333',
  },
  listBox: {
    backgroundColor: '#fff',
    borderRadius: 8,
    padding: 12,
    elevation: 1,
  },
  listItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  featureName: {
    fontWeight: '500',
    color: '#333',
  },
  featureCount: {
    color: '#007AFF',
    fontWeight: 'bold',
  },
  screenName: {
    fontWeight: '500',
    color: '#333',
  },
  screenCount: {
    color: '#FF9800',
    fontWeight: 'bold',
  },
  retentionBox: {
    backgroundColor: '#fff',
    borderRadius: 8,
    padding: 12,
    elevation: 1,
  },
  retentionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#eee',
  },
  retentionLabel: {
    fontWeight: '600',
    color: '#555',
  },
  retentionValue: {
    color: '#4caf50',
    fontWeight: 'bold',
  },
  actionButton: {
    marginBottom: 10,
    backgroundColor: '#007AFF',
  },
  debugSection: {
    backgroundColor: '#f5f5f5',
    borderRadius: 8,
    padding: 12,
    marginBottom: 20,
    borderDashedColor: '#ccc',
    borderWidth: 1,
  },
  debugTitle: {
    fontWeight: 'bold',
    marginBottom: 8,
    color: '#666',
  },
  debugItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  debugLabel: {
    color: '#666',
    fontSize: 12,
  },
  debugValue: {
    color: '#333',
    fontSize: 12,
    fontWeight: '500',
  },
  loadingText: {
    fontSize: 16,
    color: '#666',
    textAlign: 'center',
    marginTop: 20,
  },
  errorText: {
    color: 'red',
    fontSize: 14,
    textAlign: 'center',
    marginTop: 20,
  },
});

export default UserAnalyticsDashboard;
