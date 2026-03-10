import React, {useState, useEffect} from 'react';
import {ActivityIndicator, RefreshControl, Alert} from 'react-native';
import {useNavigation} from '@react-navigation/core';
import {Ionicons} from '@expo/vector-icons';

import {useTheme, useTranslation} from '../hooks/';
import {Block, Button, Text} from '../components/';
import ApiService from '../services/api';
import TokenService from '../services/tokenService';

interface LeaveRequest {
  leave_id: number;
  employee_id: number;
  employee_name: string;
  leave_type_name: string;
  leave_mode_name: string;
  start_date: string;
  end_date: string;
  no_of_days: number | null;
  no_of_hrs: string | null;
  leave_reason: string;
  leave_status: string;
  created_at: string;
  duration: number | string | null;
  unit: 'days' | 'hours';
}

const MyLeaveRequests = () => {
  const {t} = useTranslation();
  const navigation = useNavigation();
  const {colors, sizes} = useTheme();
  const [leaveRequests, setLeaveRequests] = useState<LeaveRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  useEffect(() => {
    fetchMyLeaveRequests();
  }, []);

  const fetchMyLeaveRequests = async () => {
    try {
      console.log('=== Starting fetchMyLeaveRequests ===');
      setLoading(true);
      const userData = await TokenService.getUser();
      const employeeId = userData?.id || 525;

      console.log('User Data:', userData);
      console.log('Employee ID:', employeeId);

      // Use the leave-history endpoint with INITIATED status
      const endpoint = `/employee/${employeeId}/leave-history?status=INITIATED`;
      console.log('Calling endpoint:', endpoint);
      const response = await ApiService.get(endpoint);

      console.log('=== Leave History Response ===');
      console.log('response:', response);
      console.log('response.success:', response?.success);
      console.log('response.data:', response?.data);

      if (response?.success && response?.data) {
        const responseData = response.data.data || response.data;  // Handle nested data structure
        console.log('responseData keys:', Object.keys(responseData));
        console.log('responseData.years:', responseData.years);
        
        // Flatten the hierarchical structure: years > months > rows
        let allLeaves: LeaveRequest[] = [];
        
        const yearsKeys = responseData.years ? Object.keys(responseData.years) : [];
        console.log('Years in response:', yearsKeys);
        
        if (responseData.years && typeof responseData.years === 'object' && yearsKeys.length > 0) {
          Object.keys(responseData.years).forEach((year: string) => {
            console.log(`Processing year: ${year}`);
            const yearData = responseData.years[year];
            console.log(`Year data for ${year}:`, yearData);
            
            if (yearData.months && typeof yearData.months === 'object') {
              const monthsKeys = Object.keys(yearData.months);
              console.log(`Months in ${year}:`, monthsKeys);
              
              Object.keys(yearData.months).forEach((month: string) => {
                console.log(`Processing month: ${year}-${month}`);
                const monthData = yearData.months[month];
                console.log(`Month data:`, monthData);
                
                if (monthData.rows && Array.isArray(monthData.rows)) {
                  console.log(`Found ${monthData.rows.length} rows in ${year}-${month}`);
                  
                  monthData.rows.forEach((leave: any, idx: number) => {
                    console.log(`Row ${idx}:`, leave);
                    
                    // Map the API response fields to our interface
                    const mappedLeave: LeaveRequest = {
                      leave_id: leave.leave_id,
                      employee_id: employeeId,
                      employee_name: userData?.first_name || userData?.name || 'Employee',
                      leave_type_name: leave.leave_type_name,
                      leave_mode_name: leave.leave_mode_name,
                      start_date: leave.start_date,
                      end_date: leave.end_date,
                      no_of_days: leave.no_of_days || leave.duration,
                      no_of_hrs: leave.no_of_hrs || leave.duration,
                      leave_reason: leave.leave_reason,
                      leave_status: leave.leave_status,
                      created_at: new Date().toISOString(),
                      duration: leave.duration,
                      unit: leave.unit || 'days',
                    };
                    
                    console.log(`Mapped leave ${idx}:`, mappedLeave);
                    allLeaves.push(mappedLeave);
                  });
                } else {
                  console.log(`No rows found in ${year}-${month}`);
                }
              });
            } else {
              console.log(`No months found in year ${year}`);
            }
          });
        } else {
          console.log('No years data or empty years object');
        }

        console.log('Total leaves flattened:', allLeaves.length);
        console.log('All leaves:', allLeaves);
        
        setLeaveRequests(allLeaves);
        console.log('✓ MyLeaveRequests loaded successfully');
      } else {
        console.log('Response not successful or no data');
        console.log('response?.success:', response?.success);
        console.log('response?.data:', response?.data);
        setLeaveRequests([]);
      }
    } catch (error: any) {
      console.error('=== Error in fetchMyLeaveRequests ===');
      console.error('Error message:', error?.message);
      console.error('Full error:', error);
      setLeaveRequests([]);
      Alert.alert('Error', 'Failed to load leave requests: ' + (error?.message || 'Unknown error'));
    } finally {
      setLoading(false);
      console.log('=== fetchMyLeaveRequests completed ===');
    }
  };

  const onRefresh = async () => {
    setRefreshing(true);
    await fetchMyLeaveRequests();
    setRefreshing(false);
  };

  const getStatusColor = (status: string): string => {
    const upperStatus = status?.toUpperCase() || '';
    if (upperStatus === 'APPROVED' || upperStatus === 'APPROVE') return '#4CAF50';
    if (upperStatus === 'REJECTED' || upperStatus === 'REJECT') return '#F44336';
    if (upperStatus === 'PENDING' || upperStatus === 'INITIATED') return '#dd7600';
    return '#757575';
  };

  const getStatusBgColor = (status: string): string => {
    const upperStatus = status?.toUpperCase() || '';
    if (upperStatus === 'APPROVED' || upperStatus === 'APPROVE') return '#E8F5E9';
    if (upperStatus === 'REJECTED' || upperStatus === 'REJECT') return '#FFEBEE';
    if (upperStatus === 'PENDING' || upperStatus === 'INITIATED') return '#FFF3E0';
    return '#F5F5F5';
  };

  const getDurationDisplay = (leave: LeaveRequest): {value: string | number; unit: string} => {
    // Handle hours (OD and Permission leaves)
    if (leave.unit === 'hours' && leave.duration) {
      const hours = typeof leave.duration === 'string' ? parseFloat(leave.duration) : leave.duration;
      return {
        value: hours,
        unit: 'hrs'
      };
    }
    
    // Handle days (standard leaves)
    if (leave.unit === 'days' && leave.duration) {
      return {
        value: leave.duration,
        unit: 'days'
      };
    }
    
    // Fallback to old fields if present
    if (leave.no_of_days) {
      return {
        value: leave.no_of_days,
        unit: 'days'
      };
    }
    
    if (leave.no_of_hrs) {
      return {
        value: leave.no_of_hrs,
        unit: 'hrs'
      };
    }
    
    return {
      value: '-',
      unit: ''
    };
  };

  if (loading) {
    return (
      <Block safe center>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text p marginTop={sizes.sm}>Loading your leave requests...</Text>
      </Block>
    );
  }

  return (
    <Block safe marginTop={sizes.md}>
      <Block
        scroll
        paddingHorizontal={sizes.s}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[colors.primary]}
            tintColor={colors.primary}
          />
        }
        contentContainerStyle={{paddingBottom: sizes.padding}}>
        
        {/* Header */}
        {/* <Block
          color={colors.card}
          flex={0}
          padding={sizes.sm}
          marginBottom={sizes.sm}
          radius={sizes.cardRadius}>
          <Button
            row
            flex={0}
            justify="flex-start"
            marginBottom={sizes.sm}
            onPress={() => navigation.goBack()}>
            <Ionicons name="chevron-back" size={24} color={colors.primary} />
            <Text h5 marginLeft={sizes.s} semibold>
              My Leave Requests
            </Text>
          </Button>
        </Block> */}

        {/* Content */}
        {leaveRequests.length === 0 ? (
          <Block flex={0} align="center" justify="center" marginTop={sizes.l}>
            <Ionicons name="document-text-outline" size={48} color={colors.primary} opacity={0.3} />
            <Text h5 marginTop={sizes.sm} opacity={0.6}>
              No Leave Requests
            </Text>
            <Text p marginTop={sizes.xs} opacity={0.5}>
              You haven't applied for any leave yet
            </Text>
          </Block>
        ) : (
          <>
            <Text h5 marginBottom={sizes.sm} color={colors.primary}>
              Total Requests: {leaveRequests.length}
            </Text>
            {leaveRequests.map((leave) => (
              <Block
                key={leave.leave_id}
                card
                flex={0}
                marginBottom={sizes.sm}
                padding={sizes.sm}
                style={{backgroundColor: getStatusBgColor(leave.leave_status)}}>
                {/* Header with Leave Type and Status */}
                <Block row align="center" justify="space-between" marginBottom={sizes.xs}>
                  <Block flex={1}>
                    <Text h5 semibold style={{color: colors.text}}>
                      {leave.leave_type_name}
                    </Text>
                  </Block>
                  <Block
                    flex={0}
                    radius={sizes.s}
                    padding={sizes.xs}
                    paddingHorizontal={sizes.sm}
                    style={{backgroundColor: getStatusColor(leave.leave_status)}}>
                    <Text size={10} white bold transform="uppercase">
                      {leave.leave_status}
                    </Text>
                  </Block>
                </Block>

                {/* Dates and Days in compact row */}
                <Block row justify="space-between" marginBottom={sizes.xs}>
                  <Block flex={1}>
                    <Text size={10} opacity={0.6} marginBottom={2}>
                      From
                    </Text>
                    <Text size={11} semibold>
                      {leave.start_date}
                    </Text>
                  </Block>
                  <Block flex={1} marginLeft={sizes.xs}>
                    <Text size={10} opacity={0.6} marginBottom={2}>
                      To
                    </Text>
                    <Text size={11} semibold>
                      {leave.end_date}
                    </Text>
                  </Block>
                  <Block flex={0.7}>
                    <Text size={10} opacity={0.6} marginBottom={2}>
                      {getDurationDisplay(leave).unit === 'days' ? 'Days' : 'Duration'}
                    </Text>
                    <Block
                      radius={sizes.s}
                      padding={4}
                      align="center"
                      style={{
                        backgroundColor: getStatusColor(leave.leave_status),
                      }}>
                      <Text size={12} semibold white>
                        {getDurationDisplay(leave).value} {getDurationDisplay(leave).unit}
                      </Text>
                    </Block>
                  </Block>
                </Block>

                {/* Mode and Reason in compact format */}
                <Block row justify="space-between" marginBottom={sizes.xs}>
                  <Block flex={1}>
                    <Text size={10} opacity={0.6} marginBottom={2}>
                      Mode
                    </Text>
                    <Text size={11}>
                      {leave.leave_mode_name}
                    </Text>
                  </Block>
                  {/* Reason */}
                {leave.leave_reason && (
                  <Block>
                    <Text size={10} opacity={0.6} marginBottom={2}>
                      Reason
                    </Text>
                    <Text size={11} style={{color: colors.text}}>
                      {leave.leave_reason}
                    </Text>
                  </Block>
                )}
                </Block>

                
              </Block>
            ))}
          </>
        )}
      </Block>
    </Block>
  );
};

export default MyLeaveRequests;
