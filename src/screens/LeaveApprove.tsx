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
  start_date?: string;
  end_date?: string;
  start_date_time?: string; // For permission/OD - includes time
  end_date_time?: string; // For permission/OD - includes time
  od_start_date?: string; // For OD - includes time
  od_end_date?: string; // For OD - includes time
  od_no_of_days?: number | null; // For OD
  no_of_days: number | null;
  alloted_days: number | null;
  no_of_hrs: string | null;
  alloted_hrs: string | null;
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
  start_date?: string;
  end_date?: string;
  start_date_time?: string; // For permission/OD - includes time
  end_date_time?: string; // For permission/OD - includes time
  od_start_date?: string; // For OD - includes time
  od_end_date?: string; // For OD - includes time
  od_no_of_days?: number | null; // For OD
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
  const [allotedHrs, setAllotedHrs] = useState(''); // For Permission alloted hours (HH.MM format, e.g. "1.30" = 1h30m)
  const [savingAllotment, setSavingAllotment] = useState(false);
  const [lopDays, setLopDays] = useState(0);
  const [approvalComments, setApprovalComments] = useState('');
  const [showHistoryModal, setShowHistoryModal] = useState(false);
  const [leaveHistory, setLeaveHistory] = useState<any>(null);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [expandedMonths, setExpandedMonths] = useState<string[]>([]);
  
  // Employee leave balances and permission quota
  const [employeeBalances, setEmployeeBalances] = useState({
    cl_balance_count: 0,
    el_balance_count: 0,
    compoff_balance_count: 0,
  });
  const [employeePermissionQuota, setEmployeePermissionQuota] = useState({
    requestCount: 0,
    totalHours: 0,
    remainingHours: 0,
    remainingRequests: 0,
  });
  const [loadingBalances, setLoadingBalances] = useState(false);

  // Helper: Check if leave type requires alloted days input during approval
  // All leave types need alloted days EXCEPT Permission (265) which uses alloted hours
  const needsAllotedDays = (leaveTypeName: string, leaveTypeId?: number | string): boolean => {
    const typeId = Number(leaveTypeId);
    // Permission uses alloted hours (not days); all other leave types need alloted days
    return typeId !== 265;
  };

  // Helper: Parse and validate permission hours input in HH.MM format
  // "1" = 1hr, "1.30" = 1hr 30min, "0.30" = 30min
  // Minutes part must be 00-59
  const parsePermissionHrsInput = (input: string): { valid: boolean; minutes: number; display: string } => {
    if (!input || input.trim() === '') return { valid: false, minutes: 0, display: '' };
    const trimmed = input.trim();
    const parts = trimmed.split('.');
    const hours = parseInt(parts[0], 10);
    if (isNaN(hours) || hours < 0) return { valid: false, minutes: 0, display: 'Invalid' };
    if (parts.length === 1) {
      return { valid: true, minutes: hours * 60, display: hours === 0 ? '0m' : `${hours}h` };
    }
    const minuteStr = parts[1].padEnd(2, '0').substring(0, 2);
    const minutes = parseInt(minuteStr, 10);
    if (isNaN(minutes) || minutes > 59) return { valid: false, minutes: 0, display: 'Invalid (minutes must be 00–59)' };
    const totalMinutes = hours * 60 + minutes;
    if (hours === 0) return { valid: true, minutes: totalMinutes, display: `${minutes}m` };
    if (minutes === 0) return { valid: true, minutes: totalMinutes, display: `${hours}h` };
    return { valid: true, minutes: totalMinutes, display: `${hours}h ${minutes}m` };
  };

  // Helper function: Format time string for display
  // Input: "1.30" or "0.30" (HH.MM format where .30 = 30 minutes)
  // Output: "1h 30m" or "30m"
  const formatHours = (timeValue: string | number): string => {
    if (!timeValue) return '0m';
    
    const str = timeValue.toString();
    const parts = str.split('.');
    const hours = parseInt(parts[0], 10) || 0;
    // Properly parse minutes: "30" = 30, "3" should be treated as "30" (left-padded)
    const minuteStr = parts[1] || '0';
    const minutes = minuteStr.length === 1 ? parseInt(minuteStr, 10) * 10 : parseInt(minuteStr, 10);
    
    if (hours === 0) return `${minutes}m`;
    if (minutes === 0) return `${hours}h`;
    return `${hours}h ${minutes}m`;
  };

  // Helper: Normalize and format date/time strings returned from API
  const isInvalidDateString = (s?: string | null) => {
    if (!s) return true;
    const trimmed = s.trim();
    return (
      trimmed === '' ||
      trimmed === '0000-00-00' ||
      trimmed === '0000-00-00 00:00:00' ||
      trimmed.startsWith('0000-00-00')
    );
  };

  const formatDateTimeString = (s?: string | null): string | null => {
    if (!s || isInvalidDateString(s)) return null;

    // Try parsing as ISO/SQL datetime
    const parsed = new Date(s);
    if (!isNaN(parsed.getTime())) {
      const dd = String(parsed.getDate()).padStart(2, '0');
      const mm = String(parsed.getMonth() + 1).padStart(2, '0');
      const yyyy = parsed.getFullYear();
      const hh = String(parsed.getHours()).padStart(2, '0');
      const min = String(parsed.getMinutes()).padStart(2, '0');

      // If original contains time component, show date + time else just date
      if (s.includes(':')) {
        return `${dd}/${mm}/${yyyy} ${hh}:${min}`;
      }
      return `${dd}/${mm}/${yyyy}`;
    }

    // Fallback: return raw string if it's not one of the invalid markers
    return s;
  };

  // Helper: Format available duration fields from API into a readable suffix
  const formatDurationSuffix = (leave: any): string => {
    // Prefer explicit OD hours
    if (leave?.od_no_of_days && String(leave.od_no_of_days).trim() !== '') {
      return ` (${leave.od_no_of_days} hrs)`;
    }

    if (leave?.no_of_hrs && String(leave.no_of_hrs).trim() !== '') {
      // Use existing formatHours to show human readable hours if possible
      try {
        return ` (${formatHours(leave.no_of_hrs)})`;
      } catch (e) {
        return ` (${leave.no_of_hrs} hrs)`;
      }
    }

    if (typeof leave?.no_of_days === 'number' && !isNaN(leave.no_of_days)) {
      return ` (${leave.no_of_days} days)`;
    }

    // Some APIs may send strings for no_of_days
    if (leave?.no_of_days && String(leave.no_of_days).trim() !== '') {
      return ` (${String(leave.no_of_days)} days)`;
    }

    return '';
  };

  useEffect(() => {
    fetchPendingApprovals();
  }, []);

  // Calculate LOP (Leave Without Pay) in real-time (only for CL/EL, not Permission)
  useEffect(() => {
    if (selectedLeave && Number(selectedLeave.leave_type) !== 265) {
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
          // Pre-fill alloted_hrs for Permission type (265)
          const initialHrs = leaveData.alloted_hrs?.toString() || leaveData.no_of_hrs?.toString() || '';
          setAllotedHrs(initialHrs);
          
          // Fetch employee balances and permission quota
          await fetchEmployeeBalances(leaveData.employee_id);
          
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

  const fetchEmployeeBalances = async (employeeId: number) => {
    try {
      console.log('=== Fetching employee balances and permission quota for ID:', employeeId);
      setLoadingBalances(true);
      
      // Get current month for permission quota
      const now = new Date();
      const year = now.getFullYear();
      const month = String(now.getMonth() + 1).padStart(2, '0');
      const monthStr = `${year}-${month}`;
      
      // Fetch leave balances
      const balancesResponse = await ApiService.post('/leave-balances', {
        employee_id: employeeId,
      });
      
      console.log('[LeaveApprove] Leave balances response:', balancesResponse.data);
      
      if (balancesResponse.success && balancesResponse.data) {
        setEmployeeBalances({
          cl_balance_count: balancesResponse.data.cl_balance_count || 0,
          el_balance_count: balancesResponse.data.el_balance_count || 0,
          compoff_balance_count: balancesResponse.data.compoff_balance_count || 0,
        });
      }
      
      // Fetch permission quota
      const permissionResponse = await ApiService.get(
        `/employee/${employeeId}/permission-quota?month=${monthStr}`
      );
      
      console.log('[LeaveApprove] Permission quota full response:', JSON.stringify(permissionResponse, null, 2));
      
      if (permissionResponse && permissionResponse.success) {
        // Handle both nested (response.data.data) and flat (response.data) response structures
        const data = permissionResponse.data?.data || permissionResponse.data;
        
        console.log('[LeaveApprove] Extracted permission data:', data);
        console.log('[LeaveApprove] permission_hours:', data?.permission_hours);
        console.log('[LeaveApprove] permission_requests:', data?.permission_requests);
        
        // API now provides pre-calculated minutes and correct HH.MM format!
        // Use the values directly from API - no conversion needed
        const totalSubmittedHours = data?.permission_hours?.total_submitted || '0.00'; // String like "1.30"
        const remainingHours = data?.permission_hours?.remaining_hours || '3.00'; // String like "1.30"
        const remainingRequests = parseInt(data?.permission_requests?.remaining ?? '0', 10);
        const totalSubmittedRequests = parseInt(data?.permission_requests?.total_submitted ?? '0', 10);
        
        console.log('[LeaveApprove] Permission quota values:');
        console.log('  - totalSubmittedHours:', totalSubmittedHours, '(string format like "1.30")');
        console.log('  - remainingHours:', remainingHours, '(string format like "1.30")');
        console.log('  - remainingRequests:', remainingRequests);
        console.log('  - totalSubmittedRequests:', totalSubmittedRequests);
        
        setEmployeePermissionQuota({
          requestCount: totalSubmittedRequests,
          totalHours: parseFloat(totalSubmittedHours),
          remainingHours: parseFloat(remainingHours),
          remainingRequests: remainingRequests,
        });
        
        console.log('[LeaveApprove] Permission quota state updated');
      }
    } catch (error: any) {
      console.error('[LeaveApprove] Error fetching balances:', error?.message);
    } finally {
      setLoadingBalances(false);
    }
  };

  const fetchLeaveHistory = async (employeeId: number) => {
    try {
      console.log('=== Fetching leave history for employee:', employeeId);
      setLoadingHistory(true);
      setShowHistoryModal(true);
      
      // Get current year and previous year for flexible querying
      const currentYear = new Date().getFullYear();
      
      // ✅ Backend Filtering - No year parameter to get all years
      const response = await ApiService.get(
        `/employee/${employeeId}/leave-history?status=APPROVE,REJECT,INITIATE&year=2026`
      );
      
      console.log('=== FULL API RESPONSE ===');
      console.log(JSON.stringify(response, null, 2));
      console.log('=== API STRUCTURE ANALYSIS ===');
      console.log('response.success:', response.success);
      console.log('response.data type:', typeof response.data);
      console.log('response.data keys:', response.data ? Object.keys(response.data) : 'null');
      console.log('response.data.status_summary:', response.data?.status_summary);
      console.log('response.data.years:', response.data?.years);
      console.log('response.data.data:', response.data?.data);
      
      if (response.success && response.data) {
        // Handle both nested and flat response structures
        const responseData = response.data.data || response.data;
        console.log('✓ Leave history loaded');
        console.log('ResponseData keys:', Object.keys(responseData));
        console.log('Years in response:', responseData.years ? Object.keys(responseData.years) : 'No years key');
        
        // Transform the nested structure to flat monthly array for easier rendering
        const transformedData = {
          ...responseData,
          monthlyFlat: [] as any[]
        };
        
        // Convert nested years.2026.months.1 to flat array with month_yr
        if (responseData.years && typeof responseData.years === 'object' && Object.keys(responseData.years).length > 0) {
          Object.keys(responseData.years).forEach(year => {
            const yearData = responseData.years[year];
            console.log(`Processing year ${year}:`, yearData);
            
            if (yearData.months && typeof yearData.months === 'object') {
              Object.keys(yearData.months).forEach(month => {
                const monthData = yearData.months[month];
                console.log(`  Processing month ${month}:`, monthData);
                
                // Format month name (e.g., "January", "February")
                const monthNames = ['January', 'February', 'March', 'April', 'May', 'June', 
                                    'July', 'August', 'September', 'October', 'November', 'December'];
                const monthName = monthNames[parseInt(month) - 1] || month;
                const monthShort = monthName.substring(0, 3).toLowerCase(); // "jan", "feb", etc.
                
                transformedData.monthlyFlat.push({
                  month_yr: `${year}-${month.padStart(2, '0')}`,
                  display_name: `${monthName} ${year}`,
                  month_short: monthShort,
                  year: year,
                  month: month,
                  total_days: monthData.total_days || 0,
                  total_hours: monthData.total_hours || 0,
                  total_od_hours: monthData.total_od_hours || 0,
                  total_od_days: monthData.total_od_days || 0,
                  rows: monthData.rows || [],
                  leave_type_summary: monthData.leave_type_summary || {},
                  od_details: monthData.od_details || {},
                  permission_quota: monthData.permission_quota || null
                });
              });
            }
          });
        } else {
          console.warn('No years data found in response');
        }
        
        // Sort by year-month descending (newest first)
        transformedData.monthlyFlat.sort((a: any, b: any) => b.month_yr.localeCompare(a.month_yr));
        
        console.log('✓ Transformed monthly data:', transformedData.monthlyFlat.length, 'months');
        console.log('Months:', transformedData.monthlyFlat.map((m: any) => m.display_name).join(', '));
        
        if (transformedData.monthlyFlat.length === 0) {
          console.warn('⚠ No monthly data was transformed from the response');
          Alert.alert('No Data', 'No leave history records found for this employee');
          setShowHistoryModal(false);
        } else {
          setLeaveHistory(transformedData);
        }
      } else {
        console.log('Response not successful or missing data');
        console.log('response.success:', response.success);
        console.log('response.data:', response.data);
        Alert.alert('Error', 'Failed to load leave history');
        setShowHistoryModal(false);
      }
    } catch (error: any) {
      console.error('=== Error fetching leave history ===');
      console.error('Error message:', error?.message);
      console.error('Full error:', error);
      Alert.alert('Error', 'Failed to load leave history: ' + (error?.message || 'Unknown error'));
      setShowHistoryModal(false);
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
        leave_status: 'APPROVE', // Automatically approved (database uses 'APPROVE' not 'APPROVED')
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

    // === PERMISSION (265): Alloted hours approval ===
    // Use Number() because API may return leave_type as string from JSON
    if (Number(selectedLeave.leave_type) === 265) {
      if (!allotedHrs || allotedHrs.trim() === '') {
        Alert.alert('Required', 'Please enter the alloted hours for this permission request');
        return;
      }
      const parsedAlloted = parsePermissionHrsInput(allotedHrs);
      if (!parsedAlloted.valid || parsedAlloted.minutes <= 0) {
        Alert.alert(
          'Invalid Input',
          'Please enter valid hours (e.g., 1 = 1hr, 1.30 = 1hr 30min, 0.30 = 30min)\nMinutes must be between 00\u201359'
        );
        return;
      }
      const parsedRequested = parsePermissionHrsInput(selectedLeave.no_of_hrs || '0');
      if (parsedRequested.valid && parsedAlloted.minutes > parsedRequested.minutes) {
        Alert.alert(
          'Invalid Allotment',
          `Allotted hours (${parsedAlloted.display}) cannot exceed requested hours (${parsedRequested.display})`
        );
        return;
      }
      const allotedH = Math.floor(parsedAlloted.minutes / 60);
      const allotedM = parsedAlloted.minutes % 60;
      const allotedHrsFormatted = `${allotedH}.${allotedM.toString().padStart(2, '0')}`;
      const requestedDisplay = parsedRequested.valid ? parsedRequested.display : (selectedLeave.no_of_hrs || '?');
      Alert.alert(
        'Confirm Permission Approval',
        `Approve ${parsedAlloted.display} of ${requestedDisplay} for ${selectedLeave.employee_name}?`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Approve',
            onPress: async () => {
              try {
                setSavingAllotment(true);
                const response = await ApiService.post(
                  `/approvals/${selectedLeave.leave_id}/decision`,
                  {
                    decision: 'APPROVE',
                    alloted_hrs: allotedHrsFormatted,
                    comments: approvalComments || null,
                  }
                );
                if (response.success) {
                  Alert.alert('Success', `Permission approved for ${parsedAlloted.display}!`);
                  setShowDetailModal(false);
                  setApprovalComments('');
                  setAllotedHrs('');
                  fetchPendingApprovals();
                } else {
                  Alert.alert('Error', response.message || 'Failed to approve permission');
                }
              } catch (error: any) {
                Alert.alert('Error', 'Failed to approve: ' + (error?.message || 'Unknown error'));
              } finally {
                setSavingAllotment(false);
              }
            },
          },
        ]
      );
      return;
    }

    // === OD HALF-DAY (133 + mode 134): Alloted hours approval ===
    if (Number(selectedLeave.leave_type) === 133 && Number(selectedLeave.leave_mode) === 134) {
      if (!allotedHrs || allotedHrs.trim() === '') {
        Alert.alert('Required', 'Please enter the alloted hours for this OD request');
        return;
      }
      const parsedAlloted = parsePermissionHrsInput(allotedHrs);
      if (!parsedAlloted.valid || parsedAlloted.minutes <= 0) {
        Alert.alert(
          'Invalid Input',
          'Please enter valid hours (e.g., 1 = 1hr, 1.30 = 1hr 30min, 0.30 = 30min)\nMinutes must be between 00\u201359'
        );
        return;
      }
      // OD requested hours come from od_no_of_days field
      const requestedOdHrs = selectedLeave.od_no_of_days?.toString() || '0';
      const parsedRequested = parsePermissionHrsInput(requestedOdHrs);
      if (parsedRequested.valid && parsedAlloted.minutes > parsedRequested.minutes) {
        Alert.alert(
          'Invalid Allotment',
          `Allotted hours (${parsedAlloted.display}) cannot exceed requested OD hours (${parsedRequested.display})`
        );
        return;
      }
      const allotedH = Math.floor(parsedAlloted.minutes / 60);
      const allotedM = parsedAlloted.minutes % 60;
      const allotedHrsFormatted = `${allotedH}.${allotedM.toString().padStart(2, '0')}`;
      const requestedDisplay = parsedRequested.valid ? parsedRequested.display : (requestedOdHrs || '?');
      Alert.alert(
        'Confirm OD Approval',
        `Approve ${parsedAlloted.display} of ${requestedDisplay} OD for ${selectedLeave.employee_name}?`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Approve',
            onPress: async () => {
              try {
                setSavingAllotment(true);
                const response = await ApiService.post(
                  `/approvals/${selectedLeave.leave_id}/decision`,
                  {
                    decision: 'APPROVE',
                    alloted_hrs: allotedHrsFormatted,
                    comments: approvalComments || null,
                  }
                );
                if (response.success) {
                  Alert.alert('Success', `OD approved for ${parsedAlloted.display}!`);
                  setShowDetailModal(false);
                  setApprovalComments('');
                  setAllotedHrs('');
                  fetchPendingApprovals();
                } else {
                  Alert.alert('Error', response.message || 'Failed to approve OD');
                }
              } catch (error: any) {
                Alert.alert('Error', 'Failed to approve: ' + (error?.message || 'Unknown error'));
              } finally {
                setSavingAllotment(false);
              }
            },
          },
        ]
      );
      return;
    }

    // Check if this leave type needs alloted days logic
    const requiresAllotedDays = needsAllotedDays(selectedLeave.leave_type_name, selectedLeave.leave_type);
    
    // Should not reach here since needsAllotedDays returns true for all non-265 types
    if (!requiresAllotedDays) {
      Alert.alert(
        'Confirm Approval',
        `Approve this ${selectedLeave.leave_type_name} request?`,
        [
          { text: 'Cancel', style: 'cancel' },
          {
            text: 'Approve',
            onPress: async () => {
              try {
                console.log('=== Direct approval (no alloted days) ===');
                console.log('Leave ID:', selectedLeave.leave_id);
                console.log('Leave Type:', selectedLeave.leave_type_name);
                
                setSavingAllotment(true);
                
                // Direct approval without alloted_days field
                const response = await ApiService.post(
                  `/approvals/${selectedLeave.leave_id}/decision`,
                  {
                    decision: 'APPROVE',
                    comments: approvalComments || null,
                  }
                );
                
                console.log('Approval response:', JSON.stringify(response, null, 2));
                
                if (response.success) {
                  console.log('✓ Leave approved successfully');
                  Alert.alert(
                    'Success',
                    `${selectedLeave.leave_type_name} approved successfully!`
                  );
                  setShowDetailModal(false);
                  setApprovalComments('');
                  fetchPendingApprovals();
                } else {
                  console.log('Approval failed:', response);
                  Alert.alert('Error', response.message || 'Failed to approve leave');
                }
              } catch (error: any) {
                console.error('=== Error approving leave ===');
                console.error('Error:', error);
                Alert.alert('Error', 'Failed to approve leave: ' + (error?.message || 'Unknown error'));
              } finally {
                setSavingAllotment(false);
              }
            }
          }
        ]
      );
      return;
    }

    // For CL/EL: Use alloted days logic with LOP calculation
    const allottedValue = parseFloat(allotedDays);
    const requestedValue = parseFloat(selectedLeave.no_of_days?.toString() || '0');

    // Validation
    if (isNaN(allottedValue) || allottedValue < 0) {
      Alert.alert('Invalid Input', 'Please enter a valid number of days (0 or greater)');
      return;
    }

    // For Earn Leave (EL - 132): only whole days are allowed
    if (Number(selectedLeave.leave_type) === 132) {
      if (allottedValue !== Math.floor(allottedValue)) {
        Alert.alert(
          'Invalid Input',
          'Earned Leave must be approved in whole days only (e.g., 1, 2, 3)\nPlease enter a whole number.'
        );
        return;
      }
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
              
              // LOP only applies to CL (130) and EL (132)
              const isLOPEligible = Number(selectedLeave.leave_type) === 130 || Number(selectedLeave.leave_type) === 132;
              
              // Step 1: If LOP > 0 and leave type is CL/EL, create LOP leave FIRST
              if (lopValue > 0 && isLOPEligible) {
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
                
                // Step 3: Update main leave status to APPROVE and fill lop_days (only if LOP was created for CL/EL)
                if (lopValue > 0 && isLOPEligible) {
                  try {
                    console.log('=== Updating main leave with status APPROVE and lop_days ===');
                    const updatePayload = {
                      leave_status: 'APPROVE',
                      lop_days: lopValue,
                    };
                    console.log('Update Payload:', updatePayload);
                    
                    const updateResponse = await ApiService.put(
                      `/leave_request/${selectedLeave.leave_id}`,
                      updatePayload
                    );
                    
                    console.log('Update Response:', JSON.stringify(updateResponse, null, 2));
                    
                    if (updateResponse.success) {
                      console.log('✓ Main leave updated with status APPROVE and lop_days');
                    } else {
                      console.warn('⚠ Main leave status update had issues:', updateResponse.message);
                    }
                  } catch (updateError: any) {
                    console.warn('⚠ Could not update main leave status:', updateError?.message);
                  }
                }

                // Step 4: Show final success message
                if (lopValue > 0 && isLOPEligible) {
                  Alert.alert(
                    'Success',
                    `Leave partially approved!\n\n✓ Main Leave: ${allottedValue} days (${selectedLeave.leave_type_name}) - APPROVE\n✓ LOP Leave: ${lopValue} day(s) (Leave with No Pay - Auto-Approved)\n\nMain leave status updated to APPROVE with lop_days filled.\nHR will use LOP leave for payroll calculation.`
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
      <Block scroll padding={sizes.padding} paddingBottom={insets.bottom + sizes.padding} marginBottom={sizes.xl} showsVerticalScrollIndicator={false}>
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
                    <Text semibold size={12}>Duration: </Text>
                    {(() => {
                      // Check valid dates first (not placeholders), prioritize non-OD fields
                      const startStr = 
                        (leave.start_date_time && !isInvalidDateString(leave.start_date_time)) ? leave.start_date_time :
                        (leave.start_date && !isInvalidDateString(leave.start_date)) ? leave.start_date :
                        (leave.od_start_date && !isInvalidDateString(leave.od_start_date)) ? leave.od_start_date :
                        null;
                      const endStr = 
                        (leave.end_date_time && !isInvalidDateString(leave.end_date_time)) ? leave.end_date_time :
                        (leave.end_date && !isInvalidDateString(leave.end_date)) ? leave.end_date :
                        (leave.od_end_date && !isInvalidDateString(leave.od_end_date)) ? leave.od_end_date :
                        null;
                      const s = formatDateTimeString(startStr);
                      const e = formatDateTimeString(endStr);
                      const suffix = formatDurationSuffix(leave);

                      if (s && e) return `${s} to ${e}${suffix}`;
                      if (s) return `${s}${suffix}`;
                      if (e) return `${e}${suffix}`;
                      return `—${suffix}`;
                    })()}
                  </Text>
                  <Text p size={12} marginBottom={4}>
                    <Text semibold size={12}>Status: </Text>
                    <Text semibold size={12} color={leave.leave_status === 'INITIATED' ? colors.warning : colors.gray}>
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
              <Block row justify="flex-start" align="center" marginBottom={sizes.sm} style={{ position: 'relative' }}>
                <Text h5 semibold>Leave Details</Text>
                <Block row align="center" style={{ marginLeft: sizes.sm }}>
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
                </Block>

                <Pressable onPress={() => setShowDetailModal(false)} style={({pressed}) => [{
                  position: 'absolute',
                  right: sizes.s,
                  padding: sizes.s,
                  borderRadius: 10,
                  opacity: pressed ? 0.8 : 1,
                }]}>
                  <Text h2 color={colors.gray} style={{ fontWeight: 'bold', lineHeight: 1, fontSize: 24 }}>×</Text>
                </Pressable>
              </Block>

              {selectedLeave && (
                <>
                  <Block marginBottom={sizes.sm}>
                    <Text p semibold marginBottom={sizes.xs}>Employee:</Text>
                    <Text p>{selectedLeave.employee_name}</Text>
                  </Block>

                  {/* Leave Type & Leave Mode - Same Row */}
                  <Block row justify="space-between" marginBottom={sizes.sm}>
                    <Block flex={0.48}>
                      <Text p semibold marginBottom={sizes.xs}>Leave Type:</Text>
                      <Text p>{selectedLeave.leave_type_name}</Text>
                    </Block>
                    <Block flex={0.48}>
                      <Text p semibold marginBottom={sizes.xs}>Leave Mode:</Text>
                      <Text p>{selectedLeave.leave_mode_name}</Text>
                    </Block>
                  </Block>

                  {/* Remaining Balances Row */}
                  {loadingBalances ? (
                    <Block marginBottom={sizes.sm} align="center">
                      <ActivityIndicator size="small" color={colors.primary} />
                    </Block>
                  ) : (
                    <Block
                      marginBottom={sizes.sm}
                      padding={sizes.s}
                      style={{
                        backgroundColor: '#f5f5f5',
                        borderRadius: sizes.inputRadius,
                      }}>
                      <Text p semibold marginBottom={sizes.xs} color={colors.primary}>
                        Remaining Balances
                      </Text>
                      <Block row justify="space-around">
                        <Block flex={0.3} align="center">
                          <Text h5 bold color="#4CAF50">
                            {employeeBalances.cl_balance_count}
                          </Text>
                          <Text size={10} color="#555">CL Days</Text>
                        </Block>
                        <Block flex={0.3} align="center">
                          <Text h5 bold color="#2196F3">
                            {employeeBalances.el_balance_count}
                          </Text>
                          <Text size={10} color="#555">EL Days</Text>
                        </Block>
                        <Block flex={0.3} align="center">
                          <Text h5 bold color="#9C27B0">
                            {employeeBalances.compoff_balance_count}
                          </Text>
                          <Text size={10} color="#555">CO Days</Text>
                        </Block>
                      </Block>
                      
                      {/* Permission Quota Row */}
                      <Block
                        row
                        justify="space-around"
                        marginTop={sizes.s}
                        style={{
                          borderTopWidth: 1,
                          borderTopColor: '#ddd',
                          paddingTop: sizes.s,
                        }}>
                        <Block flex={0.48} align="center">
                          <Text h5 bold color="#FF9800">
                            {formatHours(employeePermissionQuota.remainingHours)}
                          </Text>
                          <Text size={9} color="#555">Remaining</Text>
                          <Text size={8} color="#666" marginTop={2}>
                            (Used: {formatHours(employeePermissionQuota.totalHours)} / 3h)
                          </Text>
                        </Block>
                        <Block flex={0.48} align="center">
                          <Text h5 bold color="#FF9800">
                            {employeePermissionQuota.remainingRequests}
                          </Text>
                          <Text size={9} color="#555">Remaining Req</Text>
                          <Text size={8} color="#666" marginTop={2}>
                            (Used: {employeePermissionQuota.requestCount} / 2)
                          </Text>
                        </Block>
                      </Block>
                    </Block>
                  )}

                  {/* Date/Time Fields - Always try to display start_date and end_date for all leave types */}
                  {(() => {
                    // Get valid dates - check which fields have valid non-placeholder values
                    // Priority: use fields that are NOT placeholder values ("0000-00-00...")
                    const startStr = 
                      (selectedLeave.start_date_time && !isInvalidDateString(selectedLeave.start_date_time)) ? selectedLeave.start_date_time :
                      (selectedLeave.start_date && !isInvalidDateString(selectedLeave.start_date)) ? selectedLeave.start_date :
                      (selectedLeave.od_start_date && !isInvalidDateString(selectedLeave.od_start_date)) ? selectedLeave.od_start_date :
                      null;
                    
                    const endStr = 
                      (selectedLeave.end_date_time && !isInvalidDateString(selectedLeave.end_date_time)) ? selectedLeave.end_date_time :
                      (selectedLeave.end_date && !isInvalidDateString(selectedLeave.end_date)) ? selectedLeave.end_date :
                      (selectedLeave.od_end_date && !isInvalidDateString(selectedLeave.od_end_date)) ? selectedLeave.od_end_date :
                      null;
                    
                    const s = formatDateTimeString(startStr);
                    const e = formatDateTimeString(endStr);
                    
                    // Check if this is a time-based leave (Permission, OD with hours)
                    const hasDateTime =
                      (selectedLeave.leave_type_name === 'PERMISSION') ||
                      (selectedLeave.no_of_hrs && String(selectedLeave.no_of_hrs).trim() !== '') ||
                      (!isInvalidDateString(startStr) && startStr && startStr.includes(':')) ||
                      (!isInvalidDateString(endStr) && endStr && endStr.includes(':'));

                    // For time-based leaves, show Start/End (with times)
                    if (hasDateTime) {
                      return (
                        <Block row justify="space-between" marginBottom={sizes.sm}>
                          <Block flex={0.48}>
                            <Text p semibold marginBottom={sizes.xs}>Start:</Text>
                            <Text p size={12}>{s || '—'}</Text>
                          </Block>
                          <Block flex={0.48}>
                            <Text p semibold marginBottom={sizes.xs}>End:</Text>
                            <Text p size={12}>{e || '—'}</Text>
                          </Block>
                        </Block>
                      );
                    }

                    // For regular leaves (CL/EL/Comp-off), show Start Date/End Date with duration suffix (only on End Date)
                    const suffix = formatDurationSuffix(selectedLeave);
                    return (
                      <Block row justify="space-between" marginBottom={sizes.sm}>
                        <Block flex={0.48}>
                          <Text p semibold marginBottom={sizes.xs}>Start Date:</Text>
                          <Text p>{s || '—'}</Text>
                        </Block>
                        <Block flex={0.48}>
                          <Text p semibold marginBottom={sizes.xs}>End Date:</Text>
                          <Text p>{e || '—'}{suffix}</Text>
                        </Block>
                      </Block>
                    );
                  })()}

                  {selectedLeave.session && (
                    <Block marginBottom={sizes.sm}>
                      <Text p semibold marginBottom={sizes.xs}>Session:</Text>
                      <Text p>{selectedLeave.session === '514' ? 'FORENOON' : 'AFTERNOON'}</Text>
                    </Block>
                  )}

                  {/* Show requested days/hours (prefer OD fields) */}
                  <Block marginBottom={sizes.sm}>
                    {(() => {
                      const requested = selectedLeave.od_no_of_days ? `${selectedLeave.od_no_of_days} hrs` : (selectedLeave.no_of_hrs ? formatHours(selectedLeave.no_of_hrs) : (selectedLeave.no_of_days ? `${selectedLeave.no_of_days} days` : 'N/A'));
                      const label = (selectedLeave.od_no_of_days || selectedLeave.no_of_hrs) ? 'Requested Hours:' : 'Requested Days:';
                      return (
                        <>
                          <Text p semibold marginBottom={sizes.xs}>{label}</Text>
                          <Text p>{requested}</Text>
                        </>
                      );
                    })()}
                  </Block>

                  {/* Alloted Hours - For Permission (265) and OD half-day (133 + mode 134) */}
                  {(Number(selectedLeave.leave_type) === 265 ||
                    (Number(selectedLeave.leave_type) === 133 && Number(selectedLeave.leave_mode) === 134)) && (
                    <Block marginBottom={sizes.sm}>
                      <Text p semibold marginBottom={sizes.xs}>Alloted Hours:</Text>
                      <Text size={11} color="#888" marginBottom={4}>
                        Format: HH.MM (e.g., 1 = 1hr, 1.30 = 1hr 30min, 0.30 = 30min)
                      </Text>
                      <TextInput
                        value={allotedHrs}
                        onChangeText={setAllotedHrs}
                        keyboardType="decimal-pad"
                        placeholder="e.g., 1.30"
                        style={{
                          borderWidth: 1,
                          borderColor: colors.gray,
                          borderRadius: sizes.inputRadius,
                          padding: sizes.s,
                          backgroundColor: '#fff',
                          color: '#000',
                        }}
                      />
                      {allotedHrs ? (
                        <Text
                          size={11}
                          color={parsePermissionHrsInput(allotedHrs).valid ? '#4CAF50' : '#f44336'}
                          marginTop={4}>
                          = {parsePermissionHrsInput(allotedHrs).valid
                            ? parsePermissionHrsInput(allotedHrs).display
                            : 'Invalid format (minutes must be 00–59)'}
                        </Text>
                      ) : null}
                    </Block>
                  )}

                  {/* Alloted Days - For all leave types except Permission (265) and OD half-day (133+134) */}
                  {needsAllotedDays(selectedLeave.leave_type_name, selectedLeave.leave_type) &&
                    !(Number(selectedLeave.leave_type) === 133 && Number(selectedLeave.leave_mode) === 134) && (
                    <>
                      <Block marginBottom={sizes.sm}>
                        <Text p semibold marginBottom={sizes.xs}>Alloted Days:</Text>
                        {Number(selectedLeave.leave_type) === 132 && (
                          <Text size={11} color="#888" marginBottom={4}>
                            Earn Leave: whole days only (e.g., 1, 2, 3)
                          </Text>
                        )}
                        <TextInput
                          value={allotedDays}
                          onChangeText={setAllotedDays}
                          keyboardType="decimal-pad"
                          placeholder={Number(selectedLeave.leave_type) === 132 ? 'Enter whole days (1, 2, 3...)' : 'Enter alloted days'}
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

                      {/* LOP display - Only for CL (130) and EL (132) */}
                      {(Number(selectedLeave.leave_type) === 130 || Number(selectedLeave.leave_type) === 132) && (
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
                      )}
                    </>
                  )}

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
        <Block style={{
                        flex: 1,
                        backgroundColor: 'rgba(0, 0, 0, 0.5)',
                        justifyContent: 'center',
                        alignItems: 'center',
                      }}>
          <Block style={{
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
            ) : leaveHistory && leaveHistory.monthlyFlat && leaveHistory.monthlyFlat.length > 0 ? (
              <ScrollView showsVerticalScrollIndicator={true} style={{ maxHeight: '80%' }}>
                {leaveHistory.monthlyFlat.map((monthData: any, index: number) => {
                  const isExpanded = expandedMonths.includes(monthData.month_yr);
                  
                  // Calculate summary from APPROVED leaves only
                  // Note: API returns 'APPROVE' (not 'APPROVED') for approved status
                  const approvedRows = (monthData.rows || []).filter((leave: any) => 
                    leave.leave_status === 'APPROVE' || leave.leave_status === 'APPROVED'
                  );
                  
                  // Count APPROVED leaves by type (support both type ID and type name matching as fallback)
                  const cl = approvedRows.filter((leave: any) => 
                    leave.leave_type === 130 || (leave.leave_type_name || '').toUpperCase().includes('CASUAL')
                  ).length; // CASUAL LEAVE
                  const el = approvedRows.filter((leave: any) => 
                    leave.leave_type === 132 || (leave.leave_type_name || '').toUpperCase().includes('EARN')
                  ).length; // EARNED LEAVE
                  const compoff = approvedRows.filter((leave: any) => 
                    leave.leave_type === 277 || (leave.leave_type_name || '').toUpperCase().includes('COMP')
                  ).length; // COMP-OFF
                  const lop = approvedRows.filter((leave: any) => 
                    leave.leave_type === 276 || (leave.leave_type_name || '').toUpperCase().includes('LOP')
                  ).length; // LOP
                  
                  // Count APPROVED permissions and OD
                  // Permission: Show total hours (not count), prefer month-level permission_quota if available
                  const permissionRequests = (monthData.rows || []).filter((leave: any) => 
                    (leave.leave_type === 265 || (leave.leave_type_name || '').toUpperCase().includes('PERMISSION')) 
                    && (leave.leave_status === 'APPROVE' || leave.leave_status === 'APPROVED')
                  );

                  // Sum various possible fields that might represent hours (no_of_hrs, od_no_of_days for some systems)
                  const permissionTotalHours = permissionRequests.reduce((sum: number, leave: any) => {
                    const v = parseFloat(leave.no_of_hrs) || parseFloat(leave.od_no_of_days) || 0;
                    return sum + v;
                  }, 0);

                  // OD: monthData provides aggregated totals (total_od_days, total_od_hours)
                  // Accept multiple representations: type id 133 or 281 or name contains 'OD'
                  const odRows = (monthData.rows || []).filter((leave: any) => 
                    (leave.leave_type === 281 || leave.leave_type === 133 || (leave.leave_type_name || '').toUpperCase().includes('OD'))
                    && (leave.leave_status === 'APPROVE' || leave.leave_status === 'APPROVED')
                  );

                  // Prefer server-provided aggregates when available (handles full-day OD correctly)
                  const odDays = monthData.total_od_days || odRows.reduce((sum: number, leave: any) => {
                    return sum + (parseFloat(leave.no_of_days) || 0);
                  }, 0);

                  const odHoursFromRows = odRows.reduce((sum: number, leave: any) => {
                    const h1 = parseFloat(leave.od_no_of_days) || 0; // half-day decimal hours
                    const h2 = parseFloat(leave.no_of_hrs) || 0; // some entries may store hours here
                    return sum + h1 + h2;
                  }, 0);

                  const odHoursAggregate = monthData.total_od_hours || odHoursFromRows;

                  // Display logic: prefer days, then hours; if neither but there are rows show count
                  let odDisplay = '0';
                  if (odDays > 0) {
                    odDisplay = `${odDays}d`;
                  } else if (odHoursAggregate > 0) {
                    odDisplay = formatHours(odHoursAggregate);
                  } else if (odRows.length > 0) {
                    odDisplay = `${odRows.length}`;
                  }

                  // Permission display: Use hours_used from month-level permission_quota
                  // This aggregates all APPROVED permission hours for the month
                  const permissionQuotaData = monthData.permission_quota;
                  
                  let permissionDisplay = '0';
                  if (permissionQuotaData && permissionQuotaData.hours_used) {
                    // Use the month-level aggregated data (in HH.MM format like "2.30")
                    permissionDisplay = formatHours(permissionQuotaData.hours_used);
                  } else if (permissionTotalHours > 0) {
                    // Fallback: sum from individual APPROVED permission records
                    permissionDisplay = formatHours(permissionTotalHours);
                  } else if (permissionRequests.length > 0) {
                    // Last resort: show count of requests if we have data but no hours
                    permissionDisplay = `${permissionRequests.length}`;
                  }

                  // Define leave type cards data (OD/Permission show compact displays)
                  const leaveCards = [
                    { label: 'CL', value: cl, color: '#4CAF50', icon: '📋' },
                    { label: 'EL', value: el, color: '#2196F3', icon: '✈️' },
                    { label: 'comp-off', value: compoff, color: '#9C27B0', icon: '🔄' },
                    { label: 'LOP', value: lop, color: '#F44336', icon: '⚠️' },
                    { label: 'OD', value: odDisplay, color: '#FF9800', icon: '🕐' },
                    { label: 'Permission', value: permissionDisplay, color: '#607D8B', icon: '⏰' },
                  ];
                  
                  return (
                    <Block key={index} marginBottom={sizes.md}>
                      {/* Month Header */}
                      <Pressable
                        onPress={() => toggleMonth(monthData.month_yr)}
                        style={({pressed}) => [{
                          backgroundColor: '#f5f5f5',
                          borderRadius: 8,
                          padding: 8,
                          marginBottom: 6,
                          opacity: pressed ? 0.85 : 1,
                          borderLeftWidth: 4,
                          borderLeftColor: '#1a73e8',
                        }]}>
                        <Block row justify="space-between" align="center">
                          <Text size={14} semibold color="#1a73e8" style={{ textTransform: 'capitalize' }}>
                            {monthData.display_name}
                          </Text>
                          <Text p color="#666" size={16}>{isExpanded ? '▼' : '▶'}</Text>
                        </Block>
                      </Pressable>

{/* Leave Type Summary - 3x2 Grid (compact) */}
                  <Block>
                    <Block
                      style={{
                        borderWidth: 1,
                        borderColor: '#e0e0e0',
                        borderRadius: 10,
                        overflow: 'hidden',
                        backgroundColor: '#ffffff',
                      }}>
                      {[0, 1].map((rowIdx) => (
                        <Block
                          key={rowIdx}
                          row
                          style={{
                            borderBottomWidth: rowIdx === 0 ? 1 : 0,
                            borderBottomColor: '#e0e0e0',
                          }}>
                          {leaveCards.slice(rowIdx * 3, rowIdx * 3 + 3).map((card, colIdx) => (
                            <Block
                              key={colIdx}
                              style={{
                                flex: 1,
                                paddingVertical: 8,
                                paddingHorizontal: 10,
                                borderRightWidth: colIdx < 2 ? 1 : 0,
                                borderRightColor: '#e0e0e0',
                                justifyContent: 'center',
                                alignItems: 'center',
                              }}>
                              <Text size={11} color="#666" semibold style={{ marginBottom: 2 }}>{card.label}</Text>
                              <Text h5 bold color={card.color}>{card.value}</Text>
                            </Block>
                          ))}
                            </Block>
                          ))}
                        </Block>
                      </Block>

                      {/* Removed separate OD Hours Card as OD is now in the grid */}
                      
                      {/* Expanded Detail View */}
                      {isExpanded && monthData.rows && monthData.rows.length > 0 && (
                        <Block
                          marginTop={12}
                          padding={12}
                          style={{
                            backgroundColor: '#f8f9fa',
                            borderRadius: 10,
                          }}>
                          <Text p semibold size={12} color="#333" marginBottom={8}>
                            📝 Detailed Records
                          </Text>
                          
                          {monthData.rows.map((leave: any, leaveIdx: number) => {
                            const statusColor = 
                              leave.leave_status === 'APPROVE' ? '#28a745' :
                              leave.leave_status === 'REJECTED' ? '#dc3545' : '#e26f03';
                            
                            return (
                              <Block
                                key={`${index}-${leaveIdx}`}
                                marginBottom={8}
                                padding={10}
                                style={{
                                  backgroundColor: '#fff',
                                  borderRadius: 8,
                                  borderLeftWidth: 4,
                                  borderLeftColor: statusColor,
                                  shadowColor: '#000',
                                  shadowOffset: { width: 0, height: 1 },
                                  shadowOpacity: 0.05,
                                  shadowRadius: 2,
                                  elevation: 1,
                                }}>
                                {/* Header */}
                                <Block row justify="space-between" marginBottom={6}>
                                  <Text p size={11} semibold color="#1a1a1a">
                                    {leave.leave_type_name}
                                  </Text>
                                  <Text size={10} bold color={statusColor}>
                                    {leave.leave_status}
                                  </Text>
                                </Block>
                                
                                {/* Date */}
                                <Block row align="center" marginBottom={4}>
                                  <Text size={9} color="#666">📅 </Text>
                                  <Text size={9} color="#666">
                                    {(() => {
                                      const s = formatDateTimeString(leave.start_date_time || leave.od_start_date || leave.start_date);
                                      const e = formatDateTimeString(leave.end_date_time || leave.od_end_date || leave.end_date);
                                      const suffix = formatDurationSuffix(leave);
                                      if (s && e && s !== e) return `${s} → ${e}${suffix}`;
                                      if (s) return `${s}${suffix}`;
                                      if (e) return `${e}${suffix}`;
                                      return `—${suffix}`;
                                    })()}
                                  </Text>
                                </Block>
                                
                                {/* Duration */}
                                <Block row align="center" marginBottom={4}>
                                  <Text size={9} color="#666">⏱ </Text>
                                  <Text size={9} color="#666">
                                    {leave.duration} {leave.unit} • {leave.leave_mode_name}
                                  </Text>
                                </Block>
                                
                                {/* Reason */}
                                {leave.leave_reason && (
                                  <Block row marginTop={2}>
                                    <Text size={8} color="#999" numberOfLines={2} style={{ flex: 1 }}>
                                      💬 {leave.leave_reason}
                                    </Text>
                                  </Block>
                                )}
                              </Block>
                            );
                          })}
                        </Block>
                      )}
                    </Block>
                  );
                })}
              </ScrollView>
            ) : (
              <Block center padding={sizes.padding}>
                <Text style={{ fontSize: 48, marginBottom: 12 }}>📋</Text>
                <Text h5 color="#666" marginBottom={4}>No Leave History</Text>
                <Text p size={12} color="#999" style={{ textAlign: 'center' }}>
                  No leave records found for this employee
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
