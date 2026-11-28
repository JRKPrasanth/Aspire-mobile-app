import React, {useState, useEffect} from 'react';
import {Platform, ActivityIndicator, StyleSheet, View, Pressable} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {useNavigation} from '@react-navigation/core';
import {LinearGradient} from 'expo-linear-gradient';

import {Block, Text} from '../components/';
import {useTheme} from '../hooks/';
import {useAppInsets} from '../hooks/useAppInsets';
import ApiService from '../services/api';
import TokenService from '../services/tokenService';

const isAndroid = Platform.OS === 'android';

interface EmployeeData {
  employee: any;
  leave_balance_details: any;
  personal_details: any;
  department_details: any[];
  job_title_details: any;
  position_details: any;
  employee_type_details: any;
  reporting_manager1_details: any;
  reporting_manager2_details: any;
}

const Profile = () => {
  const navigation = useNavigation();
  const {sizes} = useTheme();
  const {statusBarHeight, bottomBarHeight} = useAppInsets();
  const [employeeData, setEmployeeData] = useState<EmployeeData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetchEmployeeData();
  }, []);

  const fetchEmployeeData = async () => {
    try {
      const userData = await TokenService.getUser();
      const employeeId = userData?.id || 152;

      const response = await ApiService.get(`/employee/${employeeId}`);

      if (response.success && response.data) {
        setEmployeeData(response.data as EmployeeData);
      }
    } catch (error) {
      console.error('Error fetching employee data:', error);
    } finally {
      setLoading(false);
    }
  };

  const employee = employeeData?.employee;
  const leave_balance_details = employeeData?.leave_balance_details;
  const personal_details = employeeData?.personal_details;
  const department = employeeData?.department_details?.[0];
  const jobTitle = employeeData?.job_title_details;
  const position = employeeData?.position_details;
  const employeeType = employeeData?.employee_type_details;
  const reportingManager1 = employeeData?.reporting_manager1_details;
  const reportingManager2 = employeeData?.reporting_manager2_details;

  const initials = employee
    ? `${employee.first_name?.charAt(0) || ''}${employee.last_name?.charAt(0) || ''}`
    : 'U';

  return (
    <LinearGradient colors={['#4a1d96', '#1e3a8a', '#312e81']} style={profileStyles.gradient}>
      <View style={{flex: 1}}>
        {/* Glassmorphic Header — background bleeds to top, content padded below status bar */}
        <Block flex={0} row align="center" paddingHorizontal={sizes.sm} style={[profileStyles.headerBar, {paddingTop: statusBarHeight + 14, paddingBottom: 14}]}>
          <Pressable onPress={() => navigation.goBack()} style={profileStyles.headerBackBtn}>
            <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
          </Pressable>
          <View style={[profileStyles.headerIcon, {backgroundColor: '#F97316'}]}>
            <Ionicons name="person-outline" size={20} color="#FFFFFF" />
          </View>
          <Block flex={1} marginLeft={10}>
            <Text h5 semibold style={{color: '#FFFFFF'}}>Profile</Text>
            <Text size={11} style={{color: 'rgba(255,255,255,0.6)'}}>Employee details</Text>
          </Block>
        </Block>
        <Block
          scroll
          paddingHorizontal={sizes.sm}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{paddingBottom: sizes.padding + bottomBarHeight}}>

          {loading ? (
            <Block flex={0} align="center" justify="center" marginTop={sizes.xl}>
              <ActivityIndicator size="large" color="#FFFFFF" />
            </Block>
          ) : (
            <Block flex={0}>
              {/* Avatar Header */}
              <Block flex={0} align="center" paddingTop={sizes.sm} paddingBottom={sizes.md}>
                <View style={profileStyles.avatarCircle}>
                  <Text h4 semibold style={{color: '#FFFFFF'}}>{initials}</Text>
                </View>

                <Text h4 center semibold marginTop={sizes.sm} style={{color: '#FFFFFF'}}>
                  {employee?.first_name} {employee?.last_name}
                </Text>
                <Text p center marginTop={sizes.xs} style={{color: 'rgba(255,255,255,0.7)'}}>
                  {employee?.employee_number}
                </Text>
                <Text p center style={{color: 'rgba(255,255,255,0.6)'}}>
                  {jobTitle?.job_title_name}{department ? ` | ${department.department_name}` : ''}
                </Text>
              </Block>

              {/* Leave Balance Stats */}
              <Block flex={0} style={profileStyles.glassCard} marginBottom={sizes.sm} padding={sizes.sm}>
                <Block row flex={0} justify="space-evenly">
                  <Block align="center">
                    <Text h5 semibold style={{color: '#60A5FA'}}>{leave_balance_details?.causal_leave || 0}</Text>
                    <Text size={12} style={{color: 'rgba(255,255,255,0.6)'}}>Casual Leave</Text>
                  </Block>
                  <Block align="center">
                    <Text h5 semibold style={{color: '#34D399'}}>{leave_balance_details?.earn_leave || 0}</Text>
                    <Text size={12} style={{color: 'rgba(255,255,255,0.6)'}}>Earn Leave</Text>
                  </Block>
                  <Block align="center">
                    <Text h5 semibold style={{color: '#A78BFA'}}>{leave_balance_details?.comp_off_leave || 0}</Text>
                    <Text size={12} style={{color: 'rgba(255,255,255,0.6)'}}>Comp off Leave</Text>
                  </Block>
                </Block>
              </Block>

              {/* Personal Information */}
              <Text h5 semibold marginBottom={sizes.xs} style={{color: '#FFFFFF'}}>
                Personal Information
              </Text>
              <Block flex={0} style={profileStyles.glassCard} marginBottom={sizes.sm} padding={sizes.sm}>
                <InfoRow icon="mail-outline" label="Email" value={employee?.email} />
                <InfoRow icon="call-outline" label="Work Phone" value={employee?.work_telephone_number} />
                <InfoRow icon="call-outline" label="Alternative Phone" value={employee?.alternative_telephone_number} />
                <InfoRow icon="calendar-outline" label="Date of Birth" value={employee?.date_of_birth || 'N/A'} isLast />
              </Block>

              {/* Employment Details */}
              <Text h5 semibold marginBottom={sizes.xs} style={{color: '#FFFFFF'}}>
                Employment Details
              </Text>
              <Block flex={0} style={profileStyles.glassCard} marginBottom={sizes.sm} padding={sizes.sm}>
                <InfoRow icon="briefcase-outline" label="Job Title" value={jobTitle?.job_title_name} />
                <InfoRow icon="stats-chart-outline" label="Position" value={position ? `${position.position_name} - ${position.position_description}` : 'N/A'} />
                <InfoRow icon="people-outline" label="Department" value={department ? `${department.department_name} (${department.department_code})` : 'N/A'} />
                <InfoRow icon="person-outline" label="Employee Type" value={employeeType?.lookup_meaning} />
                <InfoRow icon="calendar-outline" label="Date of Joining" value={employee?.date_of_joining} />
                <InfoRow icon="finger-print-outline" label="Biometric ID" value={employee?.biometric_empno} isLast />
              </Block>

              {/* Reporting Managers */}
              <Text h5 semibold marginBottom={sizes.xs} style={{color: '#FFFFFF'}}>
                Reporting Managers
              </Text>
              <Block flex={0} style={profileStyles.glassCard} marginBottom={sizes.sm} padding={sizes.sm}>
                {reportingManager1 && (
                  <>
                    <Text semibold size={13} marginBottom={sizes.xs} style={{color: 'rgba(255,255,255,0.8)'}}>
                      Primary Manager
                    </Text>
                    <InfoRow icon="person-outline" label="Name" value={reportingManager1.name} />
                    <InfoRow icon="mail-outline" label="Email" value={reportingManager1.email} isLast={!reportingManager2} />
                  </>
                )}
                {reportingManager2 && (
                  <>
                    <Text semibold size={13} marginBottom={sizes.xs} style={{color: 'rgba(255,255,255,0.8)', marginTop: 8}}>
                      Secondary Manager
                    </Text>
                    <InfoRow icon="person-outline" label="Name" value={reportingManager2.name} />
                    <InfoRow icon="mail-outline" label="Email" value={reportingManager2.email} isLast />
                  </>
                )}
              </Block>

              {/* PF & ESI Details */}
              <Text h5 semibold marginBottom={sizes.xs} style={{color: '#FFFFFF'}}>
                PF &amp; ESI Details
              </Text>
              <Block flex={0} style={profileStyles.glassCard} marginBottom={sizes.sm} padding={sizes.sm}>
                <InfoRow icon="card-outline" label="Aadhar Number" value={personal_details?.aadhar_number} />
                <InfoRow icon="card-outline" label="PAN Number" value={personal_details?.pan_number} />
                <InfoRow icon="card-outline" label="PF Number" value={employee?.pf_no} />
                <InfoRow icon="card-outline" label="UAN Number" value={employee?.uan_no} />
                <InfoRow icon="calendar-outline" label="PF Date" value={employee?.pf_date} />
                <InfoRow icon="card-outline" label="ESI Number" value={employee?.esi_no || 'N/A'} />
                <InfoRow icon="location-outline" label="ESI Dispensary" value={employee?.esi_dispensary || 'N/A'} isLast />
              </Block>
            </Block>
          )}
        </Block>
      </View>
    </LinearGradient>
  );
};

// Helper component for displaying information rows
interface InfoRowProps {
  icon: string;
  label: string;
  value: any;
  isLast?: boolean;
}

const InfoRow: React.FC<InfoRowProps> = ({icon, label, value, isLast = false}) => (
  <Block row align="center" marginBottom={isLast ? 0 : 8}>
    <View style={[profileStyles.infoIcon, {backgroundColor: '#3B82F6'}]}>
      <Ionicons name={icon as any} size={14} color="#FFFFFF" />
    </View>
    <Block flex={1} marginLeft={8}>
      <Text size={11} style={{color: 'rgba(255,255,255,0.5)'}}>{label}</Text>
      <Text size={13} semibold style={{color: '#FFFFFF'}}>{value || 'N/A'}</Text>
    </Block>
  </Block>
);

const profileStyles = StyleSheet.create({
  gradient: {flex: 1},
  headerBar: {
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.2)',
  },
  headerBackBtn: {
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
    borderRadius: 20,
  },
  backRow: {
    alignSelf: 'flex-start',
    paddingHorizontal: 4,
    marginBottom: 12,
  },
  avatarCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: 'rgba(255,255,255,0.2)',
    borderWidth: 2,
    borderColor: 'rgba(255,255,255,0.4)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  infoIcon: {
    width: 32,
    height: 32,
    borderRadius: 8,
    justifyContent: 'center',
    alignItems: 'center',
  },
});

export default Profile;
