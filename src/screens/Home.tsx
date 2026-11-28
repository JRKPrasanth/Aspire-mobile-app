import React, {useState, useEffect, useRef, useCallback} from 'react';
import {
  Pressable,
  StyleSheet,
  View,
  ScrollView,
  ActivityIndicator,
} from 'react-native';
import {useNavigation} from '@react-navigation/core';
import {DrawerActions} from '@react-navigation/native';
import {Ionicons, Foundation, MaterialCommunityIcons} from '@expo/vector-icons';
import {LinearGradient} from 'expo-linear-gradient';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withSpring,
  Easing,
  FadeInDown,
  FadeInLeft,
  FadeInRight,
  useAnimatedReaction,
  interpolate,
  Extrapolate,
} from 'react-native-reanimated';

import {useTheme} from '../hooks/';
import {useAppInsets} from '../hooks/useAppInsets';
import {Block, Text} from '../components/';
import PermissionService from '../services/permissionService';
import TokenService from '../services/tokenService';
import apiService from '../services/api';
import MrpService from '../services/MrpService';

// Animated Scale Card Component
const ScaleCard = ({
  onPress,
  style,
  entering,
  children,
}: {
  onPress: () => void;
  style?: any;
  entering?: any;
  children: React.ReactNode;
}) => {
  const scale = useSharedValue(1);

  const animatedStyle = useAnimatedStyle(() => ({
    transform: [{scale: scale.value}],
  }));

  const handlePressIn = () => {
    scale.value = withSpring(1.04, {
      damping: 10,
      mass: 1,
      overshootClamping: false,
    });
  };

  const handlePressOut = () => {
    scale.value = withSpring(1, {damping: 10, mass: 1});
  };

  return (
    <Animated.View entering={entering} style={style}>
      <Animated.View style={animatedStyle}>
        <Pressable
          onPress={onPress}
          onPressIn={handlePressIn}
          onPressOut={handlePressOut}
        >
          {children}
        </Pressable>
      </Animated.View>
    </Animated.View>
  );
};

// Animated Counter Component for Stats
const AnimatedCounter = ({
  value,
  prefix = '',
  suffix = '',
}: {
  value: number;
  prefix?: string;
  suffix?: string;
}) => {
  const [displayValue, setDisplayValue] = useState(0);

  useEffect(() => {
    let currentValue = 0;
    const increment = value / 30;
    const interval = setInterval(() => {
      currentValue += increment;
      if (currentValue >= value) {
        setDisplayValue(value);
        clearInterval(interval);
      } else {
        setDisplayValue(Math.round(currentValue));
      }
    }, 50);

    return () => clearInterval(interval);
  }, [value]);

  return (
    <Text style={styles.statValue}>
      {prefix}
      {displayValue}
      {suffix}
    </Text>
  );
};

// ── Types ────────────────────────────────────────────────────────────────────
interface DayData {
  date: string;
  day: string;
  status: string;
  color: string;
  in_time: string | null;
  out_time: string | null;
  working_hours: string | null;
  leave_type: string | null;
  in_time_hours: number | null;
  out_time_hours: number | null;
}
interface MonthData {
  label: string;
  days: DayData[];
}
interface LeaveSummary {
  total: number;
  used: number;
  balance: number;
}
interface DashboardData {
  leave_summary: LeaveSummary;
  attendance_by_month: Record<string, MonthData>;
}

// ── Legend row ───────────────────────────────────────────────────────────────
const LEGEND = [
  {label: 'Present', color: '#198754'},
  {label: 'Absent', color: '#dc3545'},
  {label: 'W/Off', color: '#0d6efd'},
  {label: 'Holiday', color: '#6c757d'},
  {label: 'Leave', color: '#ffc107'},
  {label: 'C-Off', color: '#0dcaf0'},
  {label: 'LOP', color: '#fd7e14'},
];

// ── Attendance Activity Chart ─────────────────────────────────────────────────
const AttendanceChartCard = ({
  attendanceByMonth,
  activeMonthKey,
  onPrevMonth,
  onNextMonth,
}: {
  attendanceByMonth: Record<string, MonthData>;
  activeMonthKey: string;
  onPrevMonth: () => void;
  onNextMonth: () => void;
}) => {
  const scrollRef = useRef<ScrollView>(null);
  const [tooltip, setTooltip] = useState<{day: DayData} | null>(null);
  const chartHeight = 150; // px – represents 24 h
  const BAR_W = 6;
  const BAR_GAP = 2;
  const DAY_W = BAR_W * 2 + BAR_GAP * 3 + 2; // total column width per day

  const monthKeys = Object.keys(attendanceByMonth).sort();
  const isFirst = activeMonthKey === monthKeys[0];
  const isLast = activeMonthKey === monthKeys[monthKeys.length - 1];
  const monthData = attendanceByMonth[activeMonthKey];

  // On month change, scroll either to today or to the end of month
  useEffect(() => {
    if (!monthData) return;
    const todayStr = new Date().toISOString().slice(0, 10);
    const todayIdx = monthData.days.findIndex((d) => d.date === todayStr);
    const scrollIdx = todayIdx >= 0 ? todayIdx : monthData.days.length - 1;
    setTimeout(() => {
      scrollRef.current?.scrollTo({x: scrollIdx * (DAY_W + 4), animated: true});
    }, 150);
  }, [activeMonthKey]);

  if (!monthData) {
    return (
      <View style={styles.chartContainer}>
        <Text style={{color: 'rgba(255,255,255,0.5)', textAlign: 'center'}}>
          No data
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.chartContainer}>
      {/* Header row */}
      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 10,
        }}
      >
        <Text h5 semibold style={{color: '#FFFFFF'}}>
          📊 Attendance
        </Text>
        <View style={{flexDirection: 'row', alignItems: 'center'}}>
          <Pressable
            onPress={onPrevMonth}
            disabled={isFirst}
            style={{opacity: isFirst ? 0.3 : 1, paddingHorizontal: 6}}
          >
            <Ionicons name="chevron-back" size={20} color="#FFFFFF" />
          </Pressable>
          <Text
            style={{
              color: 'rgba(255,255,255,0.85)',
              fontSize: 13,
              minWidth: 68,
              textAlign: 'center',
            }}
          >
            {monthData.label}
          </Text>
          <Pressable
            onPress={onNextMonth}
            disabled={isLast}
            style={{opacity: isLast ? 0.3 : 1, paddingHorizontal: 6}}
          >
            <Ionicons name="chevron-forward" size={20} color="#FFFFFF" />
          </Pressable>
        </View>
      </View>

      {/* Tooltip */}
      {tooltip && (
        <View style={styles.tooltip}>
          <View
            style={{
              flexDirection: 'row',
              justifyContent: 'space-between',
              alignItems: 'center',
            }}
          >
            <Text style={{color: '#FFFFFF', fontSize: 12, fontWeight: '700'}}>
              {tooltip.day.date} ({tooltip.day.day})
            </Text>
            <Pressable
              onPress={() => setTooltip(null)}
              style={{paddingLeft: 10}}
            >
              <Ionicons name="close" size={14} color="rgba(255,255,255,0.6)" />
            </Pressable>
          </View>
          <View
            style={{flexDirection: 'row', alignItems: 'center', marginTop: 4}}
          >
            <View
              style={{
                width: 8,
                height: 8,
                borderRadius: 2,
                backgroundColor: tooltip.day.color,
                marginRight: 6,
              }}
            />
            <Text
              style={{
                color: tooltip.day.color,
                fontSize: 13,
                fontWeight: '700',
              }}
            >
              {tooltip.day.status}
            </Text>
            {tooltip.day.leave_type ? (
              <Text
                style={{
                  color: 'rgba(255,255,255,0.6)',
                  fontSize: 11,
                  marginLeft: 6,
                }}
              >
                ({tooltip.day.leave_type})
              </Text>
            ) : null}
          </View>
          {tooltip.day.in_time ? (
            <Text
              style={{
                color: 'rgba(255,255,255,0.7)',
                fontSize: 11,
                marginTop: 4,
              }}
            >
              In: {tooltip.day.in_time} Out: {tooltip.day.out_time}
            </Text>
          ) : null}
          {tooltip.day.working_hours ? (
            <Text style={{color: 'rgba(255,255,255,0.5)', fontSize: 11}}>
              Duration: {tooltip.day.working_hours}
            </Text>
          ) : null}
        </View>
      )}

      {/* Scrollable bars */}
      <ScrollView
        ref={scrollRef}
        horizontal
        showsHorizontalScrollIndicator={false}
      >
        <View
          style={{
            flexDirection: 'row',
            alignItems: 'flex-end',
            paddingBottom: 0,
          }}
        >
          {monthData.days.map((day) => {
            const isPresent =
              day.status === 'P' ||
              day.status === 'P(H)' ||
              day.status === 'P(OD)';
            const inH = day.in_time_hours ?? 0;
            const outH = day.out_time_hours ?? 0;
            // For present days: height proportional to hour-of-day (0–24 scale)
            // For non-present days: fixed 8px coloured dot so status is still visible
            const inBarH = isPresent
              ? Math.max(4, (inH / 24) * chartHeight)
              : 8;
            const outBarH = isPresent
              ? Math.max(4, (outH / 24) * chartHeight)
              : 8;
            const barColor = day.color;
            const inColor = isPresent ? `${barColor}88` : barColor; // lighter for in-time when present
            const isToday = day.date === new Date().toISOString().slice(0, 10);

            return (
              <Pressable
                key={day.date}
                onPress={() =>
                  setTooltip(tooltip?.day.date === day.date ? null : {day})
                }
                style={[
                  {width: DAY_W + 4, alignItems: 'center', marginRight: 2},
                  isToday && {
                    backgroundColor: 'rgba(255,255,255,0.08)',
                    borderRadius: 4,
                  },
                ]}
              >
                {/* Chart area */}
                <View
                  style={{
                    height: chartHeight,
                    justifyContent: 'flex-end',
                    flexDirection: 'row',
                    alignItems: 'flex-end',
                  }}
                >
                  {/* In-time bar (lighter) */}
                  <View
                    style={{
                      width: BAR_W,
                      height: inBarH,
                      backgroundColor: inColor,
                      borderRadius: 2,
                      marginRight: BAR_GAP,
                    }}
                  />
                  {/* Out-time bar (solid) */}
                  <View
                    style={{
                      width: BAR_W,
                      height: outBarH,
                      backgroundColor: barColor,
                      borderRadius: 2,
                    }}
                  />
                </View>
                {/* Date number */}
                <Text
                  style={
                    isToday
                      ? {
                          color: '#FFFFFF',
                          fontWeight: '700',
                          fontSize: 9,
                          marginTop: 3,
                        }
                      : {
                          color: 'rgba(255,255,255,0.55)',
                          fontSize: 9,
                          marginTop: 3,
                        }
                  }
                >
                  {day.date.slice(8)}
                </Text>
                {/* Day abbr */}
                <Text style={{color: 'rgba(255,255,255,0.35)', fontSize: 8}}>
                  {day.day.slice(0, 2)}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </ScrollView>

      {/* Legend */}
      <View style={{flexDirection: 'row', flexWrap: 'wrap', marginTop: 10}}>
        {LEGEND.map((item) => (
          <View
            key={item.label}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              marginRight: 10,
              marginBottom: 2,
            }}
          >
            <View
              style={{
                width: 8,
                height: 8,
                borderRadius: 2,
                backgroundColor: item.color,
                marginRight: 3,
              }}
            />
            <Text style={{color: 'rgba(255,255,255,0.55)', fontSize: 10}}>
              {item.label}
            </Text>
          </View>
        ))}
      </View>
      <Text style={{color: 'rgba(255,255,255,0.3)', fontSize: 9, marginTop: 4}}>
        Light bar = In-time · Dark bar = Out-time (height ∝ hour of day 0–24) ·
        Tap a day for details
      </Text>
    </View>
  );
};

// Recently Used Apps Component
const RecentlyUsedApps = () => {
  const recentApps = [
    {name: 'Leave', icon: 'calendar-outline', color: '#3B82F6'},
    {name: 'Sales', icon: 'trending-up', color: '#10B981'},
    {name: 'Purchase', icon: 'cart-outline', color: '#8B5CF6'},
    {name: 'Profile', icon: 'person-circle-outline', color: '#F97316'},
  ];

  return (
    <View style={styles.recentSection}>
      <Text h5 semibold style={{color: '#FFFFFF', marginBottom: 12}}>
        📱 Recently Used
      </Text>
      <View style={styles.recentAppsGrid}>
        {recentApps.map((app, idx) => (
          <Animated.View
            key={app.name}
            entering={FadeInLeft.delay(200 + idx * 100).springify()}
            style={styles.recentAppCard}
          >
            <View style={[styles.recentAppIcon, {backgroundColor: app.color}]}>
              <Ionicons name={app.icon as any} size={24} color="#FFF" />
            </View>
            <Text
              p
              size={12}
              style={{color: 'rgba(255,255,255,0.7)', marginTop: 6}}
            >
              {app.name}
            </Text>
          </Animated.View>
        ))}
      </View>
    </View>
  );
};

const Home = () => {
  const navigation = useNavigation();
  const {sizes} = useTheme();
  const {statusBarHeight, bottomBarHeight} = useAppInsets();
  const openSupportChat = () => navigation.navigate('SupportChat' as never);

  // Permission states
  const [canAccessLeaveManagement, setCanAccessLeaveManagement] =
    useState(false);
  const [canAccessSalesManagement, setCanAccessSalesManagement] =
    useState(false);
  const [canAccessSchemeManagement, setCanAccessSchemeManagement] =
    useState(false);
  const [canAccessPurchaseManagement, setCanAccessPurchaseManagement] =
    useState(false);
  const [canAccessMaintenanceManagement, setCanAccessMaintenanceManagement] =
    useState(false);
  const [canAccessQualityManagement, setCanAccessQualityManagement] =
    useState(false);
  const [canAccessRdManagement, setCanAccessRdManagement] = useState(false);
  const [canAccessTicketManagement, setCanAccessTicketManagement] =
    useState(false);
  const [canAccessWipManagement, setCanAccessWipManagement] = useState(false);
  const [canAccessDashboardStats, setCanAccessDashboardStats] = useState(false);
  const [canAccessAttendance, setCanAccessAttendance] = useState(false);
  const [wipStats, setWipStats] = useState({
    pending_plans: 0,
    approved_plans: 0,
    active_job_cards: 0,
  });
  const [showNotif, setShowNotif] = useState(false);
  const notifScale = useSharedValue(0);
  const notifOpacity = useSharedValue(0);
  const [userName, setUserName] = useState('');

  // Dashboard API data
  const [dashboardData, setDashboardData] = useState<DashboardData | null>(
    null,
  );
  const [loadingDashboard, setLoadingDashboard] = useState(true);
  const [dashboardError, setDashboardError] = useState<string | null>(null);
  const [activeMonthKey, setActiveMonthKey] = useState<string>(
    new Date().toISOString().slice(0, 7),
  );

  // Load permissions on component mount
  useEffect(() => {
    const loadPermissions = async () => {
      await PermissionService.loadEmployeeAccess();

      const leaveAccess = PermissionService.canAccessLeaveManagement();
      const salesAccess = PermissionService.canAccessSalesManagement();
      const schemeAccess = PermissionService.canAccessSchemeManagement();
      const purchaseAccess = PermissionService.canAccessPurchaseManagement();
      const maintenanceAccess =
        PermissionService.canAccessMaintenanceManagement() ||
        PermissionService.canAccessManualActivityCreate() ||
        PermissionService.canAccessManualActivityList();
      const qualityAccess = PermissionService.canAccessQualityManagement();
      const rdAccess = PermissionService.canAccessRdHub();
      const ticketAccess = PermissionService.canAccessTicketManagement();

      setCanAccessLeaveManagement(leaveAccess);
      setCanAccessSalesManagement(salesAccess);
      setCanAccessSchemeManagement(schemeAccess);
      setCanAccessPurchaseManagement(purchaseAccess);
      setCanAccessMaintenanceManagement(maintenanceAccess);
      setCanAccessQualityManagement(qualityAccess);
      setCanAccessRdManagement(rdAccess);
      setCanAccessTicketManagement(ticketAccess);
      setCanAccessDashboardStats(PermissionService.canAccessDashboardStats());
      setCanAccessAttendance(PermissionService.canAccessAttendance());

      const workTrackingAccess = PermissionService.canAccessEmployeeWorkTracking();
      setCanAccessWipManagement(workTrackingAccess);
      // Work tracking has its own permission; WIP stats require separate access.
      try {
        const wipRes = await MrpService.getWipStats();
        const wipData = wipRes?.data;
        if (
          wipData?.has_access &&
          PermissionService.canAccessWorkInProgress()
        ) {
          setCanAccessWipManagement(true);
          setWipStats({
            pending_plans: wipData.stats?.pending_plans ?? 0,
            approved_plans: wipData.stats?.approved_plans ?? 0,
            active_job_cards: wipData.stats?.active_job_cards ?? 0,
          });
        }
      } catch (_) {
        // Work tracking remains reachable with its own permission.
      }

      console.log('🏠 Home Permissions:', {
        leaveManagement: leaveAccess,
        salesManagement: salesAccess,
        purchaseManagement: purchaseAccess,
        maintenanceManagement: maintenanceAccess,
        qualityManagement: qualityAccess,
        rdManagement: rdAccess,
      });
    };

    loadPermissions();
  }, []);

  useEffect(() => {
    TokenService.getUser().then((u: any) => {
      if (u?.name) setUserName(u.name);
      else if (u?.first_name) setUserName(u.first_name);
    });
  }, []);

  // Fetch dashboard data (leave summary + attendance)
  const fetchDashboard = useCallback(async () => {
    try {
      const user = await TokenService.getUser();
      const employeeId = user?.id || user?.employee_id;
      if (!employeeId) {
        setDashboardError('Could not find employee ID. Please log in again.');
        setLoadingDashboard(false);
        return;
      }

      setLoadingDashboard(true);
      setDashboardError(null);
      const res = await apiService.get(`/employee/${employeeId}/dashboard`);
      if (res.success && res.data?.attendance_by_month) {
        setDashboardData(res.data as DashboardData);
        setDashboardError(null);
        // Set active month to today's month if available, else last month in data
        const todayMonth = new Date().toISOString().slice(0, 7);
        const months = Object.keys(res.data.attendance_by_month).sort();
        if (months.includes(todayMonth)) {
          setActiveMonthKey(todayMonth);
        } else if (months.length > 0) {
          setActiveMonthKey(months[months.length - 1]);
        }
      } else {
        setDashboardError(
          res.error || res.data?.message || 'Failed to load dashboard data.',
        );
      }
    } catch (e: any) {
      setDashboardError(
        e?.message || 'Network error. Please check your connection.',
      );
    } finally {
      setLoadingDashboard(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  // Animated notification styles
  const notifAnimStyle = useAnimatedStyle(() => ({
    opacity: notifOpacity.value,
    transform: [
      {scale: notifScale.value},
      {
        translateY: interpolate(
          notifScale.value,
          [0, 1],
          [-10, 0],
          Extrapolate.CLAMP,
        ),
      },
    ],
  }));

  const toggleNotification = () => {
    if (showNotif) {
      notifScale.value = withTiming(0, {duration: 200});
      notifOpacity.value = withTiming(0, {duration: 200});
      setTimeout(() => setShowNotif(false), 200);
    } else {
      setShowNotif(true);
      notifScale.value = withTiming(1, {
        duration: 200,
        easing: Easing.out(Easing.cubic),
      });
      notifOpacity.value = withTiming(1, {duration: 200});
    }
  };

  // Month navigation helpers
  const handlePrevMonth = () => {
    if (!dashboardData) return;
    const months = Object.keys(dashboardData.attendance_by_month).sort();
    const idx = months.indexOf(activeMonthKey);
    if (idx > 0) setActiveMonthKey(months[idx - 1]);
  };

  const handleNextMonth = () => {
    if (!dashboardData) return;
    const months = Object.keys(dashboardData.attendance_by_month).sort();
    const idx = months.indexOf(activeMonthKey);
    if (idx < months.length - 1) setActiveMonthKey(months[idx + 1]);
  };

  const handleCardPress = (screen: string) => {
    navigation.navigate(screen as never);
  };

  const menuCards = [
    {
      screen: 'LeaveManagement',
      title: 'Leave Management',
      desc: 'View leave balances, approvals & requests',
      iconName: 'calendar' as const,
      iconLib: 'ionicon' as const,
      iconColor: '#3B82F6',
      show: canAccessLeaveManagement,
    },
    {
      screen: 'SalesManagement',
      title: 'Sales Management',
      desc: 'Create orders, approve & view order list',
      iconName: 'burst-sale' as const,
      iconLib: 'foundation' as const,
      iconColor: '#10B981',
      show: canAccessSalesManagement,
    },
    {
      screen: 'SchemeManagement',
      title: 'Scheme Management',
      desc: 'View schemes, create and manage L1/L2 approvals',
      iconName: 'pricetags-outline' as const,
      iconLib: 'ionicon' as const,
      iconColor: '#14B8A6',
      show: canAccessSchemeManagement,
    },
    {
      screen: 'PurchaseManagement',
      title: 'Purchase Management',
      desc: 'Create quotes, approve & view quote list',
      iconName: 'purse' as const,
      iconLib: 'material' as const,
      iconColor: '#8B5CF6',
      show: canAccessPurchaseManagement,
    },
    {
      screen: 'MaintenanceManagement',
      title: 'Maintenance Management',
      desc: 'Create manual activity and view activity list',
      iconName: 'build-outline' as const,
      iconLib: 'ionicon' as const,
      iconColor: '#0EA5A4',
      show: canAccessMaintenanceManagement,
    },
    {
      screen: 'QualityManagement',
      title: 'Quality Management',
      desc: 'Purchase QC, production QC and move workflows',
      iconName: 'shield-checkmark-outline' as const,
      iconLib: 'ionicon' as const,
      iconColor: '#F59E0B',
      show: canAccessQualityManagement,
    },
    {
      screen: 'RdHub',
      title: 'R&D Management',
      desc: 'Create experiments, record processes and review R&D results',
      iconName: 'flask-outline' as const,
      iconLib: 'ionicon' as const,
      iconColor: '#0F766E',
      show: canAccessRdManagement,
    },
    {
      screen: 'TicketHub',
      title: 'Ticket Management',
      desc: 'Raise requests, track progress and verify completed work',
      iconName: 'ticket-outline' as const,
      iconLib: 'ionicon' as const,
      iconColor: '#20C6B7',
      show: canAccessTicketManagement,
    },
    {
      screen: 'WipManagement',
      title: 'Work In Progress',
      desc: `${wipStats.pending_plans} pending · ${wipStats.active_job_cards} active job cards`,
      iconName: 'construct' as const,
      iconLib: 'ionicon' as const,
      iconColor: '#EF4444',
      show: canAccessWipManagement,
    },
    {
      screen: 'Profile',
      title: 'Profile',
      desc: 'View employee details & information',
      iconName: 'person' as const,
      iconLib: 'ionicon' as const,
      iconColor: '#F97316',
      show: true,
    },
  ];

  return (
    <LinearGradient
      colors={['#4a1d96', '#1e3a8a', '#312e81']}
      style={styles.gradient}
    >
      <View style={{flex: 1}}>
        {/* Welcome Header — background bleeds to top, content padded below status bar */}
        <Block
          flex={0}
          row
          align="center"
          justify="space-between"
          paddingHorizontal={sizes.padding}
          style={[
            styles.welcomeHeader,
            {paddingTop: statusBarHeight + 14, paddingBottom: 14},
          ]}
        >
          <Pressable
            onPress={() => navigation.dispatch(DrawerActions.toggleDrawer())}
            style={styles.menuBtn}
          >
            <Ionicons name="menu-outline" size={26} color="#FFFFFF" />
          </Pressable>
          <Block flex={1} marginLeft={12}>
            <Text size={12} style={{color: 'rgba(255,255,255,0.6)'}}>
              Welcome back
            </Text>
            <Text h4 semibold style={{color: '#FFFFFF'}}>
              {userName || 'User'}
            </Text>
          </Block>
          <Pressable
            disabled
            style={[styles.notifBtn, styles.disabledNotifBtn]}
          >
            <Ionicons name="notifications-outline" size={24} color="#FFFFFF" />
            <View style={styles.notifDot} />
          </Pressable>
          <Pressable
            onPress={openSupportChat}
            style={[styles.notifBtn, {marginLeft: 10}]}
          >
            <Ionicons
              name="chatbubble-ellipses-outline"
              size={22}
              color="#FFFFFF"
            />
          </Pressable>
        </Block>

        {/* Notification Panel */}
        {showNotif && (
          <Animated.View style={[styles.notifPanel, notifAnimStyle]}>
            <Text
              semibold
              size={14}
              style={{color: '#FFFFFF', marginBottom: 8}}
            >
              Notifications
            </Text>
            <Block
              flex={0}
              row
              align="center"
              paddingVertical={8}
              style={styles.notifItem}
            >
              <View style={[styles.notifIcon, {backgroundColor: '#3B82F6'}]}>
                <Ionicons name="calendar-outline" size={16} color="#FFFFFF" />
              </View>
              <Block flex={1} marginLeft={10}>
                <Text semibold size={13} style={{color: '#FFFFFF'}}>
                  Leave Balances Updated
                </Text>
                <Text size={11} style={{color: 'rgba(255,255,255,0.6)'}}>
                  Monthly quota has been refreshed
                </Text>
              </Block>
            </Block>
            <Block flex={0} row align="center" paddingVertical={8}>
              <View style={[styles.notifIcon, {backgroundColor: '#10B981'}]}>
                <Ionicons
                  name="checkmark-circle-outline"
                  size={16}
                  color="#FFFFFF"
                />
              </View>
              <Block flex={1} marginLeft={10}>
                <Text semibold size={13} style={{color: '#FFFFFF'}}>
                  All caught up!
                </Text>
                <Text size={11} style={{color: 'rgba(255,255,255,0.6)'}}>
                  No pending approvals
                </Text>
              </Block>
            </Block>
          </Animated.View>
        )}

        <Block
          scroll
          paddingHorizontal={sizes.padding}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{paddingBottom: sizes.l + bottomBarHeight}}
        >
          {/* Welcome Header with animation */}
          <Animated.View entering={FadeInDown.springify()}>
            <Text
              h5
              semibold
              style={{color: 'rgba(255,255,255,0.8)', marginTop: 20}}
            >
              📊 Dashboard Stats
            </Text>
          </Animated.View>

          {/* Stat Cards – real data (CL + EL + Comp-off only) */}
          {canAccessDashboardStats &&
            (loadingDashboard ? (
              <View style={{alignItems: 'center', marginTop: sizes.m}}>
                <ActivityIndicator color="rgba(255,255,255,0.7)" />
              </View>
            ) : dashboardError ? (
              <View style={styles.dashboardError}>
                <Ionicons
                  name="alert-circle-outline"
                  size={20}
                  color="#F87171"
                />
                <Text
                  size={12}
                  style={{color: '#F87171', flex: 1, marginLeft: 8}}
                >
                  {dashboardError}
                </Text>
                <Pressable onPress={fetchDashboard} style={styles.retryBtn}>
                  <Ionicons name="refresh-outline" size={14} color="#A5F3FC" />
                  <Text size={12} style={{color: '#A5F3FC', marginLeft: 4}}>
                    Retry
                  </Text>
                </Pressable>
              </View>
            ) : (
              <Block
                flex={0}
                row
                style={{marginTop: sizes.m, paddingHorizontal: -sizes.padding}}
              >
                <Animated.View
                  entering={FadeInLeft.delay(0).springify()}
                  style={[styles.statCard, {marginLeft: sizes.padding}]}
                >
                  <Text p size={12} style={{color: 'rgba(255,255,255,0.7)'}}>
                    Total Leave
                  </Text>
                  <AnimatedCounter
                    value={dashboardData?.leave_summary?.total ?? 0}
                    suffix=" Days"
                  />
                </Animated.View>
                <Animated.View
                  entering={FadeInLeft.delay(100).springify()}
                  style={[styles.statCard, {marginLeft: sizes.m}]}
                >
                  <Text p size={12} style={{color: 'rgba(255,255,255,0.7)'}}>
                    Used
                  </Text>
                  <AnimatedCounter
                    value={dashboardData?.leave_summary?.used ?? 0}
                    suffix=" Days"
                  />
                </Animated.View>
                <Animated.View
                  entering={FadeInLeft.delay(200).springify()}
                  style={[
                    styles.statCard,
                    {marginLeft: sizes.m, marginRight: sizes.padding},
                  ]}
                >
                  <Text p size={12} style={{color: 'rgba(255,255,255,0.7)'}}>
                    Balance
                  </Text>
                  <AnimatedCounter
                    value={dashboardData?.leave_summary?.balance ?? 0}
                    suffix=" Days"
                  />
                </Animated.View>
              </Block>
            ))}

          {/* Attendance Activity Chart */}
          {canAccessAttendance &&
            !loadingDashboard &&
            !dashboardError &&
            dashboardData && (
              <Animated.View
                entering={FadeInDown.delay(300).springify()}
                style={{marginTop: sizes.m}}
              >
                <AttendanceChartCard
                  attendanceByMonth={dashboardData.attendance_by_month}
                  activeMonthKey={activeMonthKey}
                  onPrevMonth={handlePrevMonth}
                  onNextMonth={handleNextMonth}
                />
              </Animated.View>
            )}

          {/* Recently Used Apps */}
          {/* <Animated.View entering={FadeInDown.delay(400).springify()} style={{ marginTop: sizes.m }}>
            <RecentlyUsedApps />
          </Animated.View> */}

          {/* Menu Cards Section */}
          <Block flex={0} marginTop={sizes.m}>
            <Text
              h5
              semibold
              style={{color: 'rgba(255,255,255,0.8)', marginBottom: sizes.m}}
            >
              📋 Quick Actions
            </Text>
            {menuCards
              .filter((c) => c.show)
              .map((card, idx) => (
                <ScaleCard
                  key={card.screen}
                  entering={FadeInLeft.delay(500 + idx * 100).springify()}
                  onPress={() => handleCardPress(card.screen)}
                >
                  <Block
                    flex={0}
                    row
                    align="center"
                    marginBottom={sizes.sm}
                    padding={sizes.m}
                    style={styles.glassCard}
                  >
                    <View
                      style={[
                        styles.iconContainer,
                        {backgroundColor: card.iconColor},
                      ]}
                    >
                      {card.iconLib === 'ionicon' && (
                        <Ionicons
                          name={card.iconName as any}
                          size={28}
                          color="#FFFFFF"
                        />
                      )}
                      {card.iconLib === 'foundation' && (
                        <Foundation
                          name={card.iconName as any}
                          size={28}
                          color="#FFFFFF"
                        />
                      )}
                      {card.iconLib === 'material' && (
                        <MaterialCommunityIcons
                          name={card.iconName as any}
                          size={28}
                          color="#FFFFFF"
                        />
                      )}
                    </View>
                    <Block flex={1} marginLeft={sizes.sm}>
                      <Text h4 semibold style={{color: '#FFFFFF'}}>
                        {card.title}
                      </Text>
                      <Text
                        p
                        size={13}
                        style={{color: 'rgba(255,255,255,0.6)'}}
                      >
                        {card.desc}
                      </Text>
                    </Block>
                    <Ionicons
                      name="chevron-forward"
                      size={24}
                      color="rgba(255,255,255,0.5)"
                    />
                  </Block>
                </ScaleCard>
              ))}
          </Block>
        </Block>
      </View>
    </LinearGradient>
  );
};

const styles = StyleSheet.create({
  gradient: {
    flex: 1,
  },
  dashboardError: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(239,68,68,0.12)',
    borderRadius: 12,
    borderWidth: 1,
    borderColor: 'rgba(239,68,68,0.3)',
    padding: 12,
    marginTop: 12,
  },
  retryBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(14,165,233,0.2)',
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderWidth: 1,
    borderColor: 'rgba(14,165,233,0.35)',
  },
  welcomeHeader: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.15)',
  },
  menuBtn: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.15)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  notifBtn: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: 'rgba(255,255,255,0.15)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  disabledNotifBtn: {
    opacity: 0.6,
  },
  notifDot: {
    position: 'absolute',
    top: 8,
    right: 8,
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#EF4444',
  },
  notifPanel: {
    marginHorizontal: 16,
    marginBottom: 4,
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
    borderRadius: 16,
    padding: 14,
  },
  notifItem: {
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.1)',
    marginBottom: 4,
  },
  notifIcon: {
    width: 34,
    height: 34,
    borderRadius: 10,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  glassCard: {
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderColor: 'rgba(255,255,255,0.2)',
    borderWidth: 1,
    borderRadius: 24,
  },
  iconContainer: {
    width: 56,
    height: 56,
    borderRadius: 16,
    justifyContent: 'center',
    alignItems: 'center',
  },
  statCard: {
    flex: 1,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderColor: 'rgba(255,255,255,0.2)',
    borderWidth: 1,
    borderRadius: 14,
    padding: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statValue: {
    fontSize: 18,
    fontWeight: '700',
    color: '#3B82F6',
    marginTop: 6,
  },
  tooltip: {
    backgroundColor: 'rgba(30,30,60,0.95)',
    borderColor: 'rgba(255,255,255,0.2)',
    borderWidth: 1,
    borderRadius: 10,
    padding: 10,
    marginBottom: 8,
  },
  chartContainer: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderColor: 'rgba(255,255,255,0.15)',
    borderWidth: 1,
    borderRadius: 16,
    padding: 12,
    marginTop: 12,
  },
  recentSection: {
    marginTop: 12,
  },
  recentAppsGrid: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
  },
  recentAppCard: {
    width: '23%',
    alignItems: 'center',
    marginBottom: 12,
  },
  recentAppIcon: {
    width: 52,
    height: 52,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
});

export default Home;
