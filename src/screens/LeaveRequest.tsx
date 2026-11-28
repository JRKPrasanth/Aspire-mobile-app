import React, {useState, useEffect} from 'react';
import {Pressable, ActivityIndicator, Modal, ScrollView, Alert, View, KeyboardAvoidingView, Platform, Animated} from 'react-native';
import {useNavigation} from '@react-navigation/core';
import {Ionicons} from '@expo/vector-icons';
import DateTimePicker from '@react-native-community/datetimepicker';
import {useTheme, useTranslation} from '../hooks';
import {Block, Button, Input, Text} from '../components';
import ApiService from '../services/api';
import TokenService from '../services/tokenService';

interface LeaveType {
  id: number;
  name: string;
  balance: number | null;
}

interface LeaveMode {
  id: number;
  name: string;
}

interface EmployeeData {
  id: number;
  employee_number: string;
  first_name: string;
  company_id: number;
  group_id?: number;
  reporting_manager?: number | string;
}

const LeaveRequest = () => {
  const {t} = useTranslation();
  const {colors, sizes, gradients} = useTheme();
  const navigation = useNavigation();
  
  // Employee Data
  const [employeeData, setEmployeeData] = useState<EmployeeData | null>(null);
  const [employeeDisplay, setEmployeeDisplay] = useState('');
  
  // Form States
  const [leaveType, setLeaveType] = useState<number | null>(null);
  const [leaveTypes, setLeaveTypes] = useState<LeaveType[]>([]);
  const [leaveMode, setLeaveMode] = useState<number | null>(null);
  const [leaveModes, setLeaveModes] = useState<LeaveMode[]>([]);
  
  // UI States
  const [loading, setLoading] = useState(false);
  const [loadingLeaveTypes, setLoadingLeaveTypes] = useState(false);
  const [showLeaveTypePicker, setShowLeaveTypePicker] = useState(false);
  const [showLeaveModePicker, setShowLeaveModePicker] = useState(false);

  // Date/Time States
  const [startDate, setStartDate] = useState<Date | null>(null);
  const [endDate, setEndDate] = useState<Date | null>(null);
  const [showStartDatePicker, setShowStartDatePicker] = useState(false);
  const [showEndDatePicker, setShowEndDatePicker] = useState(false);
  const [startDatePickerMode, setStartDatePickerMode] = useState<'date' | 'time'>('date');
  const [endDatePickerMode, setEndDatePickerMode] = useState<'date' | 'time'>('date');


  // Approver state
  const [approverDisplay, setApproverDisplay] = useState('');
  const [approverId, setApproverId] = useState<number | null>(null);

  // Form fields
  const [noOfDays, setNoOfDays] = useState('');
  const [reason, setReason] = useState('');

  // Request Type (Leave/Permission/OD)
  const [requestType, setRequestType] = useState<'leave' | 'permission' | 'od'>('leave');

  // Permission fields
  const [startDateTime, setStartDateTime] = useState<Date | null>(null);
  const [endDateTime, setEndDateTime] = useState<Date | null>(null);
  const [noOfHrs, setNoOfHrs] = useState('');
  const [showStartDateTimePicker, setShowStartDateTimePicker] = useState(false);
  const [showEndDateTimePicker, setShowEndDateTimePicker] = useState(false);
  const [startDateTimeMode, setStartDateTimeMode] = useState<'date' | 'time'>('date');
  const [endDateTimeMode, setEndDateTimeMode] = useState<'date' | 'time'>('date');

  // OD fields
  const [odStartDate, setOdStartDate] = useState<Date | null>(null);
  const [odEndDate, setOdEndDate] = useState<Date | null>(null);
  const [odNoOfDays, setOdNoOfDays] = useState('');
  const [showOdStartPicker, setShowOdStartPicker] = useState(false);
  const [showOdEndPicker, setShowOdEndPicker] = useState(false);
  const [odStartDateMode, setOdStartDateMode] = useState<'date' | 'time'>('date');
  const [odEndDateMode, setOdEndDateMode] = useState<'date' | 'time'>('date');

  // Half day session
  const [session, setSession] = useState<string>('');
  const [showSessionPicker, setShowSessionPicker] = useState(false);

  // Monthly initiated leaves blocking
  const [pendingLeavesInMonth, setPendingLeavesInMonth] = useState<number>(0);
  const [monthlyLimitError, setMonthlyLimitError] = useState<string | null>(null);

  // Permission monthly usage tracking (3 hours + 2 requests per month)
  const [permissionMonthlyUsage, setPermissionMonthlyUsage] = useState({
    requestCount: 0,
    totalHours: 0,
    remainingHours: 3.0,
    remainingRequests: 2,
  });

  // Casual Leave (CL - id 130) accrual tracking
  const [casualYtdUsed, setCasualYtdUsed] = useState<number>(0); // total CL used in current year (approved + initiated)
  const [casualVestedAvailable, setCasualVestedAvailable] = useState<number | null>(null); // accrual available upto selected month
  const [casualBalance, setCasualBalance] = useState<number | null>(null); // current CL balance from leave types

  // Ineligible dates (holidays/weekends/2nd Saturday etc.) - fetched per year
  const [ineligibleDatesSet, setIneligibleDatesSet] = useState<Set<string>>(new Set());
  const [ineligibleDetails, setIneligibleDetails] = useState<Record<string, any>>({});
  const fetchedIneligibleYears = React.useRef<Set<number>>(new Set());
  // Tracks years currently being fetched to prevent concurrent duplicate requests
  const fetchingIneligibleYears = React.useRef<Set<number>>(new Set());

  // Custom error display banner
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [showError, setShowError] = useState(false);
  const [errorAnimValue] = useState(new Animated.Value(0));

  // Helper: Format date to YYYY-MM-DD
  const formatDateYMD = (d: Date) => {
    const yyyy = d.getFullYear();
    const mm = String(d.getMonth() + 1).padStart(2, '0');
    const dd = String(d.getDate()).padStart(2, '0');
    return `${yyyy}-${mm}-${dd}`;
  };

  const isDateIneligible = (d: Date) => {
    if (!d) return false;
    return ineligibleDatesSet.has(formatDateYMD(d));
  };

  const isRangeContainsIneligible = (start: Date, end: Date) => {
    if (!start || !end) return null;
    const s = new Date(start);
    s.setHours(0,0,0,0);
    const e = new Date(end);
    e.setHours(0,0,0,0);
    for (let d = new Date(s); d <= e; d.setDate(d.getDate() + 1)) {
      const key = formatDateYMD(d);
      if (ineligibleDatesSet.has(key)) return key;
    }
    return null;
  };

  // Helper: Convert time to minutes for Permission calculations
  const convertToMinutes = (hours: number, minutes: number): number => {
    return hours * 60 + minutes;
  };

  // Helper: Convert minutes to hours.minutes format (e.g., 90 -> "1.30")
  const formatMinutesToHoursString = (totalMinutes: number): string => {
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    return `${hours}.${minutes.toString().padStart(2, '0')}`;
  };

  // Helper: Parse hours string to minutes (e.g., "1.30" -> 90)
  const parseHoursStringToMinutes = (hoursStr: string): number => {
    if (!hoursStr) return 0;
    const parts = hoursStr.split('.');
    const hours = parseInt(parts[0]) || 0;
    const minutes = parseInt(parts[1]) || 0;
    return convertToMinutes(hours, minutes);
  };

  // Helper: Check if permission type (leave_type = 265)
  const isPermissionType = leaveType === 265;

  // Helper: Check if OD type (leave_type = 133) with half day mode (leave_mode = 134)
  const isOdType = leaveType === 133 && leaveMode === 134;

  // Helper: Check if OD full day (leave_type = 133) with full day mode (leave_mode = 135)
  const isOdFullDay = leaveType === 133 && leaveMode === 135;

  // Helper: Check if half day mode (leave_mode = 134) and not OD
  const isHalfDayMode = leaveMode === 134 && leaveType !== 133;

  // Helper: Check if full day mode (leave_mode = 135)
  const isFullDayMode = leaveMode === 135;

  // Helper: Check if selected leave type is Casual Leave (CL - id 130)
  const isCasualType = leaveType === 130;

  // Helper: Check if selected leave type is Earned Leave (EL - id 132)
  const isEarnedType = leaveType === 132; 

  // Helper: Check if selected leave type is LOP (Leave Without Pay)
  const isLopType = (() => {
    const selected = leaveTypes.find((lt) => lt.id === leaveType);
    if (!selected) return false;
    const name = (selected.name || '').toLowerCase();
    return (
      name.includes('lop') ||
      name.includes('leave without pay') ||
      name.includes('without pay') ||
      name.includes('no pay') ||
      name.includes('leave with no pay') ||
      name.includes('unpaid')
    );
  })();

  // Helper: Check if selected leave type is Comp-off (Leave Comp-off)
  const isCompOffType = (() => {
    // Comp-off known id = 277; also check common name patterns
    if (leaveType === 277) return true;
    const selected = leaveTypes.find((lt) => lt.id === leaveType);
    if (!selected) return false;
    const name = (selected.name || '').toLowerCase();
    return name.includes('comp-off') || name.includes('comp off') || name.includes('compoff') || name.includes('comp off');
  })();

  // Helper: Should show time picker for selected leave mode
  const shouldShowTime = (() => {
    const selected = leaveModes.find((lm) => lm.id === leaveMode);
    if (!selected) return false;
    const name = selected.name.toLowerCase();
    return (
      name.includes('hour') || name.includes('half an hour')
    );
  })();

  // Format date helper functions - for UI display in DD/MM/YYYY format
  const formatDateForDisplay = (date: Date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${day}/${month}/${year}`;
  };

  const formatDateTimeForDisplay = (date: Date) => {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    const hh = String(date.getHours()).padStart(2, '0');
    const min = String(date.getMinutes()).padStart(2, '0');
    return `${day}/${month}/${year} ${hh}:${min}`;
  };

  // Fetch approver (reporting manager) automatically using employee/{id} API
  const fetchApprover = async (reportingManagerId: number) => {
    try {
      if (!reportingManagerId) {
        setApproverDisplay('No reporting manager assigned');
        setApproverId(null);
        return;
      }

      console.log('[Approver] Fetching manager data using employee/', reportingManagerId);
      const managerResponse: any = await ApiService.get(`/employee/${reportingManagerId}`);

      // console.log('[Approver] Manager response:', JSON.stringify(managerResponse, null, 2));

      // The response structure is: { success: true, data: { status: true, employee: {...} } }
      if (managerResponse && managerResponse.data && managerResponse.data.employee) {
        const managerData = managerResponse.data.employee;
        const firstName = managerData.first_name || '';
        const lastName = managerData.last_name || '';
        const empNumber = managerData.employee_number || '';
        
        // Display: employee_number - full name
        const displayName = `${empNumber} - ${firstName}`.trim();
        setApproverDisplay(displayName);
        setApproverId(managerData.employee_id);
        
        console.log('[Approver] Manager fetched successfully:', displayName, 'ID:', managerData.employee_id);
      } else {
        setApproverDisplay('Manager details not found');
        setApproverId(null);
        console.log('[Approver] Manager response invalid or missing employee data');
      }
    } catch (error: any) {
      console.error('[Approver] Error fetching approver:', error);
      setApproverDisplay('Error loading approver');
      setApproverId(null);
    }
  };

  // Check for pending initiated leaves in same month (blocking logic)
  // Limits: CL(130) max 2, EL(132) max 2, Comp-off(277) max 1 initiated per month
  const checkPendingLeavesInMonth = async (date: Date, leaveTypeId: number | null) => {
    try {
      if (!employeeData || !date || !leaveTypeId) {
        setMonthlyLimitError(null);
        setPendingLeavesInMonth(0);
        return true; // Allow submission if missing data
      }

      // Only check for specific leave types that have monthly limits
      const restrictedLeaveTypes = [130, 132]; // CL, EL
      if (!restrictedLeaveTypes.includes(leaveTypeId)) {
        setMonthlyLimitError(null);
        setPendingLeavesInMonth(0);
        return true; // Allow submission for non-restricted types
      }

      // Format month as YYYY-MM
      const year = date.getFullYear();
      const month = String(date.getMonth() + 1).padStart(2, '0');
      const monthStr = `${year}-${month}`;

      console.log('[MonthlyBlock] Checking initiated leaves:', {
        employee_id: employeeData.id,
        month: monthStr,
        leave_type: leaveTypeId,
      });

      // Call backend API to get initiated count
      const response: any = await ApiService.get(
        `/employee/${employeeData.id}/initiated-leaves-month?month=${monthStr}&leave_types=${leaveTypeId}`
      );

      console.log('[MonthlyBlock] API Response:', response);

      if (response && response.success) {
        const count = response.initiated_count || 0;
        setPendingLeavesInMonth(count);

        // Determine monthly limit based on leave type
        let monthlyLimit = null;
        let leaveTypeName = '';

        if (leaveTypeId === 130) {
          monthlyLimit = 2;
          leaveTypeName = 'Casual Leave';
        } else if (leaveTypeId === 132) {
          monthlyLimit = 2;
          leaveTypeName = 'Earn Leave';
        } else if (leaveTypeId === 277) {
          monthlyLimit = 2;
          leaveTypeName = 'Comp-off';
        }

        if (monthlyLimit !== null && count >= monthlyLimit) {
          const errorMsg = `Cannot submit more than ${monthlyLimit} initiated request(s) for ${leaveTypeName} in the same month. Please wait for approval or rejection of existing request(s).`;
          setMonthlyLimitError(errorMsg);
          console.log('[MonthlyBlock] Limit reached:', errorMsg);
          return false; // Block submission
        } else {
          setMonthlyLimitError(null);
          console.log('[MonthlyBlock] Limit check passed. Count:', count, 'Limit:', monthlyLimit);
          return true; // Allow submission
        }
      } else {
        console.warn('[MonthlyBlock] Unexpected API response:', response);
        setMonthlyLimitError(null);
        return true; // Allow submission if API fails
      }
    } catch (error: any) {
      console.error('[MonthlyBlock] Error checking pending leaves:', error);
      setMonthlyLimitError(null); // Don't block on error
      return true; // Allow submission if error occurs
    }
  };

  // Check permission monthly usage (3 hours max + 2 requests max per month)
  // Uses the /permission-quota endpoint
  const checkPermissionMonthlyUsage = async () => {
    try {
      if (!employeeData) {
        setPermissionMonthlyUsage({
          requestCount: 0,
          totalHours: 0,
          remainingHours: 3.0,
          remainingRequests: 2,
        });
        return true;
      }

      // Format month as YYYY-MM (current month by default)
      const now = new Date();
      const year = now.getFullYear();
      const month = String(now.getMonth() + 1).padStart(2, '0');
      const monthStr = `${year}-${month}`;

      console.log('[PermissionQuota] Fetching permission quota for month:', monthStr);

      const response = await ApiService.get(
        `/employee/${employeeData.id}/permission-quota?month=${monthStr}`
      );
      console.log('[PermissionQuota] API response:', response);

      if (response && response.success && response.data?.data) {
        const data = response.data.data;  // API wraps data in nested structure
        
        // Extract from the actual API response structure
        // API provides values as strings like "1.30" for 1 hour 30 minutes
        const requestCount = data.permission_requests?.total_submitted || 0;
        const totalHours = parseFloat(data.permission_hours?.total_submitted || '0.00');
        const remainingHours = parseFloat(data.permission_hours?.remaining_hours || '3.00');
        const remainingRequests = data.permission_requests?.remaining ?? 2;

        setPermissionMonthlyUsage({
          requestCount,
          totalHours,
          remainingHours,
          remainingRequests,
        });

        console.log('[PermissionQuota] Parsed usage:', {
          requestCount,
          totalHours,
          remainingHours,
          remainingRequests,
          canSubmit: data.permission_requests?.can_submit,
        });

        // Check if user can submit
        const canSubmitRequest = data.permission_requests?.can_submit !== false;
        const canSubmitHours = data.permission_hours?.can_submit !== false;

        if (!canSubmitRequest) {
          const errorMsg = `You have already submitted ${requestCount} permission requests this month. Maximum allowed: 2 requests per month.`;
          displayError(errorMsg);
          return false;
        }

        if (!canSubmitHours) {
          const errorMsg = `You have already used ${totalHours} hours of permission this month. Maximum allowed: 3 hours per month.`;
          displayError(errorMsg);
          return false;
        }

        // Check total hours limit (will be validated with selected mode hours)
        return true;
      }

      console.warn('[PermissionQuota] Unexpected API response:', response);
      return true;
    } catch (error: any) {
      console.error('[PermissionQuota] Error checking permission usage:', error);
      console.error('[PermissionQuota] Error details:', error.response?.data || error.message);
      return true; // Allow submission on error
    }
  };

  // Fetch permission history for the current month
  // This can be used to display detailed history or audit trail
  const fetchPermissionHistory = async () => {
    try {
      if (!employeeData) {
        console.log('[PermissionHistory] No employee data available');
        return [];
      }

      const now = new Date();
      const year = now.getFullYear();
      const month = String(now.getMonth() + 1).padStart(2, '0');
      const monthStr = `${year}-${month}`;

      console.log('[PermissionHistory] Fetching permission history for month:', monthStr);

      // Try the new endpoint first (/leave-history)
      let response: any = null;
      try {
        response = await ApiService.get(
          `/employee/${employeeData.id}/leave-history?type=265&month=${monthStr}`
        );
        console.log('[PermissionHistory] New endpoint response:', response);
      } catch (newEndpointError: any) {
        // Fallback to fetching via initiated-leaves-month
        console.log('[PermissionHistory] New endpoint not available, using fallback...');
        response = await ApiService.get(
          `/employee/${employeeData.id}/initiated-leaves-month?month=${monthStr}&leave_types=265`
        );
        console.log('[PermissionHistory] Fallback endpoint response:', response);
      }

      if (response && response.success) {
        const history = response.history || response.leaves || [];
        console.log('[PermissionHistory] Retrieved', history.length, 'records');
        return history;
      }

      console.warn('[PermissionHistory] Unexpected API response:', response);
      return [];
    } catch (error: any) {
      console.error('[PermissionHistory] Error fetching permission history:', error);
      console.error('[PermissionHistory] Error details:', error.response?.data || error.message);
      return [];
    }
  };

  // Fetch ineligible dates (holidays/weekends/etc.) for a given year
  const fetchIneligibleDatesForYear = async (year: number) => {
    try {
      if (!employeeData) return;
      // Already fetched -> skip
      if (fetchedIneligibleYears.current.has(year)) return;
      // If a fetch for this year is already in progress, skip to avoid duplicate concurrent calls
      if (fetchingIneligibleYears.current.has(year)) {
        console.log('[IneligibleDates] Fetch already in progress for', year);
        return;
      }

      // Mark as fetching
      fetchingIneligibleYears.current.add(year);

      const companyId = (employeeData as any).company_id;
      const locationId = (employeeData as any).location_id || (employeeData as any).location || null;
      const params = new URLSearchParams();
      params.set('year', String(year));
      if (companyId) params.set('company_id', String(companyId));
      if (locationId) params.set('location_id', String(locationId));
      const url = `/leave/ineligible-dates?${params.toString()}`;

      console.log('[IneligibleDates] Fetching ineligible dates for', year, url);
      const resp: any = await ApiService.get(url);
      console.log('[IneligibleDates] Response for', year, resp);

      if (resp && resp.success) {
        // Accept multiple response shapes: resp.dates OR resp.data.dates
        const dates: string[] = Array.isArray(resp.dates)
          ? resp.dates
          : Array.isArray(resp.data?.dates)
            ? resp.data.dates
            : Array.isArray(resp.data)
              ? resp.data
              : [];

        const details: any[] = Array.isArray(resp.details)
          ? resp.details
          : Array.isArray(resp.data?.details)
            ? resp.data.details
            : [];

        // Use count if provided by server to detect emptiness reliably
        const serverCount = typeof resp.data?.count === 'number' ? resp.data.count : undefined;
        const actualCount = dates.length || (serverCount ?? 0);

        if (actualCount === 0) {
          console.warn('[IneligibleDates] Server returned success but no dates for', year, '— check server or query params', url, 'response:', resp);
        }

        const set = new Set<string>(dates);
        const map: Record<string, any> = {};
        details.forEach((d: any) => {
          if (d && d.date) map[d.date] = d;
        });

        // merge with existing in a safe way using functional updater to avoid stale closures
        setIneligibleDatesSet(prev => new Set([...Array.from(prev), ...Array.from(set)]));
        setIneligibleDetails(prev => ({...prev, ...map}));

        // mark fetched so future calls skip
        fetchedIneligibleYears.current.add(year);
        console.log('[IneligibleDates] fetched', dates.length, 'dates for', year);
      } else {
        console.warn('[IneligibleDates] Unexpected response', resp);
      }
    } catch (err) {
      console.error('[IneligibleDates] Error fetching ineligible dates:', err);
    } finally {
      // Always clear the fetching flag
      fetchingIneligibleYears.current.delete(year);
    }
  };

  // Fetch casual (CL) leaves used year-to-date and compute vested accrual for a given month
  const fetchCasualUsageYtdForMonth = async (forDate: Date) => {
    try {
      if (!employeeData) return 0;
      const year = forDate.getFullYear();

      console.log('[CasualUsage] Fetching CL usage for year:', year);

      // Try leave-history first
      let response: any = null;
      try {
        response = await ApiService.get(`/employee/${employeeData.id}/leave-history?type=130&year=${year}`);
        console.log('[CasualUsage] leave-history response:', response);
      } catch (err) {
        console.log('[CasualUsage] leave-history not available, trying initiated-leaves-month fallback');
        // fallback - fetch all months and aggregate (best-effort)
        response = await ApiService.get(`/employee/${employeeData.id}/initiated-leaves-month?year=${year}&leave_types=130`);
        console.log('[CasualUsage] initiated-leaves-month response:', response);
      }

      let records: any[] = [];
      if (response && response.success) {
        if (Array.isArray(response.history)) records = response.history;
        else if (Array.isArray(response.leaves)) records = response.leaves;
        else if (Array.isArray(response.data?.data)) records = response.data.data;
        else if (Array.isArray(response.data?.leaves)) records = response.data.leaves;
        else if (Array.isArray(response.data)) records = response.data;
      }

      // Filter records to include only leaves up to the requested month
      const targetYear = forDate.getFullYear();
      const targetMonthIndex = forDate.getMonth(); // 0-based

      const parseDateFromRecord = (r: any): Date | null => {
        const candidates = [r.start_date, r.start_date_time, r.date, r.created_at, r.applied_on];
        for (const c of candidates) {
          if (!c) continue;
          // Some APIs may return 'YYYY-MM' or 'YYYY-MM-DD' or full ISO
          if (typeof c === 'string') {
            // YYYY-MM case -> append day to make valid date
            const mmMatch = c.match(/^(\d{4})-(\d{2})$/);
            if (mmMatch) {
              return new Date(`${c}-01`);
            }
            const iso = new Date(c);
            if (!isNaN(iso.getTime())) return iso;
          }
          if (c instanceof Date) return c;
          if (typeof c === 'number') {
            const d = new Date(c);
            if (!isNaN(d.getTime())) return d;
          }
        }
        return null;
      };

      const looksLikeMonthlyAggregate = (arr: any[]) => {
        if (!Array.isArray(arr) || arr.length === 0) return false;
        const sample = arr[0];
        return !!(sample.month || sample.month_str || sample.month_name || sample.month_key || sample.total_month);
      };

      let used = 0;

      if (looksLikeMonthlyAggregate(records)) {
        // records are monthly buckets (e.g., { month: '2026-01', no_of_days: X, initiated_count: Y })
        records.forEach((r: any) => {
          // try several month fields
          const monthStr = r.month || r.month_str || r.month_name || r.month_key || r.monthly;
          if (!monthStr) return;
          // Accept formats: 'YYYY-MM' or 'MM' or numeric month
          let bucketYear = null;
          let bucketMonthIndex = null;

          if (typeof monthStr === 'string') {
            const ym = monthStr.match(/^(\d{4})-(\d{2})/);
            if (ym) {
              bucketYear = parseInt(ym[1], 10);
              bucketMonthIndex = parseInt(ym[2], 10) - 1;
            } else if (/^\d{1,2}$/.test(monthStr)) {
              bucketYear = targetYear;
              bucketMonthIndex = parseInt(monthStr, 10) - 1;
            }
          } else if (typeof monthStr === 'number') {
            bucketYear = targetYear;
            bucketMonthIndex = monthStr - 1;
          }

          if (bucketYear === null || bucketMonthIndex === null) return;
          if (bucketYear === targetYear && bucketMonthIndex <= targetMonthIndex) {
            // Sum days from common fields, fallback to initiated_count if necessary
            const days = parseFloat(String(r.no_of_days || r.no_of_days_taken || r.days || r.total_days || r.leaves_days || r.initiated_count || 0)) || 0;
            used += days;
          }
        });
      } else {
        // Per-leave records: filter by date fields and status
        const filtered = records.filter((r: any) => {
          const d = parseDateFromRecord(r);
          if (!d) return true; // keep if no date info (best-effort)
          return d.getFullYear() === targetYear && d.getMonth() <= targetMonthIndex;
        });

        used = filtered.reduce((acc: number, r: any) => {
          const days = parseFloat(String(r.no_of_days || r.no_of_days_taken || r.days || 0)) || 0;
          const status = (r.leave_status || r.status || '').toString().toUpperCase();
          if (['APPROVED', 'INITIATED', 'PENDING', 'SUBMITTED'].includes(status) || !status) {
            return acc + days;
          }
          return acc;
        }, 0);
      }

      setCasualYtdUsed(used);

      // months elapsed up to requested month (Jan => 1, Sep => 9)
      const monthsElapsed = forDate.getMonth() + 1;
      const vested = Math.max(0, monthsElapsed - used);
      setCasualVestedAvailable(vested);

      // Try to find current CL balance from leaveTypes
      const cl = leaveTypes.find((l) => l.id === 130);
      if (cl && typeof cl.balance === 'number') {
        setCasualBalance(cl.balance);
      } else {
        setCasualBalance(null);
      }

      console.log('[CasualUsage] usedYtd:', used, 'vestedAvailable:', vested, 'balance:', cl?.balance);
      return used;
    } catch (error: any) {
      console.error('[CasualUsage] Error fetching CL usage:', error);
      setCasualYtdUsed(0);
      setCasualVestedAvailable(null);
      return 0;
    }
  };

  // Fetch CL accrual status from the backend.
  // Authoritative source: counts INITIATED + PENDING + APPROVE against monthly eligible quota.
  const fetchCLAccrualStatus = async (forYear: number) => {
    try {
      if (!employeeData) return null;

      const response: any = await ApiService.get(
        `/employee/${employeeData.id}/cl-accrual?year=${forYear}`
      );

      // [Cause 1 fix] ApiService may auto-wrap Laravel responses, so actual payload can be at
      // response.data.data (double-nested). Safely unwrap whichever level has 'available'.
      console.log('[CLAccrual] Raw API response:', JSON.stringify(response));

      const success = response?.success ?? response?.data?.success ?? false;
      if (!success) {
        console.warn('[CLAccrual] API returned non-success, skipping state update');
        return null;
      }

      // Unwrap: prefer response.data.data if it looks like our payload, else response.data
      const rawData = response?.data;
      const d: any = (rawData?.data && typeof rawData.data.available !== 'undefined')
        ? rawData.data   // double-nested: { success, data: { data: { available, ... } } }
        : rawData;       // single-nested: { success, data: { available, ... } }

      console.log('[CLAccrual] Resolved payload (d):', JSON.stringify(d));
      console.log('[CLAccrual] monthly_eligible:', d?.monthly_eligible,
        '| consumed:', d?.consumed,
        '| available:', d?.available);

      if (d && typeof d.available !== 'undefined') {
        const consumed  = parseFloat(String(d.consumed  ?? 0)) || 0;
        const available = parseFloat(String(d.available ?? 0)) || 0;

        setCasualYtdUsed(consumed);
        setCasualVestedAvailable(available);

        // [Cause 2 fix] Set balance from leaveTypes if already loaded, else fall back to
        // balance_in_ledger from the API response so we don't depend on leaveTypes timing.
        const cl = leaveTypes.find((l) => l.id === 130);
        if (cl && typeof cl.balance === 'number') {
          console.log('[CLAccrual] Balance source: leaveTypes array →', cl.balance);
          setCasualBalance(cl.balance);
        } else if (typeof d.balance_in_ledger !== 'undefined') {
          console.log('[CLAccrual] Balance source: balance_in_ledger fallback →', d.balance_in_ledger);
          setCasualBalance(parseFloat(String(d.balance_in_ledger)) || 0);
        }

        return d;
      }

      console.warn('[CLAccrual] Payload missing "available" field — response structure unexpected:', d);
      return null;
    } catch (error: any) {
      console.error('[CLAccrual] Error fetching CL accrual status:', error);
      return null;
    }
  };

  // Validate casual leave request against accrual and balance.
  // PRIMARY CHECK: monthly accrual from the backend (counts INITIATED + PENDING + APPROVED immediately).
  // This prevents employees from applying more than their monthly eligible quota.
  const checkCasualLeaveAvailability = async (forDate: Date, requestedDays: number) => {
    try {
      if (!employeeData) return true;

      const year = forDate.getFullYear();

      // Fetch the authoritative accrual status from the backend
      const accrualData = await fetchCLAccrualStatus(year);

      let monthlyEligible: number;
      let consumed: number;
      let available: number;

      if (accrualData) {
        // Use server values: these count INITIATED + PENDING + APPROVE immediately
        monthlyEligible = accrualData.monthly_eligible ?? (forDate.getMonth() + 1);
        consumed        = accrualData.consumed  ?? 0;
        available       = accrualData.available ?? 0;
      } else {
        // Fallback to locally cached state if API call failed
        const monthsElapsed = forDate.getMonth() + 1;
        monthlyEligible = monthsElapsed;
        consumed        = casualYtdUsed;
        available       = Math.max(0, monthlyEligible - consumed);
      }

      console.log('[CasualValidation]', {
        monthlyEligible,
        consumed,
        available,
        requestedDays,
      });

      // PRIMARY: accrual-based cap (initiated/pending/approved all count immediately)
      if (requestedDays > available) {
        displayError(
          `Casual Leave Accrual Limit Exceeded\n\n` +
          `Months elapsed: ${forDate.getMonth() + 1}\n` +
          `Eligible (accrued): ${monthlyEligible} day(s)\n` +
          `Already consumed\n(initiated/pending/approved): ${Number(consumed).toFixed(1)} day(s)\n` +
          `Available: ${Number(available).toFixed(1)} day(s)\n` +
          `Requested: ${requestedDays.toFixed(1)} day(s)\n\n` +
          `Note: Pending and initiated leaves are\ncounted as consumed immediately.`
        );
        return false;
      }

      // SECONDARY: ledger balance safety net
      const cl = leaveTypes.find((l) => l.id === 130);
      const balanceNow = (cl && typeof cl.balance === 'number') ? cl.balance : casualBalance;
      if (balanceNow !== null && requestedDays > balanceNow) {
        displayError(
          `Insufficient Casual Leave balance.\nAvailable: ${Number(balanceNow).toFixed(1)} days`
        );
        return false;
      }

      return true;
    } catch (err) {
      console.error('[CasualValidation] Error validating CL availability:', err);
      return true; // fail-safe: allow on error
    }
  };

  // Validate Earned Leave (EL - ID:132) request against balance and monthly limits
  const checkEarnedLeaveAvailability = async (forDate: Date, requestedDays: number) => {
    try {
      if (!employeeData) return true;

      // Get EL balance
      const el = leaveTypes.find((l) => l.id === 132);
      const balanceNow = (el && typeof el.balance === 'number') ? el.balance : null;

      // RULE: Applied days must exactly match available balance
      if (balanceNow !== null && requestedDays > balanceNow) {
        displayError(
          `Earned Leave balance insufficient.\n\n` +
          `Available Balance: ${balanceNow.toFixed(1)} days\n` +
          `Requested: ${requestedDays.toFixed(1)} days`
        );
        return false;
      }

      // RULE: Check pending approvals (max 2 per month)
      const year = forDate.getFullYear();
      const month = String(forDate.getMonth() + 1).padStart(2, '0');
      const monthStr = `${year}-${month}`;

      console.log('[EL Validation] Checking monthly approvals for:', monthStr);

      const response: any = await ApiService.get(
        `/employee/${employeeData.id}/initiated-leaves-month?month=${monthStr}&leave_types=132`
      );

      if (response && response.success) {
        const count = response.initiated_count || 0;
        
        if (count >= 2) {
          displayError(
            `Maximum 2 Earned Leave approvals allowed per month.\n\n` +
            `You already have ${count} pending approval(s) for this month.\n` +
            `Please wait for approval or rejection before submitting a new request.`
          );
          return false;
        }
      }

      return true;
    } catch (err) {
      console.error('[EL Validation] Error validating EL availability:', err);
      return true; // fail-safe: allow on error
    }
  };

  // Helper function to display custom error modal
  const displayError = (message: string) => {
    setErrorMessage(message);
    setShowError(true);
    
    // Animate in
    Animated.timing(errorAnimValue, {
      toValue: 1,
      duration: 400,
      useNativeDriver: true,
    }).start();
    
    // Auto-dismiss after 7 seconds
    setTimeout(() => {
      dismissError();
    }, 7000);
  };

  // Dismiss error modal with animation
  const dismissError = () => {
    Animated.timing(errorAnimValue, {
      toValue: 0,
      duration: 300,
      useNativeDriver: true,
    }).start(() => {
      setShowError(false);
    });
  };

  useEffect(() => {
    console.log('===== LeaveRequest Component Mounted =====');
    loadEmployeeData();
    loadLeaveModes();
  }, []);

  // Check permission monthly usage when permission type is selected
  useEffect(() => {
    if (isPermissionType && employeeData) {
      checkPermissionMonthlyUsage();
    }
  }, [leaveType, employeeData]);

  // Refresh casual leave accrual status when CL is selected or dates change.
  // [Cause 2 fix] leaveTypes removed from dependency array — including it caused a second
  // invocation after leaveTypes loaded which could overwrite a correct available=3 with 0.
  // Balance is now sourced from balance_in_ledger as fallback inside fetchCLAccrualStatus.
  useEffect(() => {
    if (leaveType === 130 && employeeData) {
      fetchCLAccrualStatus((startDate || new Date()).getFullYear());
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [leaveType, startDate, employeeData]);

  // Prefetch ineligible dates when we have employee info or when selected dates change
  useEffect(() => {
    if (!employeeData) return;
    const yearToFetch = (startDate || new Date()).getFullYear();
    fetchIneligibleDatesForYear(yearToFetch);
    // also prefetch current year
    fetchIneligibleDatesForYear(new Date().getFullYear());
  }, [employeeData, startDate]);

  // Auto-calculate and set end time for Permission based on start time and leave mode
  // PERMISSION LOGIC: End Date & Time is ALWAYS auto-calculated from Start Date & Time + Mode
  // User CANNOT manually select End Date & Time - it's read-only and auto-set
  useEffect(() => {
    if (startDateTime && isPermissionType && leaveMode) {
      // Mode 286 = 1 hour (60 minutes), Mode 287 = 1.5 hours (90 minutes)
      const durationMinutes = leaveMode === 287 ? 90 : leaveMode === 286 ? 60 : 0;
      
      if (durationMinutes > 0) {
        const calculatedEndTime = new Date(startDateTime.getTime() + durationMinutes * 60 * 1000);
        
        // Auto-set end time
        setEndDateTime(calculatedEndTime);
        
        // Auto-set the noOfHrs in hours.minutes format using minutes
        const formatted = formatMinutesToHoursString(durationMinutes);
        setNoOfHrs(formatted);
      }
    }
  }, [startDateTime, leaveMode, isPermissionType]);

  // Auto-calculate duration for OD
  useEffect(() => {
    if (odStartDate && odEndDate && isOdType) {
      const diffMs = odEndDate.getTime() - odStartDate.getTime();
      if (diffMs <= 0) {
        // Negative or zero duration is invalid - reset and show error
        setOdNoOfDays('0.00');
        displayError('OD end date & time must be after start date & time');
        return;
      }

      const totalMinutes = Math.floor(diffMs / (1000 * 60));
      const hours = Math.floor(totalMinutes / 60);
      const minutes = totalMinutes % 60;
      const formatted = `${hours}.${minutes.toString().padStart(2, '0')}`;
      setOdNoOfDays(formatted);
    }
  }, [odStartDate, odEndDate, isOdType]);

  // Auto-calculate no_of_days for regular leaves (Full Day mode)
  useEffect(() => {
    if (startDate && endDate && !isPermissionType && !isOdType && isFullDayMode) {
      // Calculate total days between start and end date (inclusive)
      const diffMs = endDate.getTime() - startDate.getTime();
      const diffDays = Math.floor(diffMs / (1000 * 60 * 60 * 24)) + 1; // +1 to include both start and end dates
      
      if (diffDays > 0) {
        setNoOfDays(diffDays.toString());
      } else {
        setNoOfDays('');
      }
    }
  }, [startDate, endDate, isPermissionType, isOdType, isFullDayMode]);

  // Auto-set 0.5 for Half Day mode
  useEffect(() => {
    if (startDate && endDate && !isPermissionType && !isOdType && isHalfDayMode) {
      setNoOfDays('0.5');
    }
  }, [startDate, endDate, isPermissionType, isOdType, isHalfDayMode]);

  // LOP / Comp-off / Casual / Earned half-day specific rules:
  // - For these leave types when half-day is selected, end date must be the same as start date and no_of_days is forced to 0.5
  useEffect(() => {
    if ((isLopType || isCompOffType || isCasualType || isEarnedType) && isHalfDayMode) {
      if (startDate) {
        const sd = new Date(startDate);
        // Force end date to same date as start date (date only)
        if (!endDate || endDate.toDateString() !== sd.toDateString()) {
          setEndDate(new Date(sd));
        }
      }
      setNoOfDays('0.5');
    }
  }, [isLopType, isCompOffType, isCasualType, isEarnedType, isHalfDayMode, startDate]);

  // Reset leave mode when leave type changes
  useEffect(() => {
    if (leaveType) {
      setLeaveMode(null); // Reset selection when leave type changes
    }
  }, [leaveType]);

  const loadEmployeeData = async () => {
    try {
      const userData = await TokenService.getUser();
      if (userData) {
        console.log('[LeaveRequest] Loaded employee data from TokenService:', userData);
        console.log('[LeaveRequest] Employee number:', userData.employee_number);
        
        // Step 1: Get full employee details using employee_number
        console.log('[LeaveRequest] Fetching full employee data using get_user_by_employee_number');
        const employeeResponse: any = await ApiService.post('/get_user_by_employee_number', {
          employee_number: userData.employee_number
        });
        
        // console.log('[LeaveRequest] Employee response:', JSON.stringify(employeeResponse, null, 2));
        
        if (employeeResponse && employeeResponse.data && employeeResponse.data.employee) {
          const fullEmployeeData = employeeResponse.data.employee;
          console.log('[LeaveRequest] Full employee data:', fullEmployeeData);
          console.log('[LeaveRequest] Reporting manager field:', fullEmployeeData.reporting_manager);
          
          const empData: EmployeeData = {
            id: fullEmployeeData.employee_id,
            employee_number: fullEmployeeData.employee_number,
            first_name: fullEmployeeData.first_name,
            company_id: fullEmployeeData.company_id,
            group_id: fullEmployeeData.group_type,
            reporting_manager: fullEmployeeData.reporting_manager
          };
          setEmployeeData(empData);
          setEmployeeDisplay(`${empData.employee_number} - ${empData.first_name}`);
          
          // Step 2: Fetch reporting manager using employee/{id} API
          if (fullEmployeeData.reporting_manager) {
            let managerId = fullEmployeeData.reporting_manager;
            // Convert to number if it's a string
            if (typeof managerId === 'string') {
              managerId = parseInt(managerId, 10);
              console.log('[LeaveRequest] Converted reporting_manager to number:', managerId);
            }
            
            if (managerId && !isNaN(managerId)) {
              console.log('[LeaveRequest] Fetching reporting manager with ID:', managerId);
              fetchApprover(managerId);
            } else {
              console.log('[LeaveRequest] Invalid reporting_manager value');
              setApproverDisplay('No reporting manager assigned');
              setApproverId(null);
            }
          } else {
            console.log('[LeaveRequest] No reporting_manager found in employee data');
            setApproverDisplay('No reporting manager assigned');
            setApproverId(null);
          }
          
          // Load leave types for this employee
          if (empData.group_id) {
            console.log('[LeaveRequest] Loading leave types:', empData.id, empData.group_id);
            loadLeaveTypes(empData.id, empData.group_id);
          }
        } else {
          console.error('[LeaveRequest] Invalid get_user_by_employee_number response');
          Alert.alert('Error', 'Failed to load employee details');
        }
      } else {
        // Fallback: fetch from /api/me
        console.log('[LeaveRequest] TokenService.getUser() returned null, fetching from /api/me');
        const response: any = await ApiService.get('/me');
        if (response.success && response.data) {
          console.log('[LeaveRequest] Loaded employee data from /api/me:', response.data);
          
          // Use get_user_by_employee_number to get full details
          const employeeResponse: any = await ApiService.post('/get_user_by_employee_number', {
            employee_number: response.data.employee_number
          });
          
          if (employeeResponse && employeeResponse.data && employeeResponse.data.employee) {
            const fullEmployeeData = employeeResponse.data.employee;
            
            const empData: EmployeeData = {
              id: fullEmployeeData.employee_id,
              employee_number: fullEmployeeData.employee_number,
              first_name: fullEmployeeData.first_name,
              company_id: fullEmployeeData.company_id,
              group_id: fullEmployeeData.group_type,
              reporting_manager: fullEmployeeData.reporting_manager
            };
            setEmployeeData(empData);
            setEmployeeDisplay(`${empData.employee_number} - ${empData.first_name}`);
            
            // Fetch reporting manager
            if (fullEmployeeData.reporting_manager) {
              let managerId = fullEmployeeData.reporting_manager;
              if (typeof managerId === 'string') {
                managerId = parseInt(managerId, 10);
              }
              
              if (managerId && !isNaN(managerId)) {
                fetchApprover(managerId);
              } else {
                setApproverDisplay('No reporting manager assigned');
                setApproverId(null);
              }
            } else {
              setApproverDisplay('No reporting manager assigned');
              setApproverId(null);
            }
            
            // Load leave types
            if (empData.group_id) {
              loadLeaveTypes(empData.id, empData.group_id);
            }
          }
        }
      }
    } catch (error) {
      console.error('Error loading employee data:', error);
      Alert.alert('Error', 'Failed to load employee data');
    }
  };

  const loadLeaveTypes = async (employeeId: number, groupId: number) => {
    setLoadingLeaveTypes(true);
    try {
      console.log('Calling loadLeaveTypes with', employeeId, groupId);
      const response: any = await ApiService.post('/available-leave-types', {
        employee_id: employeeId,
        group_id: groupId
      });
      
      console.log('===== Leave Types API Response =====');
      console.log('Response.success:', response.success);
      console.log('Response.data:', response.data);
      
      // Check if API call was successful
      if (response.success && response.data) {
        let leaveTypesData = null;
        
        // Check all possible data structures
        if (response.data.leave_types && Array.isArray(response.data.leave_types)) {
          // Case 1: response.data.leave_types
          leaveTypesData = response.data.leave_types;
          
        } else if (Array.isArray(response.data)) {
          // Case 2: response.data is array directly
          leaveTypesData = response.data;
          console.log('✓ response.data is array:', leaveTypesData);
        } else if (response.data.data && Array.isArray(response.data.data)) {
          // Case 3: response.data.data
          leaveTypesData = response.data.data;
          console.log('✓ Found data in response.data.data:', leaveTypesData);
        } else {
          // Log the actual structure to help debug
          console.log('✗ Unknown structure. Keys in response.data:', Object.keys(response.data));
          console.log('✗ Full response.data:', response.data);
        }
        
        if (leaveTypesData && Array.isArray(leaveTypesData) && leaveTypesData.length > 0) {
          setLeaveTypes(leaveTypesData);
          console.log('✓ Setting leave types with', leaveTypesData.length, 'items:', leaveTypesData);
          return; // Exit early on success
        }
      }
      
      // If we got here, use fallback
      setLeaveTypes([]);
      console.log('⚠ Using fallback leave types');
      
    } catch (error) {
      setLeaveTypes([]);
      console.error('❌ Error loading leave types:', error);
      
    } finally {
      setLoadingLeaveTypes(false);
    }
  };

  const loadLeaveModes = async () => {
    try {
      const response: any = await ApiService.get('/leave-modes');
      console.log('===== Leave Modes API Response =====');
      console.log('Response.data:', response.data);
      
      if (response.success && response.data) {
        let leaveModesData = null;
        
        // Check all possible data structures
        if (response.data.leave_modes && Array.isArray(response.data.leave_modes)) {
          leaveModesData = response.data.leave_modes;
        } else if (Array.isArray(response.data)) {
          leaveModesData = response.data;
        } else if (response.data.data && Array.isArray(response.data.data)) {
          leaveModesData = response.data.data;
        } else {
          console.log('✗ Unknown structure. Keys in response.data:', Object.keys(response.data));
          console.log('✗ Full response.data:', response.data);
        }
        
        if (leaveModesData && Array.isArray(leaveModesData) && leaveModesData.length > 0) {
          setLeaveModes(leaveModesData);
          console.log('✓ Setting leave modes with', leaveModesData.length, 'items:', leaveModesData);
          return; // Exit early on success
        }
      }
      
      // If we got here, use fallback
      setLeaveModes([]);
      console.log('⚠ Using fallback leave modes');
      
    } catch (error) {
      setLeaveModes([]);
      console.error('❌ Error loading leave modes:', error);
      
    }
  };

  const handleSubmit = async () => {
    // Prevent double submission
    if (loading) return;
    
    // Common validations
    if (!employeeData) {
      Alert.alert('Error', 'Employee data not loaded');
      return;
    }
    if (!leaveType) {
      Alert.alert('Error', 'Please select leave type');
      return;
    }
    if (!reason || reason.trim() === '') {
      Alert.alert('Error', 'Please enter reason for leave');
      return;
    }
    if (!approverId) {
      Alert.alert('Error', 'Please enter valid approver employee number');
      return;
    }

    // Permission-specific validations
    if (isPermissionType) {
      if (!leaveMode) {
        Alert.alert('Error', 'Please select leave mode (One Hour / One and Half Hour)');
        return;
      }
      if (!startDateTime) {
        Alert.alert('Error', 'Please select start date & time');
        return;
      }
      if (!endDateTime) {
        Alert.alert('Error', 'Please select end date & time');
        return;
      }
      if (!noOfHrs || noOfHrs.trim() === '') {
        Alert.alert('Error', 'Invalid duration. Please check start and end time');
        return;
      }

      // PERMISSION DATE RULES: Only ONE future date allowed
      const today = new Date();
      today.setHours(0, 0, 0, 0);
      const startDateOnly = new Date(startDateTime);
      startDateOnly.setHours(0, 0, 0, 0);
      const endDateOnly = new Date(endDateTime);
      endDateOnly.setHours(0, 0, 0, 0);

      // Rule: If Start Date = Today, End Date must be Today
      if (startDateOnly.getTime() === today.getTime() && endDateOnly.getTime() !== today.getTime()) {
        displayError('For Permission requests starting today, end date must also be today');
        return;
      }

      // Rule: Start and End must be on same date
      if (startDateOnly.getTime() !== endDateOnly.getTime()) {
        displayError('Permission start and end date must be on the same day');
        return;
      }

      // Rule: Maximum one future date
      const tomorrow = new Date(today);
      tomorrow.setDate(tomorrow.getDate() + 1);
      if (startDateOnly.getTime() > tomorrow.getTime()) {
        displayError('Permission can only be requested for today or tomorrow');
        return;
      }

      // Check permission monthly limits
      const canSubmit = await checkPermissionMonthlyUsage();
      if (!canSubmit) {
        return; // Error already displayed by checkPermissionMonthlyUsage
      }

      // Validate hour limit using MINUTES calculation
      const requestedMinutes = parseHoursStringToMinutes(noOfHrs);
      const maxAllowedMinutes = 180; // 3 hours = 180 minutes
      const monthlyUsedMinutes = Math.round(permissionMonthlyUsage.totalHours * 60);
      const newTotalMinutes = monthlyUsedMinutes + requestedMinutes;

      // Validate individual request duration (max 90 minutes)
      if (requestedMinutes > 90) {
        displayError(
          `Permission Duration Exceeded\n\n` +
          `Maximum allowed per request: 1.5 hours (90 minutes)\n` +
          `Requested: ${formatMinutesToHoursString(requestedMinutes)} hours (${requestedMinutes} minutes)`
        );
        return;
      }

      // Validate monthly total
      if (newTotalMinutes > maxAllowedMinutes) {
        const remainingMinutes = maxAllowedMinutes - monthlyUsedMinutes;
        displayError(
          `Monthly Hour Limit Exceeded\n\n` +
          `Used this month: ${formatMinutesToHoursString(monthlyUsedMinutes)} hours\n` +
          `Requested: ${formatMinutesToHoursString(requestedMinutes)} hours\n` +
          `Monthly limit: 3.0 hours (180 minutes)\n\n` +
          `Remaining: ${formatMinutesToHoursString(remainingMinutes)} hours (${remainingMinutes} minutes)`
        );
        return;
      }
    }
    // OD-specific validations
    else if (isOdType) {
      if (!odStartDate) {
        Alert.alert('Error', 'Please select OD start date & time');
        return;
      }
      if (!odEndDate) {
        Alert.alert('Error', 'Please select OD end date & time');
        return;
      }
      if (!odNoOfDays || odNoOfDays.trim() === '') {
        Alert.alert('Error', 'Invalid OD duration');
        return;
      }
    }
    // Regular leave validations
    else {
      if (!leaveMode) {
        Alert.alert('Error', 'Please select leave mode');
        return;
      }
      if (!startDate) {
        Alert.alert('Error', 'Please select start date');
        return;
      }
      if (!endDate) {
        Alert.alert('Error', 'Please select end date');
        return;
      }
      // For half-day leaves of specific types (LOP / Comp-off / Casual / Earned), end date must equal start date and no_of_days must be 0.5
      if ((isLopType || isCompOffType || isCasualType || isEarnedType) && isHalfDayMode) {
        const sd = new Date(startDate!);
        sd.setHours(0,0,0,0);
        const ed = new Date(endDate!);
        ed.setHours(0,0,0,0);
        if (sd.getTime() !== ed.getTime()) {
          Alert.alert('Error', 'For half-day leaves, end date must be the same as start date');
          return;
        }
        const parsedDays = parseFloat(noOfDays) || 0;
        if (Math.abs(parsedDays - 0.5) > 0.001) {
          Alert.alert('Error', 'For half-day leaves, number of days must be 0.5');
          return;
        }
      }
      if (!noOfDays || noOfDays.trim() === '') {
        Alert.alert('Error', 'Please enter number of days');
        return;
      }
      if (isHalfDayMode && !session) {
        Alert.alert('Error', 'Please select session (Morning/Afternoon)');
        return;
      }
    }

    // Ineligible dates validation (applies to all leave types)
    try {
      // Permission: check startDateTime date
      if (isPermissionType && startDateTime) {
        if (isDateIneligible(startDateTime)) {
          const k = formatDateYMD(startDateTime);
          displayError(`Selected date ${k} is not eligible for leave`);
          return;
        }
      }

      // OD: check range odStartDate -> odEndDate
      if (isOdType && odStartDate && odEndDate) {
        const bad = isRangeContainsIneligible(odStartDate, odEndDate);
        if (bad) { displayError(`Selected OD dates include ineligible date ${bad}`); return; }
      }

      // Regular leave: check startDate -> endDate
      if (!isPermissionType && !isOdType && startDate && endDate) {
        const bad = isRangeContainsIneligible(startDate, endDate);
        if (bad) { displayError(`Selected leave dates include ineligible date ${bad}`); return; }
      }
    } catch (err) {
      console.error('[IneligibleValidation] Error during ineligible check', err);
      // fall through
    }

    // Casual Leave (CL) accrual validation (1 per month accrual rule)
    if (leaveType === 130) {
      const requested = parseFloat(noOfDays) || 0;
      const ok = await checkCasualLeaveAvailability(startDate!, requested);
      if (!ok) return;
    }

    // Earned Leave (EL) validation - balance matching and monthly approval limits
    if (leaveType === 132) {
      const requested = parseFloat(noOfDays) || 0;
      const ok = await checkEarnedLeaveAvailability(startDate!, requested);
      if (!ok) return;
    }

    // On Duty (OD) validation - duration format check
    if (isOdType) {
      const durationParts = odNoOfDays.split('.');
      if (durationParts.length === 2) {
        const minutes = parseInt(durationParts[1]) || 0;
        if (minutes >= 60) {
          displayError(
            `Invalid OD duration format.\n\n` +
            `Format should be hours.minutes (e.g., 8.30 for 8 hours 30 minutes)\n` +
            `Minutes must be less than 60`
          );
          return;
        }
      }
    }

    // Check for monthly initiated leaves limit (only for regular leaves, not Permission/OD)
    if (!isPermissionType && !isOdType) {
      const canSubmit = await checkPendingLeavesInMonth(startDate!, leaveType);
      if (!canSubmit) {
        displayError(monthlyLimitError || 'Monthly leave request limit reached');
        return;
      }
    }

    setLoading(true);
    try {
      // Format date helper functions for API submission (YYYY-MM-DD format)
      const formatDate = (date: Date) => {
        const year = date.getFullYear();
        const month = String(date.getMonth() + 1).padStart(2, '0');
        const day = String(date.getDate()).padStart(2, '0');
        return `${year}-${month}-${day}`;
      };

      const formatDateTime = (date: Date) => {
        const yyyy = date.getFullYear();
        const mm = String(date.getMonth() + 1).padStart(2, '0');
        const dd = String(date.getDate()).padStart(2, '0');
        const hh = String(date.getHours()).padStart(2, '0');
        const min = String(date.getMinutes()).padStart(2, '0');
        const ss = String(date.getSeconds()).padStart(2, '0');
        return `${yyyy}-${mm}-${dd} ${hh}:${min}:${ss}`;
      };

      // Build request body based on type
      let requestBody: any;

      // Add fields based on type
      if (isPermissionType) {
        // Permission: Include both regular and permission-specific fields
        requestBody = {
          employee_id: employeeData.id,
          leave_type_id: leaveType,
          leave_mode_id: leaveMode,
          reason: reason.trim(),
          approver_id: approverId,
          leave_status: 'INITIATED',
          company_id: employeeData.company_id,
          start_date: formatDate(startDateTime!),
          end_date: formatDate(endDateTime!),
          start_date_time: formatDateTime(startDateTime!),
          end_date_time: formatDateTime(endDateTime!),
          no_of_hrs: noOfHrs,
          no_of_days: '0'
        };
      } else if (isOdFullDay) {
        // OD Full Day (mode 135): Use regular date fields
        requestBody = {
          employee_id: employeeData.id,
          leave_type_id: leaveType,
          leave_mode_id: leaveMode,
          reason: reason.trim(),
          approver_id: approverId,
          leave_status: 'INITIATED',
          company_id: employeeData.company_id,
          start_date: formatDate(startDate!),
          end_date: formatDate(endDate!),
          no_of_days: noOfDays
        };
      } else if (isOdType) {
        // OD Half Day (mode 134): Use OD-specific fields with date & time
        requestBody = {
          employee_id: employeeData.id,
          leave_type_id: leaveType,
          leave_mode_id: leaveMode,
          reason: reason.trim(),
          approver_id: approverId,
          leave_status: 'INITIATED',
          company_id: employeeData.company_id,
          od_start_date: formatDateTime(odStartDate!),
          od_end_date: formatDateTime(odEndDate!),
          od_no_of_days: odNoOfDays
        };
      } else {
        // Regular leave fields
        const baseBody: any = {
          employee_id: employeeData.id,
          leave_type_id: leaveType,
          leave_mode_id: leaveMode,
          reason: reason.trim(),
          approver_id: approverId,
          leave_status: 'INITIATED',
          company_id: employeeData.company_id,
          start_date: formatDate(startDate!),
          end_date: formatDate(endDate!),
          no_of_days: isHalfDayMode ? '0.5' : noOfDays
        };
        
        // Add session for half day
        if (isHalfDayMode) {
          baseBody.session = session;
        }
        
        requestBody = baseBody;
      }

      // Debug: Check for duplicate keys before sending
      const keys = Object.keys(requestBody);
      const uniqueKeys = new Set(keys);
      if (keys.length !== uniqueKeys.size) {
        console.error('⚠️ WARNING: Duplicate keys detected in requestBody!');
        console.error('Keys:', keys);
      }
      
      console.log('Submitting leave request:', JSON.stringify(requestBody, null, 2));
      console.log('Request body keys:', Object.keys(requestBody));
      
      const response = await ApiService.post('/leave_request', requestBody);
      console.log('[Submit] API Response:', JSON.stringify(response, null, 2));
      
      if (response && response.success) {
        // Extract success message
        const successMsg = response.message || 'Request submitted successfully!';
        
        // Cast to any to handle extended properties from backend
        const responseData = response as any;
        
        // If response contains updated quota info from /permission-quota endpoint, update the state directly
        if (isPermissionType && responseData.data?.data?.permission_hours) {
          console.log('[Submit] Updating quota from response:', responseData.data.data);
          const quotaData = responseData.data.data;
          setPermissionMonthlyUsage({
            requestCount: quotaData.permission_requests?.total_submitted || 0,
            totalHours: quotaData.permission_hours?.total_submitted || 0,
            remainingHours: quotaData.permission_hours?.remaining_hours ?? 3.0,
            remainingRequests: quotaData.permission_requests?.remaining ?? 2,
          });
        } else if (isPermissionType) {
          // Fallback: Refresh permission monthly usage if this was a permission request
          console.log('[Submit] Permission submitted, refreshing monthly usage via API...');
          await checkPermissionMonthlyUsage();
        }

        // Show success with remaining quota for permission
        let alertMessage = successMsg;
        if (isPermissionType) {
          alertMessage += `\n\nRemaining quota updated`;
        }
        
        Alert.alert('Success', alertMessage);
        
        // Reset form
        setLeaveType(null);
        setLeaveMode(null);
        setStartDate(null);
        setEndDate(null);
        setNoOfDays('');
        setStartDateTime(null);
        setEndDateTime(null);
        setNoOfHrs('');
        setOdStartDate(null);
        setOdEndDate(null);
        setOdNoOfDays('');
        setSession('');
        setReason('');
        
        // Redirect to dashboard after successful submission
        setTimeout(() => {
          navigation.goBack();
        }, 1000);
      } else {
        // Extract error message from backend response with detailed handling
        const responseData = response as any;
        let errorMsg = response?.message || response?.data?.message || response?.error || 'Failed to submit leave request';
        
        // Handle permission-specific error codes with new response format
        if (isPermissionType && responseData?.data?.data?.permission_requests) {
          console.log('[Submit] Permission request error:', responseData.data.data);
          const quotaData = responseData.data.data;
          errorMsg = `Failed to submit permission request\n\n`;
          errorMsg += `Hours: ${quotaData.permission_hours?.total_submitted || 0}/${quotaData.permission_hours?.quota_limit_hours || 3}\n`;
          errorMsg += `Requests: ${quotaData.permission_requests?.total_submitted || 0}/${quotaData.permission_requests?.quota_limit || 2}\n`;
          errorMsg += `\nRemaining Hours: ${quotaData.permission_hours?.remaining_hours || 0}\n`;
          errorMsg += `Remaining Requests: ${quotaData.permission_requests?.remaining || 0}`;
        }
        
        console.log('[Submit] Error response:', response);
        displayError(errorMsg);
      }
    } catch (error: any) {
      console.error('[Submit] Error submitting leave request:', error);
      console.error('[Submit] Error response:', error.response?.data || error.message);
      
      let errorMsg = error.response?.data?.message || 
                     error.response?.data?.error || 
                     error.message || 
                     'Failed to submit leave request. Please try again.';
      
      // Handle permission-specific API errors with new response format
      if (isPermissionType && error.response?.data?.data?.data?.permission_requests) {
        console.log('[Submit] API Permission error:', error.response.data.data.data);
        const quotaData = error.response.data.data.data;
        errorMsg = `Permission Request Failed\n\n${errorMsg}\n\n`;
        errorMsg += `Hours: ${quotaData.permission_hours?.total_submitted || 0}/${quotaData.permission_hours?.quota_limit_hours || 3}\n`;
        errorMsg += `Requests: ${quotaData.permission_requests?.total_submitted || 0}/${quotaData.permission_requests?.quota_limit || 2}\n`;
        errorMsg += `\nRemaining Hours: ${quotaData.permission_hours?.remaining_hours || 0}\n`;
        errorMsg += `Remaining Requests: ${quotaData.permission_requests?.remaining || 0}`;
      }
      
      displayError(errorMsg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <Block safe>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={{flex: 1}}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 20}>
        
        {/* Centered Error Modal */}
        <Modal
          visible={showError}
          transparent={true}
          animationType="fade"
          onRequestClose={dismissError}>
          <Pressable
            style={{
              flex: 1,
              backgroundColor: 'rgba(0, 0, 0, 0.5)',
              justifyContent: 'center',
              alignItems: 'center',
              paddingHorizontal: sizes.padding,
            }}
            onPress={dismissError}>
            <Animated.View
              style={{
                opacity: errorAnimValue,
                transform: [
                  {
                    scale: errorAnimValue.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0.85, 1],
                    }),
                  },
                ],
              }}>
              <Pressable
                onPress={(e) => e.stopPropagation()}
                style={{
                  backgroundColor: colors.card,
                  borderRadius: 16,
                  padding: sizes.padding,
                  width: '100%',
                  maxWidth: 320,
                  shadowColor: '#000',
                  shadowOffset: {width: 0, height: 4},
                  shadowOpacity: 0.3,
                  shadowRadius: 8,
                  elevation: 8,
                }}>
                {/* Error Icon and Header */}
                <Block align="center" marginBottom={sizes.md}>
                  <View
                    style={{
                      width: 80,
                      height: 80,
                      borderRadius: 40,
                      backgroundColor: '#FFE5E5',
                      justifyContent: 'center',
                      alignItems: 'center',
                      marginBottom: sizes.l,
                    }}>
                    <Text style={{fontSize: 40, color: colors.danger}}>⚠</Text>
                  </View>
                  <Text h5 semibold color={colors.text}>
                    Error
                  </Text>
                </Block>

                {/* Error Message */}
                <Text
                  p
                  center
                  color={colors.gray}
                  size={13}
                  lineHeight={18}
                  marginTop={sizes.xl}>
                  {errorMessage}
                </Text>

                {/* Dismiss Button */}
                <Button
                  onPress={dismissError}
                  style={{
                    paddingVertical: sizes.sm,
                    backgroundColor: colors.danger,
                    borderRadius: 8,
                  }}>
                  <Text white semibold center size={14}>
                    OK
                  </Text>
                </Button>
              </Pressable>
            </Animated.View>
          </Pressable>
        </Modal>

        <Block scroll padding={sizes.padding} showsVerticalScrollIndicator={false} keyboardShouldPersistTaps="handled">

          <Block card marginBottom={sizes.sm} padding={sizes.padding}>
          <Text h5 semibold marginBottom={sizes.sm}>Submit New Request</Text>
          
          {/* Employee (Auto-populated, Read-only) */}
          <Text p marginBottom={sizes.xs}>
            <Text semibold style={{color: colors.danger}}>* </Text>
            Employee
          </Text>
          <Block
            paddingHorizontal={sizes.sm}
            paddingVertical={sizes.s}
            marginBottom={sizes.sm}
            style={{
              borderWidth: 1,
              borderColor: colors.gray,
              borderRadius: sizes.inputRadius,
              backgroundColor: '#f5f5f5',
            }}>
            <Text p semibold>{employeeDisplay || 'Loading...'}</Text>
          </Block>

          {/* Leave Type */}
          <Text p marginBottom={sizes.xs}>
            <Text semibold style={{color: colors.danger}}>* </Text>
            Leave Type
          </Text>
          <Pressable
            onPress={() => setShowLeaveTypePicker(true)}
            disabled={loadingLeaveTypes}
            style={{marginBottom: sizes.sm}}>
            <Block
              row
              align="center"
              justify="space-between"
              paddingHorizontal={sizes.sm}
              paddingVertical={sizes.s}
              style={{
                borderWidth: 1,
                borderColor: colors.gray,
                borderRadius: sizes.inputRadius,
                backgroundColor: '#f5f5f5',
              }}>
              <Text
                p
                color={leaveType ? colors.text : colors.gray}
              >
                {loadingLeaveTypes
                  ? 'Loading...'
                  : leaveType
                    ? (leaveTypes.find((lt) => lt.id === leaveType)?.name || 'Leave type')
                    : 'Select leave type'}
              </Text>
              {loadingLeaveTypes ? (
                <ActivityIndicator size="small" color={colors.icon} />
              ) : (
                <Ionicons name="chevron-down" size={20} color={colors.icon} />
              )}
            </Block>
          </Pressable>
          
          {/* Leave Balance Display */}
          {leaveType && (() => {
            const selected = leaveTypes.find(lt => lt.id === leaveType);
            if (!selected || selected.balance === null) return null;
            return (
              <Block
                padding={sizes.xs}
                marginBottom={sizes.sm}
                style={{
                  backgroundColor: '#2e9ce0',
                  borderRadius: 5,
                  alignSelf: 'flex-start', // Only as wide as content
                }}>
                <Text white size={12} semibold>
                  {`LB:${selected.balance}`}
                </Text>
              </Block>
            );
          })()}

          {/* Casual Leave (CL) Accrual / Balance Info */}
          {leaveType === 130 && (
            <Block
              card
              padding={sizes.sm}
              marginBottom={sizes.sm}
              style={{
                backgroundColor: '#FFFBEA',
                borderLeftWidth: 4,
                borderLeftColor: '#FFB300',
              }}>
              <Text p semibold marginBottom={sizes.xs} color="#BF360C">
                Casual Leave (CL) – Accrual Info
              </Text>
              <Text p size={12} color={colors.text}>
                Balance (ledger): {casualBalance !== null ? Number(casualBalance).toFixed(1) : '—'} days
              </Text>
              <Text p size={12} color={colors.text}>
                Consumed (initiated/pending/approved): {Number(casualYtdUsed).toFixed(1)} days
              </Text>
              <Text p size={12} color={colors.text}>
                Months elapsed: {startDate ? (startDate.getMonth() + 1) : (new Date().getMonth() + 1)}
              </Text>
              <Text p size={12} color={casualVestedAvailable !== null && casualVestedAvailable <= 0 ? colors.danger : colors.success}>
                Available to apply: {casualVestedAvailable !== null ? casualVestedAvailable : '—'} day(s)
              </Text>
              {casualVestedAvailable !== null && casualVestedAvailable <= 0 && (
                <Text p size={11} color={colors.danger} marginTop={sizes.xs}>
                  ⚠ No casual leave available – all accrued days consumed
                </Text>
              )}
            </Block>
          )}

          {/* Permission Monthly Usage Display */}
          {isPermissionType && (
            <Block
              card
              padding={sizes.sm}
              marginBottom={sizes.sm}
              style={{
                backgroundColor: '#FFF8E1',
                borderLeftWidth: 4,
                borderLeftColor: '#FFA726',
              }}>
              <Text p semibold marginBottom={sizes.xs} color="#F57C00">
                Monthly Permission Usage
              </Text>
              <Text p size={12} color={colors.text}>
                Requests: {permissionMonthlyUsage.requestCount}/2
              </Text>
              <Text p size={12} color={colors.text}>
                Hours Used: {permissionMonthlyUsage.totalHours.toFixed(1)}/3.0
              </Text>
              <Text p size={12} color={colors.success}>
                Remaining: {permissionMonthlyUsage.remainingHours.toFixed(1)} hours, {permissionMonthlyUsage.remainingRequests} requests
              </Text>
            </Block>
          )}

          {/* Leave Mode - Show for Leave and Permission, hide for OD */}
          {!isOdType && (
            <>
              <Text p marginBottom={sizes.xs}>
                <Text semibold style={{color: colors.danger}}>* </Text>
                Leave Mode
              </Text>
              <Pressable
                onPress={() => setShowLeaveModePicker(true)}
                style={{marginBottom: sizes.sm}}>
            <Block
              row
              align="center"
              justify="space-between"
              paddingHorizontal={sizes.sm}
              paddingVertical={sizes.s}
              style={{
                borderWidth: 1,
                borderColor: colors.gray,
                borderRadius: sizes.inputRadius,
                backgroundColor: '#f5f5f5',
              }}>
              <Text
                p
                color={leaveMode ? colors.text : colors.gray}
              >
                {leaveMode
                  ? (leaveModes.find((lm) => lm.id === leaveMode)?.name || 'Leave mode')
                  : 'Select leave mode'}
              </Text>
              <Ionicons name="chevron-down" size={20} color={colors.icon} />
            </Block>
          </Pressable>
            </>
          )}

          {/* Permission DateTime Fields */}
          {isPermissionType && (
            <>
              <Text p marginBottom={sizes.xs}>
                <Text semibold style={{color: colors.danger}}>* </Text>
                Start Date & Time
              </Text>
              <Pressable
                onPress={async () => {
                  // Ensure ineligible dates for the selected year are prefetched before opening picker
                  const yearToFetch = (startDateTime || new Date()).getFullYear();
                  if (employeeData && !fetchedIneligibleYears.current.has(yearToFetch)) {
                    await fetchIneligibleDatesForYear(yearToFetch);
                  }
                  setShowStartDateTimePicker(true);
                }}
                style={{marginBottom: sizes.sm}}>
                <Block
                  paddingHorizontal={sizes.sm}
                  paddingVertical={sizes.s}
                  style={{
                    borderWidth: 1,
                    borderColor: colors.gray,
                    borderRadius: sizes.inputRadius,
                    backgroundColor: '#f5f5f5',
                  }}>
                  <Text p color={startDateTime ? colors.text : colors.gray}>
                    {startDateTime ? formatDateTimeForDisplay(startDateTime) : 'Select start date & time'}
                  </Text>
                </Block>
              </Pressable>

              <Text p marginBottom={sizes.xs}>
                <Text semibold style={{color: colors.danger}}>* </Text>
                End Date & Time <Text style={{fontSize: 12, color: colors.gray}}>(Auto-calculated)</Text>
              </Text>
              <Block
                paddingHorizontal={sizes.sm}
                paddingVertical={sizes.s}
                marginBottom={sizes.sm}
                style={{
                  borderWidth: 1,
                  borderColor: !startDateTime ? colors.gray : colors.success,
                  borderRadius: sizes.inputRadius,
                  backgroundColor: !startDateTime ? '#e8e8e8' : '#f5f5f5',
                  opacity: !startDateTime ? 0.6 : 1,
                }}>
                <Text p color={endDateTime ? colors.text : colors.gray}>
                  {!startDateTime ? 'Select start date & time first' : (endDateTime ? formatDateTimeForDisplay(endDateTime) : 'Will be auto-calculated')}
                </Text>
              </Block>

              <Text p marginBottom={sizes.xs}>
                <Text semibold style={{color: colors.danger}}>* </Text>
                No of Hours
              </Text>
              <Block
                paddingHorizontal={sizes.sm}
                paddingVertical={sizes.s}
                marginBottom={sizes.sm}
                style={{
                  borderWidth: 1,
                  borderColor: colors.gray,
                  borderRadius: sizes.inputRadius,
                  backgroundColor: '#f5f5f5',
                }}>
                <Text p color={colors.text}>{noOfHrs || '0.00'}</Text>
              </Block>
            </>
          )}

          {/* OD DateTime Fields */}
          {isOdType && (
            <>
              <Text p marginBottom={sizes.xs}>
                <Text semibold style={{color: colors.danger}}>* </Text>
                OD Start Date & Time
              </Text>
              <Pressable
                onPress={async () => {
                  const yearToFetch = (odStartDate || new Date()).getFullYear();
                  if (employeeData && !fetchedIneligibleYears.current.has(yearToFetch)) {
                    await fetchIneligibleDatesForYear(yearToFetch);
                  }
                  setShowOdStartPicker(true);
                }}
                style={{marginBottom: sizes.sm}}>
                <Block
                  paddingHorizontal={sizes.sm}
                  paddingVertical={sizes.s}
                  style={{
                    borderWidth: 1,
                    borderColor: colors.gray,
                    borderRadius: sizes.inputRadius,
                    backgroundColor: '#f5f5f5',
                  }}>
                  <Text p color={odStartDate ? colors.text : colors.gray}>
                    {odStartDate ? formatDateTimeForDisplay(odStartDate) : 'Select OD start date & time'}
                  </Text>
                </Block>
              </Pressable> 

              <Text p marginBottom={sizes.xs}>
                <Text semibold style={{color: colors.danger}}>* </Text>
                OD End Date & Time
              </Text>
              <Pressable
                onPress={async () => {
                  const yearToFetch = (odEndDate || odStartDate || new Date()).getFullYear();
                  if (employeeData && !fetchedIneligibleYears.current.has(yearToFetch)) {
                    await fetchIneligibleDatesForYear(yearToFetch);
                  }
                  setShowOdEndPicker(true);
                }}
                style={{marginBottom: sizes.sm}}>
                <Block
                  paddingHorizontal={sizes.sm}
                  paddingVertical={sizes.s}
                  style={{
                    borderWidth: 1,
                    borderColor: colors.gray,
                    borderRadius: sizes.inputRadius,
                    backgroundColor: '#f5f5f5',
                  }}>
                  <Text p color={odEndDate ? colors.text : colors.gray}>
                    {odEndDate ? formatDateTimeForDisplay(odEndDate) : 'Select OD end date & time'}
                  </Text>
                </Block>
              </Pressable>

              <Text p marginBottom={sizes.xs}>
                <Text semibold style={{color: colors.danger}}>* </Text>
                OD Duration (Hours)
              </Text>
              <Block
                paddingHorizontal={sizes.sm}
                paddingVertical={sizes.s}
                marginBottom={sizes.sm}
                style={{
                  borderWidth: 1,
                  borderColor: colors.gray,
                  borderRadius: sizes.inputRadius,
                  backgroundColor: '#f5f5f5',
                }}>
                <Text p color={colors.text}>{odNoOfDays || '0.00'}</Text>
              </Block>
            </>
          )}

          {/* Regular Leave Date Fields */}
          {!isPermissionType && !isOdType && (
            <>
          {/* Start Date */}
          <Text p marginBottom={sizes.xs}>
            <Text semibold style={{color: colors.danger}}>* </Text>
            Start Date{shouldShowTime ? ' & Time' : ''}
          </Text>
          <Pressable
            onPress={async () => {
              const yearToFetch = (startDate || new Date()).getFullYear();
              if (employeeData && !fetchedIneligibleYears.current.has(yearToFetch)) {
                await fetchIneligibleDatesForYear(yearToFetch);
              }
              setShowStartDatePicker(true);
            }}
            style={{marginBottom: sizes.sm}}>
            <Block
              paddingHorizontal={sizes.sm}
              paddingVertical={sizes.s}
              style={{
                borderWidth: 1,
                borderColor: colors.gray,
                borderRadius: sizes.inputRadius,
                backgroundColor: '#f5f5f5',
              }}>
              <Text p color={startDate ? colors.text : colors.gray}>
                {startDate ? formatDateForDisplay(startDate) : 'Select start date'}
                {shouldShowTime && startDate ? ` ${startDate.toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'})}` : ''}
              </Text>
            </Block>
          </Pressable>

          {/* End Date */}
          <Text p marginBottom={sizes.xs}>
            <Text semibold style={{color: colors.danger}}>* </Text>
            End Date{shouldShowTime ? ' & Time' : ''}
          </Text>
          <Pressable
            onPress={() => {
              if (!startDate) {
                Alert.alert('Info', 'Please select Start Date first');
                return;
              }
              // For half-day leaves of specific types, end date is same as start date and cannot be changed
              if ((isLopType || isCompOffType || isCasualType || isEarnedType) && isHalfDayMode) {
                Alert.alert('Info', 'For half-day leaves, end date is same as start date and cannot be changed.');
                return;
              }
              setShowEndDatePicker(true);
            }}
            disabled={(isLopType || isCompOffType || isCasualType || isEarnedType) && isHalfDayMode}
            style={{marginBottom: sizes.sm}}>
            <Block
              paddingHorizontal={sizes.sm}
              paddingVertical={sizes.s}
              style={{
                borderWidth: 1,
                borderColor: !startDate ? colors.gray : colors.primary,
                borderRadius: sizes.inputRadius,
                backgroundColor: !startDate ? '#e8e8e8' : '#f5f5f5',
                opacity: !startDate ? 0.6 : 1,
              }}>
              <Text p color={((isLopType || isCompOffType || isCasualType || isEarnedType) && isHalfDayMode) ? colors.text : (endDate ? colors.text : colors.gray)}>
                {(isLopType || isCompOffType || isCasualType || isEarnedType) && isHalfDayMode
                  ? (startDate ? formatDateForDisplay(startDate) : 'Same as start date')
                  : (endDate ? formatDateForDisplay(endDate) : 'Select end date (select start date first)')}
                {shouldShowTime && !((isLopType || isCompOffType || isCasualType || isEarnedType) && isHalfDayMode) && endDate ? ` ${endDate.toLocaleTimeString([], {hour: '2-digit', minute: '2-digit'})}` : ''}
              </Text>
            </Block>
          </Pressable> 

          {/* Half Day Session */}
          {isHalfDayMode && (
            <>
              <Text p marginBottom={sizes.xs}>
                <Text semibold style={{color: colors.danger}}>* </Text>
                Session
              </Text>
              <Pressable
                onPress={() => setShowSessionPicker(true)}
                style={{marginBottom: sizes.sm}}>
                <Block
                  row
                  align="center"
                  justify="space-between"
                  paddingHorizontal={sizes.sm}
                  paddingVertical={sizes.s}
                  style={{
                    borderWidth: 1,
                    borderColor: colors.gray,
                    borderRadius: sizes.inputRadius,
                    backgroundColor: '#f5f5f5',
                  }}>
                  <Text p color={session ? colors.text : colors.gray}>
                    {session || 'Select session'}
                  </Text>
                  <Ionicons name="chevron-down" size={20} color={colors.icon} />
                </Block>
              </Pressable>
            </>
          )}

          {/* No of days - Only for regular leave */}
              <Text p marginBottom={sizes.xs}>
                <Text semibold style={{color: colors.danger}}>* </Text>
                No of days
              </Text>
              <Input
                value={noOfDays}
                onChangeText={setNoOfDays}
                keyboardType="decimal-pad"
                placeholder="Enter number of days"
                disabled={isLopType || isCompOffType || isCasualType || isEarnedType}
                style={{marginBottom: sizes.sm}}
              /> 
            </>
          )}

          {/* Reason (Text) */}
          <Text p marginBottom={sizes.xs}>
            <Text semibold style={{color: colors.danger}}>* </Text>
            Reason
          </Text>
          <Input
            value={reason}
            onChangeText={setReason}
            placeholder="Enter reason for leave"
            multiline
            numberOfLines={3}
            style={{marginBottom: sizes.sm, minHeight: 60, textAlignVertical: 'top'}}
          />

          {/* Status (Select) */}
          <Text p marginBottom={sizes.xs}>
            <Text semibold style={{color: colors.danger}}>* </Text>
            Status
          </Text>
          <Pressable
            disabled
            style={{marginBottom: sizes.sm}}>
            <Block
              row
              align="center"
              justify="space-between"
              paddingHorizontal={sizes.sm}
              paddingVertical={sizes.s}
              style={{
                borderWidth: 1,
                borderColor: colors.gray,
                borderRadius: sizes.inputRadius,
                backgroundColor: '#f5f5f5',
              }}>
              <Text p color={colors.text}>Initiated</Text>
              <Ionicons name="chevron-down" size={20} color={colors.icon} />
            </Block>
          </Pressable>

          {/* Approver (Auto-populated from Reporting Manager) */}
          <Text p marginBottom={sizes.xs}>
            <Text semibold style={{color: colors.danger}}>* </Text>
            Approver
          </Text>
          <Block
            paddingHorizontal={sizes.sm}
            paddingVertical={sizes.s}
            style={{
              borderWidth: 1,
              borderColor: colors.gray,
              borderRadius: sizes.inputRadius,
              backgroundColor: '#f5f5f5',
              marginBottom: sizes.sm,
            }}>
            <Text p color={colors.text}>
              {approverDisplay || 'Loading approver...'}
            </Text>
          </Block>

          {/* Submit Button */}
          <Button
            gradient={gradients.primary}
            onPress={handleSubmit}
            disabled={loading || (leaveType === 130 && casualVestedAvailable !== null && casualVestedAvailable <= 0)}
            marginTop={sizes.s}
            marginBottom={sizes.xl}>
            {loading ? (
              <ActivityIndicator color="#FFFFFF" />
            ) : (
              <Text white bold>Submit</Text>
            )}
          </Button>
        </Block>
        {/* Extra padding for bottom navigation */}
        <View style={{height: 40}} />
      </Block>
      </KeyboardAvoidingView>

      {/* Permission Start DateTime Picker */}
      {showStartDateTimePicker && startDateTimeMode === 'date' && (
        <DateTimePicker
          value={startDateTime || new Date()}
          mode="date"
          display={Platform.OS === 'ios' ? 'spinner' : 'default'}
          minimumDate={new Date(new Date().setDate(new Date().getDate() - 3))}
          onChange={async (event, selectedDate) => {
            if (event.type === 'dismissed') {
              setShowStartDateTimePicker(false);
              setStartDateTimeMode('date');
            } else if (selectedDate) {
              const selYear = selectedDate.getFullYear();
              if (!fetchedIneligibleYears.current.has(selYear)) await fetchIneligibleDatesForYear(selYear);
              if (isDateIneligible(selectedDate)) {
                const key = formatDateYMD(selectedDate);
                const info = ineligibleDetails[key];
                const reason = info?.reasons?.join(', ') || 'Not eligible for leave';
                displayError(`Selected date ${key} is not eligible: ${reason}`);
                setShowStartDateTimePicker(false);
                setStartDateTimeMode('date');
                return;
              }

              setStartDateTime(selectedDate);
              if (Platform.OS === 'ios') {
                setStartDateTimeMode('time');
              } else {
                // On Android, show time picker next
                setStartDateTimeMode('time');
              }
            }
          }}
        />
      )}

      {/* Permission Start Time Picker (for both platforms after date selection) */}
      {showStartDateTimePicker && startDateTimeMode === 'time' && (
        <DateTimePicker
          value={startDateTime || new Date()}
          mode="time"
          display={Platform.OS === 'ios' ? 'spinner' : 'default'}
          is24Hour={true}
          onChange={(event, selectedDate) => {
            if (event.type === 'dismissed') {
              setShowStartDateTimePicker(false);
              setStartDateTimeMode('date');
            } else if (selectedDate) {
              setStartDateTime(selectedDate);
              setShowStartDateTimePicker(false);
              setStartDateTimeMode('date');
            }
          }}
        />
      )}

      {/* Permission End DateTime Picker - NOT USED (Auto-calculated) */}
      {/* Removed: End Date & Time is automatically calculated from Start Date & Time + Mode */}

      {/* OD Start Date Picker */}
      {showOdStartPicker && odStartDateMode === 'date' && (
        <DateTimePicker
          value={odStartDate || new Date()}
          mode="date"
          display={Platform.OS === 'ios' ? 'spinner' : 'default'}
          minimumDate={new Date(new Date().setDate(new Date().getDate() - 3))}
          onChange={async (event, selectedDate) => {
            if (event.type === 'dismissed') {
              setShowOdStartPicker(false);
              setOdStartDateMode('date');
            } else if (selectedDate) {
              const selYear = selectedDate.getFullYear();
              if (!fetchedIneligibleYears.current.has(selYear)) await fetchIneligibleDatesForYear(selYear);
              if (isDateIneligible(selectedDate)) {
                const key = formatDateYMD(selectedDate);
                const info = ineligibleDetails[key];
                const reason = info?.reasons?.join(', ') || 'Not eligible for leave';
                displayError(`Selected OD start date ${key} is not eligible: ${reason}`);
                setShowOdStartPicker(false);
                setOdStartDateMode('date');
                return;
              }

              setOdStartDate(selectedDate);
              if (Platform.OS === 'ios') {
                setOdStartDateMode('time');
              } else {
                // On Android, show time picker next
                setOdStartDateMode('time');
              }
            }
          }}
        />
      )}

      {/* OD Start Time Picker (for both platforms after date selection) */}
      {showOdStartPicker && odStartDateMode === 'time' && (
        <DateTimePicker
          value={odStartDate || new Date()}
          mode="time"
          display={Platform.OS === 'ios' ? 'spinner' : 'default'}
          is24Hour={true}
          onChange={(event, selectedDate) => {
            if (event.type === 'dismissed') {
              setShowOdStartPicker(false);
              setOdStartDateMode('date');
            } else if (selectedDate) {
              setOdStartDate(selectedDate);
              setShowOdStartPicker(false);
              setOdStartDateMode('date');
            }
          }}
        />
      )}

      {/* OD End Date Picker */}
      {showOdEndPicker && odEndDateMode === 'date' && (
        <DateTimePicker
          value={odEndDate || new Date()}
          mode="date"
          display={Platform.OS === 'ios' ? 'spinner' : 'default'}
          minimumDate={new Date(new Date().setDate(new Date().getDate() - 3))}
          onChange={async (event, selectedDate) => {
            if (event.type === 'dismissed') {
              setShowOdEndPicker(false);
              setOdEndDateMode('date');
            } else if (selectedDate) {
              // If a start date exists, ensure the selected end date is not before start date (day precision)
              if (odStartDate) {
                const startDay = new Date(odStartDate);
                startDay.setHours(0,0,0,0);
                const selDay = new Date(selectedDate);
                selDay.setHours(0,0,0,0);
                if (selDay.getTime() < startDay.getTime()) {
                  // Reject and inform the user
                  displayError('OD end date cannot be before start date');
                  setShowOdEndPicker(false);
                  setOdEndDateMode('date');
                  return;
                }
              }

              const selYear = selectedDate.getFullYear();
              if (!fetchedIneligibleYears.current.has(selYear)) await fetchIneligibleDatesForYear(selYear);

              const bad = odStartDate ? isRangeContainsIneligible(odStartDate, selectedDate) : isDateIneligible(selectedDate) ? formatDateYMD(selectedDate) : null;
              if (bad) {
                const info = ineligibleDetails[bad];
                const reason = info?.reasons?.join(', ') || 'Not eligible for leave';
                displayError(`Selected OD range contains ineligible date ${bad}: ${reason}`);
                setShowOdEndPicker(false);
                setOdEndDateMode('date');
                return;
              }

              setOdEndDate(selectedDate);
              if (Platform.OS === 'ios') {
                setOdEndDateMode('time');
              } else {
                // On Android, show time picker next
                setOdEndDateMode('time');
              }
            }
          }}
        />
      )} 

      {/* OD End Time Picker (for both platforms after date selection) */}
      {showOdEndPicker && odEndDateMode === 'time' && (
        <DateTimePicker
          value={odEndDate || new Date()}
          mode="time"
          display={Platform.OS === 'ios' ? 'spinner' : 'default'}
          is24Hour={true}
          onChange={(event, selectedDate) => {
            if (event.type === 'dismissed') {
              setShowOdEndPicker(false);
              setOdEndDateMode('date');
            } else if (selectedDate) {
              // Combine selected time with previously chosen end date (date part)
              const combined = odEndDate ? new Date(odEndDate) : new Date();
              combined.setHours(selectedDate.getHours(), selectedDate.getMinutes(), selectedDate.getSeconds ? selectedDate.getSeconds() : 0, 0);

              // If start exists, ensure combined end datetime is after start datetime
              if (odStartDate && combined.getTime() < odStartDate.getTime()) {
                displayError('OD end date & time cannot be before start date & time');
                setShowOdEndPicker(false);
                setOdEndDateMode('date');
                return;
              }

              setOdEndDate(combined);
              setShowOdEndPicker(false);
              setOdEndDateMode('date');
            }
          }}
        />
      )} 

      {/* Session Picker Modal (Half Day) */}
      <Modal
        visible={showSessionPicker}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowSessionPicker(false)}>
        <Pressable
          style={{
            flex: 1,
            backgroundColor: 'rgba(0, 0, 0, 0.5)',
            justifyContent: 'center',
            alignItems: 'center',
          }}
          onPress={() => setShowSessionPicker(false)}>
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={{
              backgroundColor: colors.card,
              borderRadius: sizes.cardRadius,
              width: '85%',
              padding: sizes.padding,
            }}>
            <Text h5 semibold marginBottom={sizes.sm} color="#000">Select Session</Text>
            <ScrollView style={{maxHeight: 200}}>
              {['Morning', 'Afternoon'].map((sess) => (
                <Pressable
                  key={sess}
                  style={({pressed}) => [{
                    paddingVertical: 12,
                    borderBottomWidth: 1,
                    borderBottomColor: colors.gray,
                    opacity: pressed ? 0.6 : 1
                  }]}
                  onPress={() => {
                    setSession(sess);
                    setShowSessionPicker(false);
                  }}
                >
                  <Text p color={colors.text}>{sess}</Text>
                </Pressable>
              ))}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Leave Start Date Picker */}
      {showStartDatePicker && (
        <DateTimePicker
          value={startDate || new Date()}
          mode={startDatePickerMode}
          display={Platform.OS === 'ios' ? 'spinner' : 'default'}
          is24Hour={true}
          minimumDate={new Date(new Date().setDate(new Date().getDate() - 3))}
          onChange={async (event, selectedDate) => {
            if (event.type === 'dismissed') {
              setShowStartDatePicker(false);
            } else if (selectedDate) {
              const selYear = selectedDate.getFullYear();
              if (!fetchedIneligibleYears.current.has(selYear)) await fetchIneligibleDatesForYear(selYear);
              if (isDateIneligible(selectedDate)) {
                const key = formatDateYMD(selectedDate);
                const info = ineligibleDetails[key];
                const reason = info?.reasons?.join(', ') || 'Not eligible for leave';
                displayError(`Selected start date ${key} is not eligible: ${reason}`);
                setShowStartDatePicker(false);
                return;
              }

              setStartDate(selectedDate);
              if (Platform.OS === 'android' || startDatePickerMode === 'time' || !shouldShowTime) {
                setShowStartDatePicker(false);
              } else if (Platform.OS === 'ios' && startDatePickerMode === 'date' && shouldShowTime) {
                setStartDatePickerMode('time');
              }
            }
          }}
        />
      )}

      {/* Leave End Date Picker */}
      {showEndDatePicker && (
        <DateTimePicker
          value={endDate || startDate || new Date()}
          mode={endDatePickerMode}
          display={Platform.OS === 'ios' ? 'spinner' : 'default'}
          is24Hour={true}
          minimumDate={startDate || new Date()}
          onChange={async (event, selectedDate) => {
            if (event.type === 'dismissed') {
              setShowEndDatePicker(false);
            } else if (selectedDate) {
              // Validate: End date cannot be before start date
              if (startDate && selectedDate < startDate) {
                Alert.alert('Invalid Date', 'End date cannot be before start date');
                setShowEndDatePicker(false);
                return;
              }
              // For half-day leaves of specific types, end date must be same day as start date
              if ((isLopType || isCompOffType || isCasualType || isEarnedType) && isHalfDayMode && startDate) {
                const startDay = new Date(startDate);
                startDay.setHours(0,0,0,0);
                const selDay = new Date(selectedDate);
                selDay.setHours(0,0,0,0);
                if (selDay.getTime() !== startDay.getTime()) {
                  Alert.alert('Invalid Date', 'For half-day leaves, end date must be same as start date');
                  setShowEndDatePicker(false);
                  return;
                }
              }

              const selYear = selectedDate.getFullYear();
              if (!fetchedIneligibleYears.current.has(selYear)) await fetchIneligibleDatesForYear(selYear);

              const bad = startDate ? isRangeContainsIneligible(startDate, selectedDate) : isDateIneligible(selectedDate) ? formatDateYMD(selectedDate) : null;
              if (bad) {
                const info = ineligibleDetails[bad];
                const reason = info?.reasons?.join(', ') || 'Not eligible for leave';
                displayError(`Selected range contains ineligible date ${bad}: ${reason}`);
                setShowEndDatePicker(false);
                return;
              }

              setEndDate(selectedDate);
              if (Platform.OS === 'android' || endDatePickerMode === 'time' || !shouldShowTime) {
                setShowEndDatePicker(false);
              } else if (Platform.OS === 'ios' && endDatePickerMode === 'date' && shouldShowTime) {
                setEndDatePickerMode('time');
              }
            }
          }}
        />
      )}

      {/* Leave Type Picker Modal */}
      <Modal
        visible={showLeaveTypePicker}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowLeaveTypePicker(false)}>
        <Pressable
          style={{
            flex: 1,
            backgroundColor: 'rgba(0, 0, 0, 0.5)',
            justifyContent: 'center',
            alignItems: 'center',
          }}
          onPress={() => setShowLeaveTypePicker(false)}>
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={{
              backgroundColor: colors.card,
              borderRadius: sizes.cardRadius,
              width: '85%',
              maxHeight: '70%',
              padding: sizes.padding,
            }}>
            <Text h5 semibold marginBottom={sizes.sm} color="#000">Select Leave Type</Text>
            <ScrollView style={{maxHeight: 400}}>
              {leaveTypes.length === 0 && (
                <Text p color={colors.gray}>No leave types available</Text>
              )}
              {leaveTypes.map((lt) => (
                <Pressable
                  key={lt.id}
                  style={({pressed}) => [{
                    paddingVertical: 12,
                    borderBottomWidth: 1,
                    borderBottomColor: colors.gray,
                    opacity: pressed ? 0.6 : 1
                  }]}
                  onPress={() => {
                    console.log('Selected leave type:', lt);
                    setLeaveType(lt.id);
                    setShowLeaveTypePicker(false);
                  }}
                >
                  <Text p color={colors.text}>{lt.name} {lt.balance !== null ? `(Balance: ${lt.balance})` : ''}</Text>
                </Pressable>
              ))}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>

      {/* Leave Mode Picker Modal */}
      <Modal
        visible={showLeaveModePicker}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowLeaveModePicker(false)}>
        <Pressable
          style={{
            flex: 1,
            backgroundColor: 'rgba(0, 0, 0, 0.5)',
            justifyContent: 'center',
            alignItems: 'center',
          }}
          onPress={() => setShowLeaveModePicker(false)}>
          <Pressable
            onPress={(e) => e.stopPropagation()}
            style={{
              backgroundColor: colors.card,
              borderRadius: sizes.cardRadius,
              width: '85%',
              padding: sizes.padding,
            }}>
            <Text h5 semibold marginBottom={sizes.sm} color="#000">Select Leave Mode</Text>
            <ScrollView style={{maxHeight: 400}}>
              {leaveModes.length === 0 && (
                <Text p color={colors.gray}>No leave modes available</Text>
              )}
              {leaveModes
                .filter((lm) => {
                  // Filter leave modes based on selected leave type
                  // Logic from form.blade.php:
                  // Leave types 131, 130, 276, 277 → Show 134 (HALF DAY), 135 (FULL DAY)
                  // Leave type 132 (EL) → Show only 135 (FULL DAY)
                  // Leave type 133 (OD) → Show 134, 135 (but 134 triggers OD mode)
                  // Leave type 265 (Permission) → Show 286 (ONE HOUR), 287 (ONE AND HALF HOUR)
                  // Others → Show 286, 287
                  
                  if (leaveType && [131, 130, 276, 277].includes(leaveType)) {
                    // CL, SL, ML, Comp-Off → Half Day / Full Day
                    return lm.id === 134 || lm.id === 135;
                  } else if (leaveType === 132) {
                    // EL → Only Full Day
                    return lm.id === 135;
                  } else if (leaveType === 133) {
                    // OD → Half Day / Full Day
                    return lm.id === 134 || lm.id === 135;
                  } else if (leaveType === 265) {
                    // Permission → One Hour / One and Half Hour
                    return lm.id === 286 || lm.id === 287;
                  } else {
                    // Default: hourly modes
                    return lm.id === 286 || lm.id === 287;
                  }
                })
                .map((lm) => (
                <Pressable
                  key={lm.id}
                  style={({pressed}) => [{
                    paddingVertical: 12,
                    borderBottomWidth: 1,
                    borderBottomColor: colors.gray,
                    opacity: pressed ? 0.6 : 1
                  }]}
                  onPress={() => {
                    setLeaveMode(lm.id);
                    setShowLeaveModePicker(false);
                  }}
                >
                  <Text p color={colors.text}>{lm.name}</Text>
                </Pressable>
              ))}
            </ScrollView>
          </Pressable>
        </Pressable>
      </Modal>
    </Block>
  );
};

export default LeaveRequest;
