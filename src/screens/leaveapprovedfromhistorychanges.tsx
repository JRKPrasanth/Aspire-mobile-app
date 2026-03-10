import React, {useState, useEffect} from 'react';
import {Pressable, Modal, ActivityIndicator, Alert, TextInput, ScrollView} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useTheme, useTranslation} from '../hooks';
import {Block, Button, Text} from '../components';
import ApiService from '../services/api';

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
}

interface LeaveDetail {
  leave_id: number;
  employee_id: number;
  employee_name: string;
  employee_number: string;
  leave_type_name: string;
  leave_type: number; // Actual field in database
  leave_mode_name: string;
  leave_mode: number; // Actual field in database
  start_date: string;
  end_date: string;
  no_of_days: number | null;
  alloted_days: number | null;
  no_of_hrs: string | null;
  alloted_hrs: string | null;
  leave_reason: string;
  session: string;
  company_id: number;
  forwarded_id: number;
  leave_status: string;
  created_at: string;
  approver_id: number;
}

const LeaveApprove = () => {
  const {t} = useTranslation();
  const {colors, sizes, gradients} = useTheme();
  const insets = useSafeAreaInsets();

  const [pendingLeaves, setPendingLeaves] = useState<LeaveRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedLeave, setSelectedLeave] = useState<LeaveDetail | null>(null);
  const [showDetailModal, setShowDetailModal] = useState(false);
  const [allotedDays, setAllotedDays] = useState('');
  const [savingAllotment, setSavingAllotment] = useState(false);
  const [lopDays, setLopDays] = useState(0);
  const [approvalComments, setApprovalComments] = useState('');
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [leaveHistory, setLeaveHistory] = useState<any>(null);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [expandedMonths, setExpandedMonths] = useState<string[]>([]);

  useEffect(() => {
    fetchPendingApprovals();
  }, []);

  // Calculate LOP (Leave Without Pay) in real-time
  useEffect(() => {
    if (selectedLeave) {
      const requested = parseFloat(selectedLeave.no_of_days?.toString() || '0');
      const allotted = parseFloat(allotedDays) || 0;
      const lop = Math.max(0, requested - allotted);
      setLopDays(lop);
      console.log('LOP Calculation:', { requested, allotted, lop });
    }
  }, [allotedDays, selectedLeave]);

  const fetchPendingApprovals = async () => {
    try {
      console.log('=== Starting fetchPendingApprovals ===');
      setLoading(true);
      const response = await ApiService.get('/approvals/pending');
      
      console.log('Full API Response:', JSON.stringify(response, null, 2));
      console.log('response.success:', response.success);
      console.log('response.data type:', typeof response.data);
      console.log('response.data:', response.data);
      console.log('Is response.data an array?', Array.isArray(response.data));
      
      // Check if data is nested
      if (response.data && typeof response.data === 'object') {
        console.log('response.data keys:', Object.keys(response.data));
        console.log('response.data.data:', response.data.data);
        console.log('response.data.leaves:', response.data.leaves);
        console.log('response.data.pending:', response.data.pending);
      }
      
      if (response.success && response.data) {
        // Try different possible response structures
        let leavesData = [];
        
        if (Array.isArray(response.data)) {
          // Direct array
          leavesData = response.data;
          console.log('Data is direct array');
        } else if (Array.isArray(response.data.data)) {
          // Nested in data.data
          leavesData = response.data.data;
          console.log('Data is in response.data.data');
        } else if (Array.isArray(response.data.leaves)) {
          // Nested in data.leaves
          leavesData = response.data.leaves;
          console.log('Data is in response.data.leaves');
        } else if (Array.isArray(response.data.pending)) {
          // Nested in data.pending
          leavesData = response.data.pending;
          console.log('Data is in response.data.pending');
        } else {
          console.log('Could not find array in response, checking all properties');
          // Try to find any array property
          for (const key in response.data) {
            if (Array.isArray(response.data[key])) {
              leavesData = response.data[key];
              console.log(`Found array in response.data.${key}`);
              break;
            }
          }
        }
        
        console.log('Final leaves data to set:', leavesData);
        console.log('Number of leaves:', leavesData.length);
        setPendingLeaves(leavesData);
        console.log('pendingLeaves state updated successfully');
      } else {
        console.log('Response not successful or no data, setting empty array');
        setPendingLeaves([]);
      }
    } catch (error: any) {
      console.error('=== Error in fetchPendingApprovals ===');
      console.error('Error details:', error);
      console.error('Error message:', error?.message);
      console.error('Error stack:', error?.stack);
      Alert.alert('Error', 'Failed to load pending approvals: ' + (error?.message || 'Unknown error'));
      setPendingLeaves([]);
    } finally {
      setLoading(false);
      console.log('=== fetchPendingApprovals completed ===');
    }
  };

  const fetchLeaveDetails = async (leaveId: number) => {
    try {
      console.log('=== Fetching leave details for ID:', leaveId);
      const response = await ApiService.get(`/approvals/${leaveId}`);
      
      console.log('Leave details response:', JSON.stringify(response, null, 2));
      
      // Check for nested data structures
      let leaveData = null;
      
      if (response.success && response.data) {
        // Try different possible paths
        if (response.data.leave) {
          leaveData = response.data.leave;
          console.log('Found leave at response.data.leave');
        } else if (response.data.data && response.data.data.leave) {
          leaveData = response.data.data.leave;
          console.log('Found leave at response.data.data.leave');
        } else if (response.data.data) {
          leaveData = response.data.data;
          console.log('Found leave at response.data.data');
        }
        
        if (leaveData) {
          console.log('Setting selected leave:', leaveData);
          console.log('Leave data keys:', Object.keys(leaveData));
          console.log('employee_id from leaveData:', leaveData.employee_id);
          setSelectedLeave(leaveData);
          // Pre-fill alloted_days with no_of_days if alloted_days is not set
          const initialDays = leaveData.alloted_days?.toString() || leaveData.no_of_days?.toString() || '';
          setAllotedDays(initialDays);
          setShowDetailModal(true);
        } else {
          console.log('Invalid response structure for leave details');
          console.log('Available keys in response.data:', Object.keys(response.data));
          Alert.alert('Error', 'Invalid leave details received');
        }
      }
    } catch (error: any) {
      console.error('=== Error fetching leave details ===');
      console.error('Error:', error);
      console.error('Error message:', error?.message);
      Alert.alert('Error', 'Failed to load leave details: ' + (error?.message || 'Unknown error'));
    }
  };

  const fetchLeaveHistory = async (employeeId: number) => {
    try {
      console.log('=== Fetching leave history for employee:', employeeId);
      setLoadingHistory(true);
      setShowHistoryModal(true);
      
      // ✅ Backend Filtering: Only APPROVED leaves
      const response = await ApiService.get(
        `/employee/${employeeId}/leave-history?status=APPROVED,REJECTED,INITIATED`
      );
      
      console.log('Leave history full response:', JSON.stringify(response, null, 2));
      console.log('=== API ANALYSIS ===');
      console.log('Response data structure:', response.data);
      console.log('Approved count from API:', response.data?.data?.approved_count || response.data?.approved_count);
      console.log('Initiated count from API:', response.data?.data?.initiated_count || response.data?.initiated_count);
      console.log('Rejected count from API:', response.data?.data?.rejected_count || response.data?.rejected_count);
      
      if (response.success && response.data) {
        const responseData = response.data.data || response.data;
        console.log('✓ Leave history loaded');
        console.log('Total approved leaves:', responseData.approved_count);
        console.log('Years in response:', Object.keys(responseData.years || {}));
        
        // Transform the nested structure to flat monthly array for easier rendering
        const transformedData = {
          ...responseData,
          monthlyFlat: [] as any[]
        };
        
        // Convert nested years.2025.months.12 to flat array with month_yr
        if (responseData.years) {
          Object.keys(responseData.years).forEach(year => {
            const yearData = responseData.years[year];
            if (yearData.months) {
              Object.keys(yearData.months).forEach(month => {
                const monthData = yearData.months[month];
                
                // Format month name (e.g., "December 2025")
                const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 
                                    'July', 'August', 'September', 'October', 'November', 'December'];
                const monthName = monthNames[parseInt(month) - 1] || month;
                
                transformedData.monthlyFlat.push({
                  month_yr: `${year}-${month.padStart(2, '0')}`, // "2025-12"
                  display_name: `${monthName} `,          // "December 2025"
                  year: year,
                  month: month,
                  total: monthData.total,
                  unit: monthData.unit,
                  rows: monthData.rows
                });
              });
            }
          });
        }
        
        // Sort by year-month descending (newest first)
        transformedData.monthlyFlat.sort((a: any, b: any) => b.month_yr.localeCompare(a.month_yr));
        
        console.log('✓ Transformed monthly data:', transformedData.monthlyFlat.length, 'months');
        console.log('Months:', transformedData.monthlyFlat.map((m: any) => m.display_name).join(', '));
        setLeaveHistory(transformedData);
      } else {
        console.log('Response not successful or missing data');
        setShowHistoryModal(false);
        Alert.alert('Error', 'Failed to load leave history');
      }
    } catch (error: any) {
      console.error('Error fetching leave history:', error?.message);
      setShowHistoryModal(false);
      Alert.alert('Error', 'Failed to load leave history: ' + (error?.message || 'Unknown error'));
    } finally {
      setLoadingHistory(false);
    }
  };

  const toggleMonth = (monthYr: string) => {
    setExpandedMonths(prev => 
      prev.includes(monthYr) 
        ? prev.filter(m => m !== monthYr)
        : [...prev, monthYr]
    );
  };

  const createLOPLeave = async (lopDays: number) => {
    /**
     * Creates a separate LOP (Leave Without Pay) leave request
     * This is saved as leave_type_id: 276 with status APPROVED
     * HR uses this for payroll calculation
     */
    if (!selectedLeave || lopDays <= 0) {
      console.log('Cannot create LOP leave: missing data or lopDays <= 0');
      return false;
    }

    try {
      console.log('=== Creating LOP Leave ===');
      console.log('LOP Days:', lopDays);
      console.log('Original Leave Type Name:', selectedLeave.leave_type_name);
      console.log('Original Leave Type ID:', selectedLeave.leave_type);
      console.log('Original Leave Mode Name:', selectedLeave.leave_mode_name);
      console.log('Original Leave Mode ID:', selectedLeave.leave_mode);
      console.log('Original Forwarded ID:', selectedLeave.forwarded_id);
      console.log('Employee ID:', selectedLeave.employee_id);
      console.log('Company ID:', selectedLeave.company_id);

      // Validate required fields
      if (!selectedLeave.employee_id) {
        console.error('Missing employee_id');
        Alert.alert('Error', 'Employee ID is missing from leave data');
        return false;
      }
      
      if (!selectedLeave.leave_mode) {
        console.error('Missing leave_mode');
        Alert.alert('Error', 'Leave mode is missing from leave data');
        return false;
      }

      if (!selectedLeave.company_id) {
        console.error('Missing company_id');
        Alert.alert('Error', 'Company ID is missing from leave data');
        return false;
      }
console.log('LOP selectedLeave Payload:', JSON.stringify(selectedLeave, null, 2));
      // API expects leave_type and leave_mode (not _id versions)
      const lopLeavePayload = {
        employee_id: selectedLeave.employee_id,
        leave_type_id: 276, // Leave with No Pay type ID
        leave_mode_id: selectedLeave.leave_mode, // Use the original leave mode ID
        reason: `LOP for ${selectedLeave.leave_type_name}`, // Auto-generated reason
        approver_id: selectedLeave.forwarded_id, // Reference to the original leave
        leave_status: 'APPROVED', // Automatically approved
        company_id: selectedLeave.company_id,
        start_date: selectedLeave.start_date,
        end_date: selectedLeave.end_date,
        no_of_days: lopDays.toString(), // Convert to string
      };

      console.log('LOP Leave Payload:', JSON.stringify(lopLeavePayload, null, 2));

      const response = await ApiService.post('/leave_request', lopLeavePayload);

      console.log('LOP Leave Creation Response:', JSON.stringify(response, null, 2));

      if (response.success) {
        console.log('✓ LOP Leave created successfully');
        console.log('LOP Leave ID:', response.data?.leave_id || 'Not returned');
        return true;
      } else {
        const errorMsg = response.message || response.error || 'Unknown error';
        console.error('✗ LOP Leave creation failed:', errorMsg);
        console.error('Full response:', JSON.stringify(response, null, 2));
        console.error('Payload that was sent:', JSON.stringify(lopLeavePayload, null, 2));
        return false;
      }
    } catch (error: any) {
      console.error('=== Error creating LOP leave ===');
      console.error('Error:', error);
      console.error('Error message:', error?.message);
      return false;
    }
  };

  const saveAllotedDays = async () => {
    if (!selectedLeave) {
      console.log('No selected leave, cannot save');
      return;
    }

    const allottedValue = parseFloat(allotedDays);
    const requestedValue = parseFloat(selectedLeave.no_of_days?.toString() || '0');

    // Validation
    if (isNaN(allottedValue) || allottedValue < 0) {
      Alert.alert('Invalid Input', 'Please enter a valid number of days (0 or greater)');
      return;
    }

    if (allottedValue > requestedValue) {
      Alert.alert(
        'Invalid Allotment',
        `Allotted days (${allottedValue}) cannot exceed requested days (${requestedValue})`
      );
      return;
    }

    const lopValue = Math.max(0, requestedValue - allottedValue);
    const statusMsg = lopValue > 0 
      ? `This will result in ${lopValue} day(s) as Leave Without Pay (LOP).`
      : 'Full leave will be approved.';

    Alert.alert(
      'Confirm Approval',
      `Approve ${allottedValue} of ${requestedValue} days?\n\n${statusMsg}`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Approve',
          onPress: async () => {
            try {
              console.log('=== Approving with alloted days ===');
              console.log('Leave ID:', selectedLeave.leave_id);
              console.log('Alloted days:', allottedValue);
              console.log('LOP days:', lopValue);
              
              setSavingAllotment(true);
              
              // Step 1: If LOP > 0, create LOP leave FIRST
              if (lopValue > 0) {
                console.log('Creating LOP leave for', lopValue, 'days...');
                const lopCreated = await createLOPLeave(lopValue);
                
                if (!lopCreated) {
                  console.error('✗ LOP creation failed, aborting approval');
                  Alert.alert(
                    'Error', 
                    'Failed to create LOP leave. Main leave approval cancelled.\n\nPlease try again or contact support.'
                  );
                  setSavingAllotment(false);
                  return;
                }
                
                console.log('✓ LOP leave created successfully, proceeding with main leave approval...');
              }
              
              // Step 2: Approve the main leave with alloted_days (only after LOP is created if needed)
              const response = await ApiService.post(
                `/approvals/${selectedLeave.leave_id}/decision`,
                {
                  decision: 'APPROVE',
                  alloted_days: allottedValue,
                  comments: approvalComments || null,
                }
              );
              
              console.log('Main leave approval response:', JSON.stringify(response, null, 2));
              
              if (response.success) {
                console.log('✓ Main leave approved successfully');
                
                // Step 3: Update main leave status to APPROVED and fill lop_days (only if LOP was created)
                if (lopValue > 0) {
                  try {
                    console.log('=== Updating main leave with status APPROVED and lop_days ===');
                    const updatePayload = {
                      leave_status: 'APPROVED',
                      lop_days: lopValue,
                    };
                    console.log('Update Payload:', updatePayload);
                    
                    const updateResponse = await ApiService.put(
                      `/leave_request/${selectedLeave.leave_id}`,
                      updatePayload
                    );
                    
                    console.log('Update Response:', JSON.stringify(updateResponse, null, 2));
                    
                    if (updateResponse.success) {
                      console.log('✓ Main leave updated with status APPROVED and lop_days');
                    } else {
                      console.warn('⚠ Main leave status update had issues:', updateResponse.message);
                    }
                  } catch (updateError: any) {
                    console.warn('⚠ Could not update main leave status:', updateError?.message);
                  }
                }

                // Step 4: Show final success message
                if (lopValue > 0) {
                  Alert.alert(
                    'Success',
                    `Leave partially approved!\n\n✓ Main Leave: ${allottedValue} days (${selectedLeave.leave_type_name}) - APPROVED\n✓ LOP Leave: ${lopValue} day(s) (Leave with No Pay - Auto-Approved)\n\nMain leave status updated to APPROVED with lop_days filled.\nHR will use LOP leave for payroll calculation.`
                  );
                } else {
                  Alert.alert(
                    'Success',
                    `Leave fully approved!\n\nApproved: ${allottedValue} days\n✓ Full leave accepted`
                  );
                }

                setShowDetailModal(false);
                setApprovalComments('');
                setAllotedDays('');
                setLopDays(0);
                fetchPendingApprovals();
              } else {
                console.log('Main leave approval failed:', response);
                Alert.alert('Error', response.message || 'Failed to approve leave');
              }
            } catch (error: any) {
              console.error('=== Error approving leave ===');
              console.error('Error:', error);
              console.error('Error message:', error?.message);
              Alert.alert('Error', 'Failed to approve leave: ' + (error?.message || 'Unknown error'));
            } finally {
              setSavingAllotment(false);
            }
          }
        }
      ]
    );
  };

  const handleApprove = async (id: number) => {
    Alert.alert(
      'Approve Leave',
      'Are you sure you want to approve this leave request?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Approve',
          onPress: async () => {
            try {
              setLoading(true);
              const response = await ApiService.post(`/approvals/${id}/decision`, {
                decision: 'APPROVE',
                comments: approvalComments || null,
              });

              console.log('Approve response:', response);

              if (response.success) {
                Alert.alert('Success', 'Leave approved successfully');
                fetchPendingApprovals();
              } else {
                Alert.alert('Error', response.message || 'Failed to approve leave');
              }
            } catch (error: any) {
              console.error('Error approving leave:', error);
              Alert.alert('Error', 'Failed to approve leave: ' + (error?.message || 'Unknown error'));
            } finally {
              setLoading(false);
            }
          }
        }
      ]
    );
  };

  const handleReject = async (id: number) => {
    Alert.alert(
      'Reject Leave',
      'Are you sure you want to reject this leave request?',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Reject',
          style: 'destructive',
          onPress: async () => {
            try {
              setLoading(true);
              const response = await ApiService.post(`/approvals/${id}/decision`, {
                decision: 'REJECT',
                comments: approvalComments || null,
              });

              console.log('Reject response:', response);

              if (response.success) {
                Alert.alert('Success', 'Leave rejected successfully');
                fetchPendingApprovals();
              } else {
                Alert.alert('Error', response.message || 'Failed to reject leave');
              }
            } catch (error: any) {
              console.error('Error rejecting leave:', error);
              Alert.alert('Error', 'Failed to reject leave: ' + (error?.message || 'Unknown error'));
            } finally {
              setLoading(false);
            }
          }
        }
      ]
    );
  };

  console.log('=== Render LeaveApprove ===');
  console.log('loading state:', loading);
  console.log('pendingLeaves:', pendingLeaves);
  console.log('pendingLeaves length:', pendingLeaves?.length);
  console.log('pendingLeaves is array?', Array.isArray(pendingLeaves));

  if (loading) {
    console.log('Showing loading indicator');
    return (
      <Block safe center>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text p marginTop={sizes.sm}>Loading pending approvals...</Text>
      </Block>
    );
  }

  console.log('Not loading, checking pendingLeaves...');

  return (
    <Block safe>
      <Block scroll padding={sizes.padding} paddingBottom={insets.bottom + sizes.padding} showsVerticalScrollIndicator={false}>
        {!pendingLeaves || pendingLeaves.length === 0 ? (
          <Block center marginTop={sizes.xl}>
            <Text h5 color={colors.gray}>No pending approvals</Text>
            <Text p marginTop={sizes.sm} color={colors.gray}>
              {pendingLeaves === undefined ? 'Data is undefined' : ''}
            </Text>
          </Block>
        ) : (
          <>
            <Text h5 marginBottom={sizes.sm}>
              Total Approvals: {pendingLeaves.length}
            </Text>
            {pendingLeaves.map((leave) => {
              console.log('Rendering leave card:', leave.leave_id, leave.employee_name);
              return (
                <Block key={leave.leave_id} card marginBottom={sizes.sm} padding={sizes.padding}>
                  <Block row justify="space-between" align="flex-start" marginBottom={sizes.xs}>
                    <Block flex={1}>
                      <Text h5 semibold size={14}>{leave.employee_name}</Text>
                    </Block>
                    <Pressable onPress={() => fetchLeaveDetails(leave.leave_id)} style={({pressed}) => [{opacity: pressed ? 0.6 : 1}]}>
                      <Text size={20} color={colors.primary}>👁</Text>
                    </Pressable>
                  </Block>
                  <Text p size={12} marginBottom={4}>
                    <Text semibold size={12}>Type: </Text>{leave.leave_type_name}
                  </Text>
                  <Text p size={12} marginBottom={4}>
                    <Text semibold size={12}>Mode: </Text>{leave.leave_mode_name}
                  </Text>
                  <Text p size={12} marginBottom={4}>
                    <Text semibold size={12}>Duration: </Text>{leave.start_date} to {leave.end_date}
                    {leave.no_of_days && ` (${leave.no_of_days} days)`}
                    {leave.no_of_hrs && ` (${leave.no_of_hrs} hrs)`}
                  </Text>
                  <Text p size={12} marginBottom={4}>
                    <Text semibold size={12}>Status: </Text>
                    <Text size={12} color={leave.leave_status === 'INITIATED' ? colors.warning : colors.gray}>
                      {leave.leave_status}
                    </Text>
                  </Text>
                  <Text p size={12} marginBottom={sizes.s}>
                    <Text semibold size={12}>Reason: </Text>{leave.leave_reason}
                  </Text>
              
                  <Block row justify="space-between">
                    <Button
                      flex={0}
                      gradient={gradients.success}
                      onPress={() => fetchLeaveDetails(leave.leave_id)}
                      style={{width: '48%', paddingVertical: sizes.s}}>
                      <Text white bold size={12}>Approve</Text>
                    </Button>
                    <Button
                      flex={0}
                      gradient={gradients.danger}
                      onPress={() => handleReject(leave.leave_id)}
                      style={{width: '48%', paddingVertical: sizes.s}}>
                      <Text white bold size={12}>Reject</Text>
                    </Button>
                  </Block>
                </Block>
              );
            })}
          </>
        )}
      </Block>

      {/* Detail Modal */}
      <Modal
        visible={showDetailModal}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowDetailModal(false)}>
        <Block
          style={{
            flex: 1,
            backgroundColor: 'rgba(0, 0, 0, 0.5)',
            justifyContent: 'center',
            alignItems: 'center',
          }}>
          <Block
            style={{
              backgroundColor: colors.card,
              borderRadius: sizes.cardRadius,
              width: '90%',
              maxHeight: '80%',
              padding: sizes.padding,
            }}>
            <ScrollView showsVerticalScrollIndicator={false}>
              <Block row justify="space-between" align="center" marginBottom={sizes.sm}>
                <Text h5 semibold>Leave Details</Text>
                <Block row align="center">
                  <Button
                    flex={0}
                    gradient={gradients.info}
                    onPress={() => {
                      console.log('============ HISTORY BUTTON CLICKED ============');
                      console.log('selectedLeave exists?', !!selectedLeave);
                      if (selectedLeave) {
                        console.log('selectedLeave full object:', JSON.stringify(selectedLeave, null, 2));
                        console.log('employee_id:', selectedLeave.employee_id);
                        console.log('employee_id type:', typeof selectedLeave.employee_id);
                        
                        if (selectedLeave.employee_id) {
                          console.log('Calling fetchLeaveHistory with ID:', selectedLeave.employee_id);
                          fetchLeaveHistory(selectedLeave.employee_id);
                        } else {
                          console.error('employee_id is missing or falsy');
                          Alert.alert('Error', 'Employee ID not found in leave data');
                        }
                      } else {
                        console.error('selectedLeave is null or undefined');
                        Alert.alert('Error', 'No leave selected');
                      }
                    }}
                    style={{ marginRight: sizes.xs, paddingHorizontal: sizes.s }}>
                    <Text white bold size={12}>📋 History</Text>
                  </Button>
                  <Pressable onPress={() => setShowDetailModal(false)} style={({pressed}) => [{opacity: pressed ? 0.6 : 1}]}>
                    <Text h4 color={colors.gray}>×</Text>
                  </Pressable>
                </Block>
              </Block>

              {selectedLeave && (
                <>
                  <Block marginBottom={sizes.sm}>
                    <Text p semibold marginBottom={sizes.xs}>Employee:</Text>
                    <Text p>{selectedLeave.employee_name}</Text>
                    {/* <Text size={10} color="#999">ID: {selectedLeave.employee_id || 'NOT FOUND'}</Text> */}
                  </Block>

                  <Block marginBottom={sizes.sm}>
                    <Text p semibold marginBottom={sizes.xs}>Leave Type:</Text>
                    <Text p>{selectedLeave.leave_type_name}</Text>
                  </Block>

                  <Block marginBottom={sizes.sm}>
                    <Text p semibold marginBottom={sizes.xs}>Leave Mode:</Text>
                    <Text p>{selectedLeave.leave_mode_name}</Text>
                  </Block>

                  <Block row justify="space-between" marginBottom={sizes.sm}>
                    <Block flex={0.48}>
                      <Text p semibold marginBottom={sizes.xs}>Start Date:</Text>
                      <Text p>{selectedLeave.start_date}</Text>
                    </Block>
                    <Block flex={0.48}>
                      <Text p semibold marginBottom={sizes.xs}>End Date:</Text>
                      <Text p>{selectedLeave.end_date}</Text>
                    </Block>
                  </Block>

                  {selectedLeave.session && (
                    <Block marginBottom={sizes.sm}>
                      <Text p semibold marginBottom={sizes.xs}>Session:</Text>
                      <Text p>{selectedLeave.session === '514' ? 'FORENOON' : 'AFTERNOON'}</Text>
                    </Block>
                  )}

                  <Block row justify="space-between" marginBottom={sizes.sm}>
                    <Block flex={0.48}>
                      <Text p semibold marginBottom={sizes.xs}>Requested Days:</Text>
                      <Text p>{selectedLeave.no_of_days || selectedLeave.no_of_hrs || 'N/A'}</Text>
                    </Block>
                    <Block flex={0.48}>
                      <Text p semibold marginBottom={sizes.xs}>Alloted Days:</Text>
                      <TextInput
                        value={allotedDays}
                        onChangeText={setAllotedDays}
                        keyboardType="decimal-pad"
                        placeholder="0.0"
                        style={{
                          borderWidth: 1,
                          borderColor: colors.gray,
                          borderRadius: sizes.inputRadius,
                          padding: sizes.s,
                          backgroundColor: '#fff',
                          color: '#000',
                        }}
                      />
                    </Block>
                  </Block>

                  <Block marginBottom={sizes.sm}>
                    <Text p semibold marginBottom={sizes.xs}>Leave Without Pay (LOP):</Text>
                    <Block
                      style={{
                        backgroundColor: lopDays > 0 ? '#fff3cd' : '#d1e7dd',
                        padding: sizes.s,
                        borderRadius: sizes.inputRadius,
                        borderWidth: 1,
                        borderColor: lopDays > 0 ? '#ffc107' : '#28a745',
                      }}>
                      <Text
                        p
                        semibold
                        color={lopDays > 0 ? '#856404' : '#155724'}>
                        {lopDays} {lopDays === 1 ? 'day' : 'days'}
                        {lopDays > 0 ? ' ⚠️' : ' ✓'}
                      </Text>
                      {lopDays > 0 && (
                        <Text size={11} color="#856404" marginTop={4}>
                          Warning: {lopDays} day(s) will be unpaid
                        </Text>
                      )}
                    </Block>
                  </Block>

                  <Block marginBottom={sizes.sm}>
                    <Text p semibold marginBottom={sizes.xs}>Comments (Optional):</Text>
                    <TextInput
                      value={approvalComments}
                      onChangeText={setApprovalComments}
                      placeholder="Enter approval comments..."
                      multiline
                      numberOfLines={3}
                      style={{
                        borderWidth: 1,
                        borderColor: colors.gray,
                        borderRadius: sizes.inputRadius,
                        padding: sizes.s,
                        backgroundColor: '#fff',
                        color: '#000',
                        minHeight: 60,
                        textAlignVertical: 'top',
                      }}
                    />
                  </Block>

                  <Block marginBottom={sizes.sm}>
                    <Text p semibold marginBottom={sizes.xs}>Reason:</Text>
                    <Text p>{selectedLeave.leave_reason}</Text>
                  </Block>

                  <Block row justify="space-between" marginTop={sizes.sm}>
                    <Button
                      flex={0}
                      gradient={gradients.secondary}
                      onPress={() => setShowDetailModal(false)}
                      style={{width: '48%'}}>
                      <Text white bold>Cancel</Text>
                    </Button>
                    <Button
                      flex={0}
                      gradient={gradients.primary}
                      onPress={saveAllotedDays}
                      disabled={savingAllotment}
                      style={{width: '48%'}}>
                      {savingAllotment ? (
                        <ActivityIndicator size="small" color="#fff" />
                      ) : (
                        <Text white bold>Approve</Text>
                      )}
                    </Button>
                  </Block>
                </>
              )}
            </ScrollView>
          </Block>
        </Block>
      </Modal>

      {/* Leave History Modal */}
      <Modal
        visible={showHistoryModal}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setShowHistoryModal(false)}>
        <Block
          style={{
            flex: 1,
            backgroundColor: 'rgba(0, 0, 0, 0.5)',
            justifyContent: 'center',
            alignItems: 'center',
          }}>
          <Block
            style={{
              backgroundColor: '#ffffff',
              borderRadius: sizes.cardRadius,
              width: '95%',
              maxHeight: '90%',
              padding: sizes.padding,
            }}>
            <Block row justify="space-between" align="center" marginBottom={sizes.md}>
              <Text h5 semibold color="#000">
                Leave History {leaveHistory?.years ? Object.keys(leaveHistory.years)[0] : '2025'}
              </Text>
              <Pressable 
                onPress={() => {
                  console.log('Closing history modal');
                  setShowHistoryModal(false);
                  setLeaveHistory(null);
                  setExpandedMonths([]);
                }}
                style={({pressed}) => [{
                  padding: sizes.s,
                  borderRadius: 8,
                  backgroundColor: '#f0f0f0',
                  marginLeft: sizes.sm,
                  opacity: pressed ? 0.6 : 1
                }]}>
                <Text h3 color="#333" style={{ fontWeight: 'bold', lineHeight: 20 }}>×</Text>
              </Pressable>
            </Block>

            {/* Debug Info */}
            {/* <Block marginBottom={sizes.sm} padding={sizes.s} style={{ backgroundColor: '#f0f0f0' }}>
              <Text size={10} color="#000">Loading: {loadingHistory ? 'true' : 'false'}</Text>
              <Text size={10} color="#000">Data exists: {leaveHistory ? 'yes' : 'no'}</Text>
              <Text size={10} color="#000">Approved: {leaveHistory?.approved_count || 0}</Text>
              <Text size={10} color="#000">Rejected: {leaveHistory?.rejected_count || 0}</Text>
              <Text size={10} color="#000">Months: {leaveHistory?.monthlyFlat?.length || 0}</Text>
            </Block> */}

            {loadingHistory ? (
              <Block center padding={sizes.padding}>
                <ActivityIndicator size="large" color={colors.primary} />
                <Text p marginTop={sizes.sm} color="#000">Loading history...</Text>
              </Block>
            ) : leaveHistory ? (
              <>
                {leaveHistory.approved_count !== undefined && (
                  <Block marginBottom={sizes.sm} padding={sizes.s} style={{ backgroundColor: '#e7f3ff' }}>
                    <Text p semibold color="#000">
                      {(() => {
                        // Calculate approved/rejected/initiated DAYS from filtered leaves only
                        const allowedLeaveTypes = ['Casual leave', 'Sick leave', 'Earn leave', 'Leave with no pay'];
                        let approvedDays = 0;
                        let rejectedDays = 0;
                        let initiatedDays = 0;

                        if (leaveHistory.years) {
                          Object.keys(leaveHistory.years).forEach(year => {
                            const yearData = leaveHistory.years[year];
                            if (yearData.months) {
                              Object.keys(yearData.months).forEach(month => {
                                const monthData = yearData.months[month];
                                if (monthData.rows) {
                                  monthData.rows.forEach((leave: any) => {
                                    // Check if this leave type is in allowed list
                                    const isAllowed = allowedLeaveTypes.some(type =>
                                      leave.leave_type_name?.toLowerCase().includes(type.toLowerCase())
                                    );
                                    
                                    const days = parseFloat(leave.no_of_days) || 0;
                                    
                                    if (isAllowed) {
                                      if (leave.leave_status === 'APPROVE' || leave.leave_status === 'APPROVED') {
                                        approvedDays += days;
                                      } else if (leave.leave_status === 'REJECTED') {
                                        rejectedDays += days;
                                      } else if (leave.leave_status === 'INITIATED') {
                                        initiatedDays += days;
                                      }
                                    }
                                  });
                                }
                              });
                            }
                          });
                        }

                        // Debug logging
                        console.log('=== TOTAL APPROVED DAYS (All Months) ===');
                        console.log('Approved days:', approvedDays);
                        console.log('Rejected days:', rejectedDays);
                        console.log('Initiated days:', initiatedDays);
                        console.log('Total all days:', approvedDays + rejectedDays + initiatedDays);

                        return `Total Approved: ${approvedDays} days`;
                      })()}
                    </Text>
                  </Block>
                )}

                <ScrollView showsVerticalScrollIndicator={true} style={{ maxHeight: '70%' }}>
                  {leaveHistory?.monthlyFlat && Array.isArray(leaveHistory.monthlyFlat) && leaveHistory.monthlyFlat.length > 0 ? (
                    leaveHistory.monthlyFlat
                      .filter((monthData: any) => {
                        // Filter out months with 0 approved days
                        const allowedLeaveTypes = ['Casual leave', 'Sick leave', 'Earn leave', 'Leave with no pay'];
                        const filteredLeaves = monthData.rows?.filter((leave: any) => 
                          allowedLeaveTypes.some(type => 
                            leave.leave_type_name?.toLowerCase().includes(type.toLowerCase())
                          )
                        ) || [];
                        const filteredTotal = filteredLeaves.reduce((sum: number, leave: any) => {
                          const days = parseFloat(leave.no_of_days) || 0;
                          return sum + days;
                        }, 0);
                        return filteredTotal > 0; // Only show months with > 0 days
                      })
                      .map((monthData: any, index: number) => {
                      const isExpanded = expandedMonths.includes(monthData.month_yr);
                      return (
                        <Block key={index} marginBottom={sizes.sm}>
                          <Pressable
                            onPress={() => {
                              console.log('Toggling month:', monthData.month_yr);
                              toggleMonth(monthData.month_yr);
                            }}
                            style={({pressed}) => [{
                              backgroundColor: '#ffffff',
                              borderWidth: 1,
                              borderColor: '#ddd',
                              borderRadius: 8,
                              padding: 12,
                              opacity: pressed ? 0.6 : 1
                            }]}>
                            <Block row justify="space-between" align="center">
                              <Block flex={1}>
                                <Text p semibold size={14} color="#000">
                                  {monthData.display_name || monthData.month_yr}
                                </Text>
                                <Text p size={12} color="#666" marginTop={2}>
                                  {(() => {
                                    const allowedLeaveTypes = ['Casual leave', 'Sick leave', 'Earn leave', 'Leave with no pay'];
                                    const filteredLeaves = monthData.rows?.filter((leave: any) => 
                                      allowedLeaveTypes.some(type => 
                                        leave.leave_type_name?.toLowerCase().includes(type.toLowerCase())
                                      )
                                    ) || [];
                                    const filteredTotal = filteredLeaves.reduce((sum: number, leave: any) => {
                                      const days = parseFloat(leave.no_of_days) || 0;
                                      return sum + days;
                                    }, 0);
                                    
                                    // Count by status - ONLY APPROVED
                                    const approvedCount = filteredLeaves.filter((l: any) => l.leave_status === 'APPROVE' || l.leave_status === 'APPROVED').length;
                                    const rejectedCount = filteredLeaves.filter((l: any) => l.leave_status === 'REJECTED').length;
                                    const initiatedCount = filteredLeaves.filter((l: any) => l.leave_status === 'INITIATED').length;
                                    
                                    // Calculate total ONLY for APPROVED leaves
                                    const approvedTotal = filteredLeaves
                                      .filter((l: any) => l.leave_status === 'APPROVE' || l.leave_status === 'APPROVED')
                                      .reduce((sum: number, leave: any) => {
                                        const days = parseFloat(leave.no_of_days) || 0;
                                        return sum + days;
                                      }, 0);
                                    
                                    return `Total: ${approvedTotal} days | ✅ ${approvedCount} | ❌ ${rejectedCount} | ⏳ ${initiatedCount}`;
                                  })()}
                                </Text>
                              </Block>
                              <Text p color="#999">{isExpanded ? '▼' : '▶'}</Text>
                            </Block>
                          </Pressable>
                          {isExpanded && (
                            <Block
                              marginTop={8}
                              padding={8}
                              style={{
                                backgroundColor: '#f8f9fa',
                                borderRadius: 8,
                              }}>
                              {monthData.rows && (() => {
                                // Define allowed leave types - only standard leaves (no Permission/On Duty)
                                const allowedLeaveTypes = ['Casual leave', 'Sick leave', 'Earn leave', 'Leave with no pay'];
                                
                                // Filter leaves by allowed types AND APPROVED status only
                                const filteredLeaves = monthData.rows.filter((leave: any) => 
                                  allowedLeaveTypes.some(type => 
                                    leave.leave_type_name?.toLowerCase().includes(type.toLowerCase())
                                  ) && (leave.leave_status === 'APPROVE' || leave.leave_status === 'APPROVED')
                                );
                                
                                // Calculate total for filtered leaves only
                                const filteredTotal = filteredLeaves.reduce((sum: number, leave: any) => {
                                  const days = parseFloat(leave.no_of_days) || 0;
                                  return sum + days;
                                }, 0);
                                
                                // Group leaves by type
                                const groupedLeaves = allowedLeaveTypes.reduce((acc: any, leaveType: string) => {
                                  acc[leaveType] = filteredLeaves.filter((leave: any) =>
                                    leave.leave_type_name?.toLowerCase().includes(leaveType.toLowerCase())
                                  );
                                  return acc;
                                }, {});
                                
                                return (
                                  <>
                                    {Object.entries(groupedLeaves).map(([leaveType, leaves]: [string, any]) => (
                                      leaves.length > 0 && (
                                        <Block key={leaveType} marginBottom={12}>
                                          <Text p semibold size={11} color="#1a1a1a" marginBottom={6}>
                                            {leaveType}
                                          </Text>
                                          {leaves.map((leave: any, leaveIndex: number) => (
                                            <Block
                                              key={`${index}-${leaveType}-${leaveIndex}`}
                                              marginBottom={8}
                                              padding={8}
                                              style={{
                                                backgroundColor: '#fff',
                                                borderRadius: 6,
                                                borderLeftWidth: 3,
                                                borderLeftColor:
                                                  leave.leave_status === 'APPROVE' || leave.leave_status === 'APPROVED'
                                                    ? '#28a745'
                                                    : leave.leave_status === 'REJECTED'
                                                    ? '#dc3545'
                                                    : '#ffc107',
                                                marginLeft: 8,
                                              }}>
                                              <Block row justify="space-between" marginBottom={4}>
                                                <Text p size={10} semibold color="#555">{leave.leave_type_name}</Text>
                                                <Text p size={10} semibold color={
                                                  leave.leave_status === 'APPROVE' || leave.leave_status === 'APPROVED'
                                                    ? '#28a745'
                                                    : leave.leave_status === 'REJECTED'
                                                    ? '#dc3545'
                                                    : '#ffc107'
                                                }>
                                                  {leave.leave_status}
                                                </Text>
                                              </Block>
                                              <Text p size={10} marginBottom={3} color="#333">
                                                📅 {leave.start_date} {leave.start_date !== leave.end_date && `to ${leave.end_date}`}
                                              </Text>
                                              <Text p size={10} marginBottom={3} color="#333">
                                                🕐 {leave.no_of_days} {leave.leave_mode_name}
                                              </Text>
                                              <Text p size={9} color="#666" numberOfLines={2}>
                                                💬 {leave.leave_reason}
                                              </Text>
                                            </Block>
                                          ))}
                                        </Block>
                                      )
                                    ))}
                                  </>
                                );
                              })()}
                            </Block>
                          )}
                        </Block>
                      );
                    })
                  ) : (
                    <Block center padding={sizes.padding}>
                      <Text p color="#666">No monthly leave data available</Text>
                    </Block>
                  )}
                </ScrollView>
              </>
            ) : (
              <Block center padding={sizes.padding}>
                <Text p color="#666">No history data loaded</Text>
                <Text p size={10} color="#999" marginTop={sizes.xs}>
                  leaveHistory is null or undefined
                </Text>
              </Block>
            )}
          </Block>
        </Block>
      </Modal>
    </Block>
  );
};

export default LeaveApprove;
