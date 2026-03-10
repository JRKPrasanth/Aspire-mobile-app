import React, {useState, useEffect} from 'react';
import {
  TouchableOpacity,
  Modal,
  ActivityIndicator,
  Alert,
  TextInput,
  ScrollView,
  Platform,
} from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import {useTheme, useTranslation} from '../hooks';
import {Block, Button, Text} from '../components';
import ApiService from '../services/api';
import {useSafeAreaInsets} from 'react-native-safe-area-context';

interface LeaveMode {
  id: number;
  name: string;
}

interface Approver {
  id: number;
  name: string;
  employee_number: string;
}

interface ExistingPermission {
  leave_id: number;
  start_date: string;
  end_date: string;
  no_of_hrs: string;
  leave_status: string;
}

const Permission = ({route}: any) => {
  const {employeeId} = route?.params || {};
  const {colors, sizes, gradients} = useTheme();
  const {t} = useTranslation();
  const insets = useSafeAreaInsets();

  // State
  const [leaveModes, setLeaveModes] = useState<LeaveMode[]>([]);
  const [approver, setApprover] = useState<Approver | null>(null);
  const [selectedMode, setSelectedMode] = useState<number | null>(null);
  const [reason, setReason] = useState('');
  const [startDateTime, setStartDateTime] = useState(new Date());
  const [endDateTime, setEndDateTime] = useState(new Date());
  const [showStartPicker, setShowStartPicker] = useState(false);
  const [showEndPicker, setShowEndPicker] = useState(false);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [showModeModal, setShowModeModal] = useState(false);

  // Monthly usage tracking
  const [monthlyUsage, setMonthlyUsage] = useState({
    requestCount: 0,
    totalHours: 0,
    remainingHours: 3.0,
    remainingRequests: 2,
  });

  const MONTHLY_HOUR_LIMIT = 3.0; // 3 hours per month
  const MONTHLY_REQUEST_LIMIT = 2; // 2 requests per month

  useEffect(() => {
    initializeForm();
  }, []);

  const initializeForm = async () => {
    try {
      setLoading(true);
      await Promise.all([
        fetchLeaveModes(),
        fetchApprover(),
        checkMonthlyUsage(),
      ]);
    } catch (error: any) {
      console.error('Error initializing form:', error);
      Alert.alert('Error', 'Failed to load form data');
    } finally {
      setLoading(false);
    }
  };

  // Fetch available leave modes (1 hour, 2 hour, 1.30 hour, etc.)
  const fetchLeaveModes = async () => {
    try {
      const response: any = await ApiService.get('/leave-modes');
      console.log('Leave modes response:', response);
      
      if (response.status && response.leave_modes) {
        setLeaveModes(response.leave_modes);
      }
    } catch (error: any) {
      console.error('Error fetching leave modes:', error);
    }
  };

  // Fetch employee's approver (reporting manager)
  const fetchApprover = async () => {
    try {
      const response: any = await ApiService.get(`/leave/approver?employee_id=${employeeId}`);
      console.log('Approver response:', response);
      
      if (response.status && response.approver) {
        setApprover(response.approver);
      } else {
        Alert.alert('Error', response.message || 'No reporting manager found');
      }
    } catch (error: any) {
      console.error('Error fetching approver:', error);
      Alert.alert('Error', 'Failed to fetch approver details');
    }
  };

  // Check current month's permission usage
  const checkMonthlyUsage = async () => {
    try {
      const currentMonth = new Date().toISOString().slice(0, 7); // "2025-12"
      
      const response: any = await ApiService.get(
        `/employee/${employeeId}/initiated-leaves-month?month=${currentMonth}&leave_types=265`
      );
      
      console.log('Monthly usage response:', response);
      
      if (response.success && response.leaves) {
        const permissions: ExistingPermission[] = response.leaves;
        
        // Calculate total hours used (convert "1.00", "1.30" to decimal hours)
        const totalHours = permissions.reduce((sum, perm) => {
          const hours = parseHours(perm.no_of_hrs);
          return sum + hours;
        }, 0);
        
        const requestCount = permissions.length;
        
        setMonthlyUsage({
          requestCount: requestCount,
          totalHours: totalHours,
          remainingHours: Math.max(0, MONTHLY_HOUR_LIMIT - totalHours),
          remainingRequests: Math.max(0, MONTHLY_REQUEST_LIMIT - requestCount),
        });
        
        console.log('Monthly Usage:', {
          requestCount,
          totalHours,
          remainingHours: MONTHLY_HOUR_LIMIT - totalHours,
          remainingRequests: MONTHLY_REQUEST_LIMIT - requestCount,
        });
      }
    } catch (error: any) {
      console.error('Error checking monthly usage:', error);
    }
  };

  // Convert "1.00", "1.30", "2.00" to decimal hours (1.0, 1.5, 2.0)
  const parseHours = (hoursStr: string): number => {
    if (!hoursStr) return 0;
    
    // Format can be "1.00" or "1.30" where .30 means 30 minutes (0.5 hours)
    const parts = hoursStr.split('.');
    const hours = parseInt(parts[0]) || 0;
    const minutes = parseInt(parts[1]) || 0;
    
    // Convert minutes to decimal (30 minutes = 0.5 hours)
    const decimalHours = hours + (minutes / 60);
    
    return decimalHours;
  };

  // Convert leave mode name to hours (e.g., "1 HOUR" -> 1.0, "1.30 HOUR" -> 1.5)
  const getModeHours = (modeName: string): number => {
    // Extract number from "1 HOUR", "2 HOUR", "1.30 HOUR"
    const match = modeName.match(/^([\d.]+)/);
    if (match) {
      return parseHours(match[1]);
    }
    return 0;
  };

  // Format hours for API (1.5 -> "1.30", 2.0 -> "2.00")
  const formatHoursForAPI = (decimalHours: number): string => {
    const hours = Math.floor(decimalHours);
    const minutes = Math.round((decimalHours - hours) * 60);
    return `${hours}.${minutes.toString().padStart(2, '0')}`;
  };

  // Validate permission request before submission
  const validatePermission = (): boolean => {
    // Check if mode is selected
    if (!selectedMode) {
      Alert.alert('Validation Error', 'Please select permission duration');
      return false;
    }

    // Check if reason is provided
    if (!reason.trim()) {
      Alert.alert('Validation Error', 'Please provide a reason for permission');
      return false;
    }

    // Get selected mode hours
    const selectedModeData = leaveModes.find(m => m.id === selectedMode);
    if (!selectedModeData) {
      Alert.alert('Error', 'Invalid leave mode selected');
      return false;
    }

    const requestedHours = getModeHours(selectedModeData.name);

    // Check request count limit
    if (monthlyUsage.requestCount >= MONTHLY_REQUEST_LIMIT) {
      Alert.alert(
        'Monthly Limit Reached',
        `You have already submitted ${monthlyUsage.requestCount} permission requests this month.\n\nMaximum allowed: ${MONTHLY_REQUEST_LIMIT} requests per month.`
      );
      return false;
    }

    // Check total hours limit
    const newTotal = monthlyUsage.totalHours + requestedHours;
    if (newTotal > MONTHLY_HOUR_LIMIT) {
      const remaining = monthlyUsage.remainingHours;
      Alert.alert(
        'Monthly Hour Limit Exceeded',
        `You have used ${monthlyUsage.totalHours.toFixed(1)} hours this month.\n\n` +
        `This request (${requestedHours.toFixed(1)} hours) would exceed the monthly limit of ${MONTHLY_HOUR_LIMIT} hours.\n\n` +
        `Remaining: ${remaining.toFixed(1)} hours`
      );
      return false;
    }

    // Check if approver is set
    if (!approver) {
      Alert.alert('Error', 'No reporting manager found. Please contact HR.');
      return false;
    }

    return true;
  };

  // Submit permission request
  const submitPermission = async () => {
    if (!validatePermission()) {
      return;
    }

    const selectedModeData = leaveModes.find(m => m.id === selectedMode);
    if (!selectedModeData) return;

    const requestedHours = getModeHours(selectedModeData.name);
    const formattedHours = formatHoursForAPI(requestedHours);

    // Format dates for API
    const startDate = startDateTime.toISOString().slice(0, 10);
    const endDate = endDateTime.toISOString().slice(0, 10);
    const startDateTimeStr = startDateTime.toISOString().slice(0, 19).replace('T', ' ');
    const endDateTimeStr = endDateTime.toISOString().slice(0, 19).replace('T', ' ');

    const payload = {
      employee_id: employeeId,
      leave_type_id: 265, // Permission type ID
      leave_mode_id: selectedMode,
      start_date: startDate,
      end_date: endDate,
      start_date_time: startDateTimeStr,
      end_date_time: endDateTimeStr,
      no_of_days: 0,
      no_of_hrs: formattedHours,
      reason: reason.trim(),
      approver_id: approver?.id,
      leave_status: 'INITIATED',
    };

    console.log('Submitting permission payload:', payload);

    Alert.alert(
      'Confirm Permission Request',
      `Duration: ${selectedModeData.name}\n` +
      `Date: ${startDate}\n` +
      `Time: ${startDateTime.toLocaleTimeString()} - ${endDateTime.toLocaleTimeString()}\n\n` +
      `Monthly Usage After This Request:\n` +
      `• Requests: ${monthlyUsage.requestCount + 1}/${MONTHLY_REQUEST_LIMIT}\n` +
      `• Hours: ${(monthlyUsage.totalHours + requestedHours).toFixed(1)}/${MONTHLY_HOUR_LIMIT}\n\n` +
      `Submit this permission request?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Submit',
          onPress: async () => {
            try {
              setSubmitting(true);
              const response: any = await ApiService.post('/leave_request', payload);
              
              console.log('Submit response:', response);

              if (response.status || response.success) {
                Alert.alert(
                  'Success',
                  `Permission request submitted successfully!\n\n` +
                  `Remaining this month:\n` +
                  `• Requests: ${monthlyUsage.remainingRequests - 1}\n` +
                  `• Hours: ${(monthlyUsage.remainingHours - requestedHours).toFixed(1)}`,
                  [
                    {
                      text: 'OK',
                      onPress: () => {
                        // Reset form or navigate back
                        resetForm();
                      }
                    }
                  ]
                );
              } else {
                // Handle specific error codes
                if (response.code === 'MONTHLY_LIMIT_EXCEEDED') {
                  Alert.alert(
                    'Monthly Limit Exceeded',
                    response.message || 'Monthly permission limit reached'
                  );
                } else if (response.code === 'ATTENDANCE_EXISTS') {
                  Alert.alert(
                    'Error',
                    'Cannot apply permission because attendance already exists for this date.'
                  );
                } else {
                  Alert.alert('Error', response.message || 'Failed to submit permission request');
                }
              }
            } catch (error: any) {
              console.error('Submit error:', error);
              Alert.alert('Error', 'Network error occurred. Please try again.');
            } finally {
              setSubmitting(false);
            }
          }
        }
      ]
    );
  };

  const resetForm = () => {
    setSelectedMode(null);
    setReason('');
    setStartDateTime(new Date());
    setEndDateTime(new Date());
    checkMonthlyUsage(); // Refresh usage
  };

  const onStartDateTimeChange = (event: any, selectedDate?: Date) => {
    setShowStartPicker(false);
    if (selectedDate) {
      setStartDateTime(selectedDate);
      // Auto-update end time based on selected mode
      if (selectedMode) {
        const mode = leaveModes.find(m => m.id === selectedMode);
        if (mode) {
          const hours = getModeHours(mode.name);
          const endDate = new Date(selectedDate.getTime() + hours * 60 * 60 * 1000);
          setEndDateTime(endDate);
        }
      }
    }
  };

  const onEndDateTimeChange = (event: any, selectedDate?: Date) => {
    setShowEndPicker(false);
    if (selectedDate) {
      setEndDateTime(selectedDate);
    }
  };

  if (loading) {
    return (
      <Block safe center>
        <ActivityIndicator size="large" color={colors.primary} />
        <Text p marginTop={sizes.sm}>Loading permission form...</Text>
      </Block>
    );
  }

  return (
    <Block safe>
      <Block scroll padding={sizes.padding} paddingBottom={insets.bottom + sizes.padding} showsVerticalScrollIndicator={false}>
        <Text h5 marginBottom={sizes.s}>Permission Request</Text>

        {/* Monthly Usage Summary */}
        <Block
          card
          padding={sizes.sm}
          marginBottom={sizes.sm}
          style={{
            backgroundColor: monthlyUsage.remainingHours > 0 ? '#e7f3ff' : '#fff3cd',
            borderLeftWidth: 4,
            borderLeftColor: monthlyUsage.remainingHours > 0 ? '#0066cc' : '#ffc107',
          }}>
          <Text p semibold size={12} marginBottom={4}>
            Monthly Usage (Current Month)
          </Text>
          <Text p size={11} color="#333">
            📋 Requests: {monthlyUsage.requestCount}/{MONTHLY_REQUEST_LIMIT} used
          </Text>
          <Text p size={11} color="#333">
            ⏱️ Hours: {monthlyUsage.totalHours.toFixed(1)}/{MONTHLY_HOUR_LIMIT} used
          </Text>
          <Text p size={11} semibold color={monthlyUsage.remainingHours > 0 ? '#0066cc' : '#856404'} marginTop={4}>
            ✅ Remaining: {monthlyUsage.remainingHours.toFixed(1)} hours, {monthlyUsage.remainingRequests} requests
          </Text>
        </Block>

        {/* Approver Info */}
        {approver && (
          <Block card padding={sizes.sm} marginBottom={sizes.sm}>
            <Text p semibold size={12} marginBottom={4}>Approver</Text>
            <Text p size={11} color="#666">
              {approver.name} ({approver.employee_number})
            </Text>
          </Block>
        )}

        {/* Permission Duration */}
        <Block marginBottom={sizes.sm}>
          <Text p semibold marginBottom={sizes.xs}>Permission Duration *</Text>
          <TouchableOpacity
            onPress={() => setShowModeModal(true)}
            style={{
              borderWidth: 1,
              borderColor: colors.gray,
              borderRadius: sizes.inputRadius,
              padding: sizes.sm,
              backgroundColor: '#fff',
            }}>
            <Text p color={selectedMode ? '#000' : '#999'}>
              {selectedMode
                ? leaveModes.find(m => m.id === selectedMode)?.name
                : 'Select duration'}
            </Text>
          </TouchableOpacity>
        </Block>

        {/* Start Date & Time */}
        <Block marginBottom={sizes.sm}>
          <Text p semibold marginBottom={sizes.xs}>Start Date & Time *</Text>
          <TouchableOpacity
            onPress={() => setShowStartPicker(true)}
            style={{
              borderWidth: 1,
              borderColor: colors.gray,
              borderRadius: sizes.inputRadius,
              padding: sizes.sm,
              backgroundColor: '#fff',
            }}>
            <Text p color="#000">
              {startDateTime.toLocaleString()}
            </Text>
          </TouchableOpacity>
        </Block>

        {showStartPicker && (
          <DateTimePicker
            value={startDateTime}
            mode="datetime"
            display="default"
            onChange={onStartDateTimeChange}
          />
        )}

        {/* End Date & Time */}
        <Block marginBottom={sizes.sm}>
          <Text p semibold marginBottom={sizes.xs}>End Date & Time *</Text>
          <TouchableOpacity
            onPress={() => setShowEndPicker(true)}
            style={{
              borderWidth: 1,
              borderColor: colors.gray,
              borderRadius: sizes.inputRadius,
              padding: sizes.sm,
              backgroundColor: '#fff',
            }}>
            <Text p color="#000">
              {endDateTime.toLocaleString()}
            </Text>
          </TouchableOpacity>
        </Block>

        {showEndPicker && (
          <DateTimePicker
            value={endDateTime}
            mode="datetime"
            display="default"
            onChange={onEndDateTimeChange}
          />
        )}

        {/* Reason */}
        <Block marginBottom={sizes.sm}>
          <Text p semibold marginBottom={sizes.xs}>Reason *</Text>
          <TextInput
            value={reason}
            onChangeText={setReason}
            placeholder="Enter reason for permission..."
            multiline
            numberOfLines={4}
            style={{
              borderWidth: 1,
              borderColor: colors.gray,
              borderRadius: sizes.inputRadius,
              padding: sizes.sm,
              backgroundColor: '#fff',
              color: '#000',
              minHeight: 80,
              textAlignVertical: 'top',
            }}
          />
        </Block>

        {/* Submit Button */}
        <Button
          gradient={gradients.primary}
          onPress={submitPermission}
          disabled={submitting || monthlyUsage.remainingHours <= 0 || monthlyUsage.remainingRequests <= 0}>
          {submitting ? (
            <ActivityIndicator size="small" color="#fff" />
          ) : (
            <Text white bold>Submit Permission Request</Text>
          )}
        </Button>

        {(monthlyUsage.remainingHours <= 0 || monthlyUsage.remainingRequests <= 0) && (
          <Block marginTop={sizes.sm} padding={sizes.sm} style={{ backgroundColor: '#fff3cd', borderRadius: 8 }}>
            <Text p size={11} color="#856404" center>
              ⚠️ Monthly limit reached. You cannot submit more permissions this month.
            </Text>
          </Block>
        )}
      </Block>

      {/* Leave Mode Selection Modal */}
      <Modal
        visible={showModeModal}
        transparent={true}
        animationType="fade"
        onRequestClose={() => setShowModeModal(false)}>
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
              width: '80%',
              maxHeight: '60%',
              padding: sizes.padding,
            }}>
            <Block row justify="space-between" align="center" marginBottom={sizes.sm}>
              <Text h5 semibold>Select Duration</Text>
              <TouchableOpacity onPress={() => setShowModeModal(false)}>
                <Text h4 color={colors.gray}>×</Text>
              </TouchableOpacity>
            </Block>

            <ScrollView showsVerticalScrollIndicator={false}>
              {leaveModes.map((mode) => {
                const modeHours = getModeHours(mode.name);
                const wouldExceedLimit = monthlyUsage.totalHours + modeHours > MONTHLY_HOUR_LIMIT;
                
                return (
                  <TouchableOpacity
                    key={mode.id}
                    onPress={() => {
                      if (!wouldExceedLimit) {
                        setSelectedMode(mode.id);
                        setShowModeModal(false);
                        
                        // Auto-calculate end time
                        const endDate = new Date(startDateTime.getTime() + modeHours * 60 * 60 * 1000);
                        setEndDateTime(endDate);
                      } else {
                        Alert.alert(
                          'Insufficient Hours',
                          `This duration (${modeHours.toFixed(1)} hrs) would exceed your monthly limit.\n\n` +
                          `Remaining: ${monthlyUsage.remainingHours.toFixed(1)} hours`
                        );
                      }
                    }}
                    style={{
                      padding: sizes.sm,
                      marginBottom: sizes.xs,
                      borderWidth: 1,
                      borderColor: selectedMode === mode.id ? colors.primary : colors.gray,
                      borderRadius: sizes.inputRadius,
                      backgroundColor: wouldExceedLimit ? '#f5f5f5' : selectedMode === mode.id ? '#e7f3ff' : '#fff',
                      opacity: wouldExceedLimit ? 0.5 : 1,
                    }}>
                    <Text p semibold={selectedMode === mode.id} color={wouldExceedLimit ? '#999' : '#000'}>
                      {mode.name} {wouldExceedLimit && '(Exceeds limit)'}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </ScrollView>
          </Block>
        </Block>
      </Modal>
    </Block>
  );
};

export default Permission;
