import React, {useState, useRef, useCallback} from 'react';
import {Pressable, ActivityIndicator, RefreshControl, StyleSheet, View, Animated} from 'react-native';
import {useNavigation, useFocusEffect} from '@react-navigation/core';
import {Ionicons} from '@expo/vector-icons';
import {LinearGradient} from 'expo-linear-gradient';

import {useTheme, useTranslation} from '../hooks/';
import {useAppInsets} from '../hooks/useAppInsets';
import {Block, Text} from '../components/';
import ApiService from '../services/api';
import TokenService from '../services/tokenService';
import ManagerConfig from '../config/managerConfig';
import PermissionService from '../services/permissionService';

const ScaleCard = ({onPress, style, children}: {onPress: () => void; style?: any; children: React.ReactNode}) => {
  const scale = useRef(new Animated.Value(1)).current;
  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => Animated.spring(scale, {toValue: 1.04, useNativeDriver: true, speed: 50, bounciness: 5}).start()}
      onPressOut={() => Animated.spring(scale, {toValue: 1, useNativeDriver: true, speed: 50, bounciness: 5}).start()}
      style={style}>
      <Animated.View style={{transform: [{scale}]}}>
        {children}
      </Animated.View>
    </Pressable>
  );
};

const LeaveManagement = () => {
  const {t} = useTranslation();
  const navigation = useNavigation();
  const {sizes} = useTheme();
  const {statusBarHeight, bottomBarHeight} = useAppInsets();
  const [leaveBalances, setLeaveBalances] = useState({
    cl_balance_count: 0,
    el_balance_count: 0,
    compoff_balance_count: 0,
    leave_initiated: 0,
    report_approve_pending: 0,
    is_manager: false,
  });
  const [permissionUsage, setPermissionUsage] = useState({
    requestCount: 0,
    totalHours: 0,
    remainingHours: 3.0,
    remainingRequests: 2,
  });
  const [permissions, setPermissions] = useState({
    leaveRequest: false,
    leaveApproval: false,
    myRequest: false,
    permissionMenu: false,
  });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const isMounted = useRef(false);

  const loadPermissions = async () => {
    await PermissionService.loadEmployeeAccess();
    setPermissions({
      leaveRequest: PermissionService.canAccessLeaveRequest(),
      leaveApproval: PermissionService.canAccessLeaveApproval(),
      myRequest: PermissionService.canAccessMyRequest(),
      permissionMenu: PermissionService.canAccessPermissionsMenu(),
    });
  };

  useFocusEffect(
    useCallback(() => {
      const loadPage = async (withRefresh: boolean) => {
        if (withRefresh) {
          setRefreshing(true);
        }

        try {
          await loadPermissions();
          await Promise.all([fetchLeaveBalances(), fetchPermissionUsage()]);
        } finally {
          if (withRefresh) {
            setRefreshing(false);
          }
        }
      };

      if (!isMounted.current) {
        isMounted.current = true;
        loadPage(false);
      } else {
        loadPage(true);
      }
    }, []),
  );

  const fetchLeaveBalances = async () => {
    try {
      const userData = await TokenService.getUser();
      const employeeId = userData?.id || 525;

      const response = await ApiService.post('/leave-balances', {
        employee_id: employeeId,
      });

      if (response.success && response.data) {
        const isManager = response.data.is_manager !== undefined
          ? response.data.is_manager
          : ManagerConfig.isManager(userData, response.data.report_approve_pending);

        setLeaveBalances({
          cl_balance_count: response.data.cl_balance_count || 0,
          el_balance_count: response.data.el_balance_count || 0,
          compoff_balance_count: response.data.compoff_balance_count || 0,
          leave_initiated: response.data.leave_initiated || 0,
          report_approve_pending: response.data.report_approve_pending || 0,
          is_manager: isManager,
        });
      } else {
        setLeaveBalances({
          cl_balance_count: 0,
          el_balance_count: 0,
          compoff_balance_count: 0,
          leave_initiated: 0,
          report_approve_pending: 0,
          is_manager: false,
        });
      }
    } catch (error) {
      console.error('[LeaveManagement] Error fetching leave balances:', error);
      setLeaveBalances({
        cl_balance_count: 0,
        el_balance_count: 0,
        compoff_balance_count: 0,
        leave_initiated: 0,
        report_approve_pending: 0,
        is_manager: false,
      });
    } finally {
      setLoading(false);
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await loadPermissions();
    await Promise.all([fetchLeaveBalances(), fetchPermissionUsage()]);
    setRefreshing(false);
  };

  const fetchPermissionUsage = async () => {
    try {
      const userData = await TokenService.getUser();
      const employeeId = userData?.id || 152;
      const now = new Date();
      const year = now.getFullYear();
      const month = String(now.getMonth() + 1).padStart(2, '0');
      const monthStr = `${year}-${month}`;

      const response = await ApiService.get(`/employee/${employeeId}/permission-quota?month=${monthStr}`);

      if (response && response.success) {
        const data = response.data?.data || response.data;
        const requestCount = data?.permission_requests?.total_submitted || 0;
        const totalHours = parseFloat(data?.permission_hours?.total_submitted || '0.00');
        const remainingHours = parseFloat(data?.permission_hours?.remaining_hours || '3.00');
        const remainingRequests = data?.permission_requests?.remaining ?? 2;

        setPermissionUsage({
          requestCount,
          totalHours,
          remainingHours,
          remainingRequests,
        });
      } else {
        setPermissionUsage({
          requestCount: 0,
          totalHours: 0,
          remainingHours: 3.0,
          remainingRequests: 2,
        });
      }
    } catch (error: any) {
      console.error('[LeaveManagement] Error fetching permission usage:', error?.message);
      setPermissionUsage({
        requestCount: 0,
        totalHours: 0,
        remainingHours: 3.0,
        remainingRequests: 2,
      });
    }
  };

  const handleCardPress = (screen: string) => {
    navigation.navigate(screen as never);
  };

  return (
    <LinearGradient colors={['#4a1d96', '#1e3a8a', '#312e81']} style={lmStyles.gradient}>
      <View style={{flex: 1}}>
        <Block flex={0} row align="center" paddingHorizontal={sizes.padding} style={[lmStyles.header, {paddingTop: statusBarHeight + 14, paddingBottom: 14}]}> 
          <Pressable onPress={() => navigation.goBack()} style={lmStyles.backBtn}>
            <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
          </Pressable>
          <View style={[lmStyles.headerIcon, {backgroundColor: '#3B82F6'}]}>
            <Ionicons name="calendar-outline" size={20} color="#FFFFFF" />
          </View>
          <Block flex={1} marginLeft={10}>
            <Text h5 semibold style={{color: '#FFFFFF'}}>Leave Management</Text>
            <Text size={11} style={{color: 'rgba(255,255,255,0.6)'}}>Manage your leaves</Text>
          </Block>
        </Block>
        <Block
          scroll
          paddingHorizontal={sizes.padding}
          paddingTop={sizes.sm}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              colors={['#3B82F6']}
              tintColor="#3B82F6"
            />
          }
          contentContainerStyle={{paddingBottom: sizes.l + bottomBarHeight}}>

          {loading ? (
            <Block flex={0} align="center" justify="center" marginTop={sizes.xl}>
              <ActivityIndicator size="large" color="#FFFFFF" />
            </Block>
          ) : (
            <Block flex={0}>
              <Block flex={0} marginBottom={sizes.sm} style={lmStyles.glassCard}>
                <View style={[lmStyles.iconContainer, {backgroundColor: '#3B82F6'}]}>
                  <Ionicons name="calendar-outline" size={24} color="#FFFFFF" />
                </View>
                <Text h5 semibold marginTop={sizes.s} style={{color: '#FFFFFF'}}>
                  Leave Balance
                </Text>
                <Block row marginTop={sizes.m} justify="space-around">
                  <Block flex={0} align="center">
                    <Text semibold style={{color: 'rgba(255,255,255,0.6)', fontSize: 12}}>CL</Text>
                  </Block>
                  <Block flex={0} align="center">
                    <Text semibold style={{color: 'rgba(255,255,255,0.6)', fontSize: 12}}>EL</Text>
                  </Block>
                  <Block flex={0} align="center">
                    <Text semibold style={{color: 'rgba(255,255,255,0.6)', fontSize: 12}}>CO</Text>
                  </Block>
                </Block>
                <Block style={lmStyles.divider} />
                <Block row marginTop={sizes.s} justify="space-around">
                  <Text h5 bold style={{color: '#FFFFFF'}}>{leaveBalances.cl_balance_count}</Text>
                  <Text h5 bold style={{color: '#FFFFFF'}}>{leaveBalances.el_balance_count}</Text>
                  <Text h5 bold style={{color: '#FFFFFF'}}>{leaveBalances.compoff_balance_count}</Text>
                </Block>
                <Text p size={10} style={{color: '#FFFFFF', marginTop: sizes.s, textAlign: 'center'}}>
                  Days Available
                </Text>
              </Block>

              <Block row wrap="wrap" justify="space-between" flex={0}>
                {permissions.leaveRequest && (
                  <ScaleCard onPress={() => handleCardPress('LeaveRequest')} style={{width: '48%'}}>
                    <Block flex={0} marginBottom={sizes.sm} padding={sizes.sm} style={lmStyles.glassCardSmall}>
                      <View style={[lmStyles.iconContainerSm, {backgroundColor: '#0EA5E9'}]}>
                        <Ionicons name="add-circle-outline" size={22} color="#FFFFFF" />
                      </View>
                      <Text h5 semibold marginTop={sizes.xs} style={{color: '#FFFFFF'}}>
                        Leave Request
                      </Text>
                      <Text p size={12} style={{color: 'rgba(255,255,255,0.6)'}}>
                        Apply for Leave
                      </Text>
                    </Block>
                  </ScaleCard>
                )}

                {permissions.leaveApproval && leaveBalances.report_approve_pending > 0 && (
                  <ScaleCard onPress={() => handleCardPress('LeaveApprove')} style={{width: '48%'}}>
                    <Block flex={0} marginBottom={sizes.sm} padding={sizes.sm} style={lmStyles.glassCardSmall}>
                      <View style={[lmStyles.iconContainerSm, {backgroundColor: '#EF4444'}]}>
                        <Ionicons name="hourglass-outline" size={22} color="#FFFFFF" />
                      </View>
                      <Text h5 semibold marginTop={sizes.xs} style={{color: '#FFFFFF'}}>
                        Leave Approvals
                      </Text>
                      <Text h3 bold style={{color: '#FFFFFF'}}>{leaveBalances.report_approve_pending}</Text>
                      <Text p size={12} style={{color: 'rgba(255,255,255,0.6)'}}>
                        Pending Approvals
                      </Text>
                    </Block>
                  </ScaleCard>
                )}

                {permissions.myRequest && (
                  <ScaleCard onPress={() => handleCardPress('MyLeaveRequests')} style={{width: '48%'}}>
                    <Block flex={0} marginBottom={sizes.sm} padding={sizes.sm} style={lmStyles.glassCardSmall}>
                      <View style={[lmStyles.iconContainerSm, {backgroundColor: '#8B5CF6'}]}>
                        <Ionicons name="document-text-outline" size={22} color="#FFFFFF" />
                      </View>
                      <Text h5 semibold marginTop={sizes.xs} style={{color: '#FFFFFF'}}>
                        My Requests
                      </Text>
                      <Text h3 bold style={{color: '#FFFFFF'}}>{leaveBalances.leave_initiated}</Text>
                      <Text p size={12} style={{color: 'rgba(255,255,255,0.6)'}}>
                        Initiated Requests
                      </Text>
                    </Block>
                  </ScaleCard>
                )}

                {permissions.permissionMenu && (
                  <ScaleCard onPress={() => handleCardPress('Permission')} style={{width: '48%'}}>
                    <Block flex={0} marginBottom={sizes.sm} padding={sizes.sm} style={lmStyles.glassCardSmall}>
                      <View style={[lmStyles.iconContainerSm, {backgroundColor: '#F59E0B'}]}>
                        <Ionicons name="time-outline" size={22} color="#FFFFFF" />
                      </View>
                      <Text h5 semibold marginTop={sizes.xs} style={{color: '#FFFFFF'}}>
                        Permission
                      </Text>
                      <Text p size={11} style={{color: 'rgba(255,255,255,0.7)'}}>
                        Hours: {permissionUsage.remainingHours.toFixed(2)}/3.00
                      </Text>
                      <Text p size={11} style={{color: 'rgba(255,255,255,0.7)'}}>
                        Requests: {permissionUsage.remainingRequests}/2
                      </Text>
                      <Text p size={10} style={{color: 'rgba(255,255,255,0.5)'}}>
                        Remaining this month
                      </Text>
                    </Block>
                  </ScaleCard>
                )}
              </Block>
            </Block>
          )}
        </Block>
      </View>
    </LinearGradient>
  );
};

const lmStyles = StyleSheet.create({
  gradient: {flex: 1},
  header: {
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.2)',
  },
  backBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.1)',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  headerIcon: {
    width: 40,
    height: 40,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  glassCard: {
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderColor: 'rgba(255,255,255,0.2)',
    borderWidth: 1,
    borderRadius: 24,
    padding: 16,
    marginBottom: 12,
  },
  glassCardSmall: {
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderColor: 'rgba(255,255,255,0.2)',
    borderWidth: 1,
    borderRadius: 20,
  },
  iconContainer: {
    width: 44,
    height: 44,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  iconContainerSm: {
    width: 40,
    height: 40,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  divider: {
    height: 1,
    backgroundColor: 'rgba(255,255,255,0.15)',
    marginTop: 8,
    marginBottom: 4,
  },
});

export default LeaveManagement;
