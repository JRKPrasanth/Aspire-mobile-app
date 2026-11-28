import React, {useEffect, useMemo, useState} from 'react';
import {Animated, Pressable, StyleSheet, View} from 'react-native';
import {LinearGradient} from 'expo-linear-gradient';
import {Ionicons} from '@expo/vector-icons';
import {useNavigation} from '@react-navigation/core';

import {Block, Text} from '../components';
import {useAppInsets} from '../hooks/useAppInsets';
import {useTheme} from '../hooks';
import PermissionService from '../services/permissionService';
import SessionGuardService from '../services/SessionGuardService';

const ScaleCard = ({onPress, style, children}: {onPress: () => void; style?: any; children: React.ReactNode}) => {
  const scale = React.useRef(new Animated.Value(1)).current;

  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => Animated.spring(scale, {toValue: 1.03, useNativeDriver: true, speed: 50, bounciness: 5}).start()}
      onPressOut={() => Animated.spring(scale, {toValue: 1, useNativeDriver: true, speed: 50, bounciness: 5}).start()}
      style={style}>
      <Animated.View style={{transform: [{scale}]}}>{children}</Animated.View>
    </Pressable>
  );
};

type ReportCard = {
  screen: string;
  title: string;
  subtitle: string;
  icon: string;
  badgeColor: string;
};

const SalesMisHub = () => {
  const navigation = useNavigation();
  const {sizes} = useTheme();
  const {statusBarHeight, bottomBarHeight} = useAppInsets();
  const [permissionsLoaded, setPermissionsLoaded] = useState(false);

  const globalReports = useMemo<ReportCard[]>(
    () => [
      {screen: 'GlobalMisMonthwise', title: 'Month Wise', subtitle: 'Compare FY totals month by month.', icon: 'calendar-outline', badgeColor: '#14B8A6'},
      {screen: 'GlobalMisZonewise', title: 'Zone Wise', subtitle: 'Track zone-wise performance and growth.', icon: 'map-outline', badgeColor: '#3B82F6'},
      {screen: 'GlobalMisRegionwise', title: 'Region Wise', subtitle: 'Track region-wise performance and growth.', icon: 'compass-outline', badgeColor: '#8B5CF6'},
      {screen: 'GlobalMisProductwise', title: 'Product Wise', subtitle: 'Division and product sales growth view.', icon: 'cube-outline', badgeColor: '#F59E0B'},
      {screen: 'GlobalMisSalesTrend', title: 'Sales Trend', subtitle: 'Monthly zone and region sales matrix.', icon: 'pulse-outline', badgeColor: '#0EA5E9'},
      {screen: 'GlobalMisDistributorTrend', title: 'Distributor Trend', subtitle: 'Monthly distributor sales matrix.', icon: 'git-compare-outline', badgeColor: '#E11D48'},
      {screen: 'GlobalMisDistributorWise', title: 'Distributor Wise', subtitle: 'State and product level distributor growth.', icon: 'people-outline', badgeColor: '#F97316'},
    ],
    [],
  );

  const businessReports = useMemo<ReportCard[]>(
    () => [
      {screen: 'BusinessMisZonewise', title: 'Business Zone Wise', subtitle: 'Zone and region business brief metrics.', icon: 'briefcase-outline', badgeColor: '#2563EB'},
      {screen: 'BusinessMisStatewise', title: 'Business State Wise', subtitle: 'State and region business brief metrics.', icon: 'flag-outline', badgeColor: '#059669'},
      {screen: 'BusinessMisPersonwise', title: 'Product Productivity', subtitle: 'Per-product productivity with lighter payloads.', icon: 'flask-outline', badgeColor: '#D97706'},
    ],
    [],
  );

  useEffect(() => {
    SessionGuardService.markActivity('sales_mis_hub_loaded');
    const timer = setInterval(() => {
      SessionGuardService.markActivity('sales_mis_hub_view');
    }, 30000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    const loadPermissions = async () => {
      await PermissionService.loadEmployeeAccess();
      setPermissionsLoaded(true);
    };

    loadPermissions();
  }, []);

  const accessibleGlobalReports = useMemo(
    () =>
      globalReports.filter(item => {
        switch (item.screen) {
          case 'GlobalMisMonthwise':
            return PermissionService.canAccessGlobalMisMonthwise();
          case 'GlobalMisZonewise':
            return PermissionService.canAccessGlobalMisZonewise();
          case 'GlobalMisRegionwise':
            return PermissionService.canAccessGlobalMisRegionwise();
          case 'GlobalMisProductwise':
            return PermissionService.canAccessGlobalMisProductwise();
          case 'GlobalMisSalesTrend':
            return PermissionService.canAccessGlobalMisSalesTrend();
          case 'GlobalMisDistributorTrend':
            return PermissionService.canAccessGlobalMisDistributorTrend();
          case 'GlobalMisDistributorWise':
            return PermissionService.canAccessGlobalMisDistributorWise();
          default:
            return false;
        }
      }),
    [globalReports, permissionsLoaded],
  );

  const accessibleBusinessReports = useMemo(
    () =>
      businessReports.filter(item => {
        switch (item.screen) {
          case 'BusinessMisZonewise':
            return PermissionService.canAccessBusinessMisZonewise();
          case 'BusinessMisStatewise':
            return PermissionService.canAccessBusinessMisStatewise();
          case 'BusinessMisPersonwise':
            return PermissionService.canAccessBusinessMisPersonwise();
          default:
            return false;
        }
      }),
    [businessReports, permissionsLoaded],
  );

  const renderSection = (title: string, reports: ReportCard[]) => (
    <>
      <Block flex={0} marginBottom={sizes.sm} marginTop={sizes.xs}>
        <Text size={13} semibold style={styles.sectionLabel}>
          {title}
        </Text>
      </Block>

      <Block row wrap="wrap" justify="space-between" flex={0}>
        {reports.map(item => (
          <ScaleCard
            key={item.screen}
            onPress={() => navigation.navigate(item.screen as never)}
            style={{width: '48%'}}>
            <Block flex={0} marginBottom={sizes.sm} padding={sizes.sm} style={styles.glassCard}>
              <View style={[styles.featureIcon, {backgroundColor: item.badgeColor}]}>
                <Ionicons name={item.icon as any} size={24} color="#FFFFFF" />
              </View>
              <Text h5 semibold marginTop={sizes.xs} style={styles.featureTitle}>
                {item.title}
              </Text>
              <Text size={12} style={styles.featureSubtitle}>
                {item.subtitle}
              </Text>
              <View style={styles.featureFooter}>
                <Text size={12} semibold style={styles.featureCta}>
                  Open report
                </Text>
                <Ionicons name="arrow-forward" size={16} color="#FFFFFF" />
              </View>
            </Block>
          </ScaleCard>
        ))}
      </Block>
    </>
  );

  return (
    <LinearGradient colors={['#031525', '#0E2A47', '#12385F']} style={styles.gradient}>
      <Block flex={1}>
        <Block
          flex={0}
          row
          align="center"
          paddingHorizontal={sizes.padding}
          style={[styles.header, {paddingTop: statusBarHeight + 14, paddingBottom: 14}]}>
          <Pressable onPress={() => navigation.goBack()} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
          </Pressable>
          <View style={styles.headerIcon}>
            <Ionicons name="stats-chart-outline" size={20} color="#FFFFFF" />
          </View>
          <Block flex={1} marginLeft={10}>
            <Text h5 semibold style={styles.headerTitle}>
              Sales MIS
            </Text>
            <Text size={11} style={styles.headerSubtitle}>
              Analytics-ready reports for quick field decisions
            </Text>
          </Block>
        </Block>

        <Block
          scroll
          flex={1}
          paddingHorizontal={sizes.padding}
          paddingTop={sizes.sm}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{paddingBottom: sizes.l + bottomBarHeight}}>
          {accessibleGlobalReports.length > 0 && renderSection('Global MIS Reports', accessibleGlobalReports)}
          {accessibleBusinessReports.length > 0 && renderSection('Business MIS Reports', accessibleBusinessReports)}
        </Block>
      </Block>
    </LinearGradient>
  );
};

const styles = StyleSheet.create({
  gradient: {flex: 1},
  header: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.14)',
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.12)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  headerIcon: {
    width: 40,
    height: 40,
    borderRadius: 14,
    backgroundColor: 'rgba(45,212,191,0.18)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  headerTitle: {
    color: '#FFFFFF',
  },
  headerSubtitle: {
    color: 'rgba(255,255,255,0.62)',
  },
  sectionLabel: {
    color: 'rgba(226,232,240,0.78)',
  },
  glassCard: {
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderColor: 'rgba(255,255,255,0.18)',
    borderWidth: 1,
    borderRadius: 20,
    minHeight: 198,
  },
  featureIcon: {
    width: 46,
    height: 46,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    marginBottom: 14,
  },
  featureTitle: {
    color: '#FFFFFF',
  },
  featureSubtitle: {
    color: 'rgba(255,255,255,0.78)',
    lineHeight: 18,
    marginTop: 8,
    minHeight: 54,
  },
  featureFooter: {
    marginTop: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  featureCta: {
    color: '#FFFFFF',
  },
});

export default SalesMisHub;
