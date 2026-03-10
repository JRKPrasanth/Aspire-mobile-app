import React, {useState, useEffect} from 'react';
import {Pressable, ActivityIndicator, RefreshControl} from 'react-native';
import {useNavigation} from '@react-navigation/core';
import {Ionicons} from '@expo/vector-icons';

import {useTheme, useTranslation} from '../hooks/';
import {Block, Text} from '../components/';
import ApiService from '../services/api';
import TokenService from '../services/tokenService';
import ManagerConfig from '../config/managerConfig';
import PermissionService from '../services/permissionService';

const LeaveManagement = () => {
  const {t} = useTranslation();
  const navigation = useNavigation();
  const {colors, sizes} = useTheme();
  const [leaveBalances, setLeaveBalances] = useState({
    cl_balance_count: 0,
    el_balance_count: 0,
    compoff_balance_count: 0,
    leave_initiated: 0,
    report_approve_pending: 0,
    is_manager: false, // Flag to check if user is a manager
  });
  const [permissionUsage, setPermissionUsage] = useState({
    requestCount: 0,
    totalHours: 0,
    remainingHours: 3.0,
    remainingRequests: 2,
  });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    fetchLeaveBalances();
    fetchPermissionUsage();
  }, []);

  const fetchLeaveBalances = async () => {
    try {
      const userData = await TokenService.getUser();
      const employeeId = userData?.id || 525;

      console.log('[LeaveManagement] Fetching leave balances for employee:', employeeId);

      const response = await ApiService.post('/leave-balances', {
        employee_id: employeeId,
      });

      console.log('[LeaveManagement] Leave balances response:', JSON.stringify(response, null, 2));

      if (response.success && response.data) {
        // Determine if user is a manager using the centralized config
        console.log('[LeaveManagement] leave-balances data:', response.data);
        
        const isManager = response.data.is_manager !== undefined 
          ? response.data.is_manager  // Use backend value if available
          : ManagerConfig.isManager(userData, response.data.report_approve_pending); // Otherwise calculate on frontend
        
        setLeaveBalances({
          cl_balance_count: response.data.cl_balance_count || 0,
          el_balance_count: response.data.el_balance_count || 0,
          compoff_balance_count: response.data.compoff_balance_count || 0,
          leave_initiated: response.data.leave_initiated || 0,
          report_approve_pending: response.data.report_approve_pending || 0,
          is_manager: isManager
        });
        
        console.log('[LeaveManagement] Leave balances set successfully');
      } else {
        console.error('[LeaveManagement] Failed to fetch leave balances:', response.message || 'Unknown error');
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
    await Promise.all([fetchLeaveBalances(), fetchPermissionUsage()]);
    setRefreshing(false);
  };

  const fetchPermissionUsage = async () => {
    try {
      const userData = await TokenService.getUser();
      const employeeId = userData?.id || 152;

      // Get current month in YYYY-MM format
      const now = new Date();
      const year = now.getFullYear();
      const month = String(now.getMonth() + 1).padStart(2, '0');
      const monthStr = `${year}-${month}`;

      console.log('[LeaveManagement] Fetching permission usage for month:', monthStr, 'Employee:', employeeId);

      const response = await ApiService.get(
        `/employee/${employeeId}/permission-quota?month=${monthStr}`
      );
      
      console.log('[LeaveManagement] Permission quota response:', JSON.stringify(response, null, 2));

      if (response && response.success) {
        // Handle nested data structure - API wraps in response.data.data
        const data = response.data?.data || response.data;
        
        console.log('[LeaveManagement] Extracted data:', data);
        
        // Extract from the actual API response structure
        // API provides values as strings like "1.30" for 1 hour 30 minutes
        const requestCount = data?.permission_requests?.total_submitted || 0;
        const totalHours = parseFloat(data?.permission_hours?.total_submitted || '0.00');
        const remainingHours = parseFloat(data?.permission_hours?.remaining_hours || '3.00');
        const remainingRequests = data?.permission_requests?.remaining ?? 2;

        console.log('[LeaveManagement] Parsed permission usage:', {
          requestCount,
          totalHours,
          remainingHours,
          remainingRequests,
          canSubmit: data?.permission_requests?.can_submit,
        });

        setPermissionUsage({
          requestCount,
          totalHours,
          remainingHours,
          remainingRequests,
        });
      } else {
        console.warn('[LeaveManagement] Unexpected API response:', response);
        console.warn('[LeaveManagement] Response success:', response?.success);
        console.warn('[LeaveManagement] Response message:', response?.message);
        
        // Set default values if API fails
        setPermissionUsage({
          requestCount: 0,
          totalHours: 0,
          remainingHours: 3.0,
          remainingRequests: 2,
        });
      }
    } catch (error: any) {
      console.error('[LeaveManagement] Error fetching permission usage:', error?.message);
      console.error('[LeaveManagement] Error details:', (error as any).response?.data || (error as any).message);
      
      // Set default values on error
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
    <Block safe>
      {/* Leave Cards */}
      <Block
        scroll
        paddingHorizontal={sizes.padding}
        paddingTop={sizes.sm}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[colors.primary]}
            tintColor={colors.primary}
          />
        }
        contentContainerStyle={{paddingBottom: sizes.l}}>
        
        {loading ? (
          <Block flex={0} align="center" justify="center" marginTop={sizes.xl}>
            <ActivityIndicator size="large" color={colors.primary} />
          </Block>
        ) : (
          <Block row wrap="wrap" justify="space-between" marginTop={sizes.sm}>

            {/* Card 3: Leave Balance Table - Compact View */}
            <Block
              card
              flex={0}
              marginBottom={sizes.sm}
              padding={sizes.sm}
              style={{backgroundColor: '#E8F5E9', width: '100%'}}>
              <Block
                flex={0}
                radius={sizes.s}
                padding={sizes.s}
                marginBottom={sizes.sm}
                style={{backgroundColor: '#4CAF50', alignSelf: 'flex-start'}}>
                <Ionicons name="calendar-outline" size={24} color="#FFFFFF" />
              </Block>
              <Text h5 semibold marginBottom={sizes.m} style={{color: '#2E7D32'}}>
                Leave Balance
              </Text>

              {/* Table Headers */}
              <Block row marginBottom={sizes.s} justify="space-around">
                <Text semibold style={{flex: 1, textAlign: 'center', color: '#2E7D32', fontSize: 12}}>
                  CL
                </Text>
                <Text semibold style={{flex: 1, textAlign: 'center', color: '#2E7D32', fontSize: 12}}>
                  EL
                </Text>
                <Text semibold style={{flex: 1, textAlign: 'center', color: '#2E7D32', fontSize: 12}}>
                  CO
                </Text>
              </Block>

              {/* Separator Line */}
              <Block
                style={{
                  height: 1,
                  backgroundColor: '#81C784',
                  marginBottom: sizes.s,
                }}
              />

              {/* Table Values */}
              <Block row justify="space-around">
                <Text h5 bold style={{flex: 1, textAlign: 'center', color: '#1B5E20'}}>
                  {leaveBalances.cl_balance_count}
                </Text>
                <Text h5 bold style={{flex: 1, textAlign: 'center', color: '#1B5E20'}}>
                  {leaveBalances.el_balance_count}
                </Text>
                <Text h5 bold style={{flex: 1, textAlign: 'center', color: '#1B5E20'}}>
                  {leaveBalances.compoff_balance_count}
                </Text>
              </Block>

              {/* Footer Text */}
              <Text p size={10} style={{color: '#66BB6A', marginTop: sizes.s, textAlign: 'center'}}>
                Days Available
              </Text>
            </Block>

            {/* Card 1: Leave Request - Apply for New Leave */}
            <Pressable
              onPress={() => handleCardPress('LeaveRequest')}
              style={({pressed}) => [{
                width: '48%',
                opacity: pressed ? 0.7 : 1,
              }]}>
              <Block
                card
                flex={0}
                marginBottom={sizes.sm}
                padding={sizes.sm}
                style={{backgroundColor: '#E1F5FE'}}>
                <Block
                  flex={0}
                  radius={sizes.s}
                  padding={sizes.s}
                  marginBottom={sizes.s}
                  style={{backgroundColor: '#0288D1', alignSelf: 'flex-start'}}>
                  <Ionicons name="add-circle-outline" size={24} color="#FFFFFF" />
                </Block>
                <Text h5 semibold marginBottom={sizes.xs} style={{color: '#01579B'}}>
                  Leave Request / Permission
                </Text>
                <Text h3 bold marginBottom={sizes.m} style={{color: '#4A148C'}}>
                  
                </Text>
                <Text p size={12} style={{color: '#0288D1'}}>
                  Apply for Leave
                </Text>
              </Block>
            </Pressable>

            {/* Card 7: Leave Approval Pending - ONLY IF USER HAS PERMISSION */}
            {PermissionService.canAccessLeaveApproval() && leaveBalances.report_approve_pending > 0 && (
              <Pressable
                onPress={() => handleCardPress('LeaveApprove')}
                style={({pressed}) => [{
                  width: '48%',
                  opacity: pressed ? 0.7 : 1,
                }]}>
                <Block
                  card
                  flex={0}
                  marginBottom={sizes.sm}
                  padding={sizes.sm}
                  style={{backgroundColor: '#FFEBEE'}}>
                  <Block
                    flex={0}
                    radius={sizes.s}
                    padding={sizes.s}
                    marginBottom={sizes.s}
                    style={{backgroundColor: '#F44336', alignSelf: 'flex-start'}}>
                    <Ionicons name="hourglass-outline" size={24} color="#FFFFFF" />
                  </Block>
                  <Text h5 semibold marginBottom={sizes.xs} style={{color: '#C62828'}}>
                    Leave {'\n'}Approvals
                  </Text>
                  <Text h3 bold marginBottom={sizes.xs} style={{color: '#B71C1C'}}>
                    {leaveBalances.report_approve_pending}
                  </Text>
                  <Text p size={12} style={{color: '#E57373'}}>
                    Pending Approvals
                  </Text>
                </Block>
              </Pressable>
            )}

            {/* Card 2: My Leave Requests - View Initiated Requests (Clickable) */}
            <Pressable
              onPress={() => handleCardPress('MyLeaveRequests')}
              style={({pressed}) => [{
                width: '48%',
                opacity: pressed ? 0.7 : 1,
              }]}>
              <Block
                card
                flex={0}
                marginBottom={sizes.sm}
                padding={sizes.sm}
                style={{backgroundColor: '#F3E5F5'}}>
                <Block
                  flex={0}
                  radius={sizes.s}
                  padding={sizes.s}
                  marginBottom={sizes.s}
                  style={{backgroundColor: '#9C27B0', alignSelf: 'flex-start'}}>
                  <Ionicons name="document-text-outline" size={24} color="#FFFFFF" />
                </Block>
                <Text h5 semibold marginBottom={sizes.xs} style={{color: '#6A1B9A'}}>
                  My Requests
                </Text>
                <Text h3 bold marginBottom={sizes.xs} style={{color: '#4A148C'}}>
                  {leaveBalances.leave_initiated}
                </Text>
                <Text p size={12} style={{color: '#BA68C8'}}>
                  Initiated Requests
                </Text>
              </Block>
            </Pressable>

            {/* Card 6: Permission & OD - Monthly Limit Display (Not Clickable) */}
            <Block
              card
              flex={0}
              marginBottom={sizes.sm}
              padding={sizes.sm}
              style={{backgroundColor: '#FFF9C4', width: '48%'}}>
              <Block
                flex={0}
                radius={sizes.s}
                padding={sizes.s}
                marginBottom={sizes.s}
                style={{backgroundColor: '#FBC02D', alignSelf: 'flex-start'}}>
                <Ionicons name="time-outline" size={24} color="#FFFFFF" />
              </Block>
              <Text h5 semibold marginBottom={sizes.xs} style={{color: '#F57F17'}}>
                Permission
              </Text>
              <Block row justify="space-between" marginBottom={sizes.xs}>
                <Text p size={11} style={{color: '#F9A825'}}>
                  Hours: {permissionUsage.remainingHours.toFixed(2)}/3.00
                </Text>
                </Block>
                <Block row justify="space-between">
                <Text p size={11} style={{color: '#F9A825'}}>
                  Requests: {permissionUsage.remainingRequests}/2
                </Text>
              </Block>
              <Text p size={10} style={{color: '#FBC02D'}}>
                Remaining this month
              </Text>
            </Block>


          </Block>
        )}
      </Block>
    </Block>
  );
};

export default LeaveManagement;
