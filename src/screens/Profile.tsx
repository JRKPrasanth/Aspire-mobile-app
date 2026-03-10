import React, {useState, useEffect} from 'react';
import {Platform, ActivityIndicator} from 'react-native';
import {Ionicons} from '@expo/vector-icons';
import {useNavigation} from '@react-navigation/core';

import {Block, Button, Image, Text} from '../components/';
import {useTheme} from '../hooks/';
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
  const {assets, colors, sizes} = useTheme();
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

  return (
    <Block safe marginTop={sizes.md}>
      <Block
        scroll
        paddingHorizontal={sizes.s}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{paddingBottom: sizes.padding}}>
        
        {loading ? (
          <Block flex={0} align="center" justify="center" marginTop={sizes.xl}>
            <ActivityIndicator size="large" color={colors.primary} />
          </Block>
        ) : (
          <Block flex={0}>
            <Image
              background
              resizeMode="cover"
              padding={sizes.sm}
              paddingBottom={sizes.l}
              radius={sizes.cardRadius}
              source={assets.background}>
              <Button
                row
                flex={0}
                justify="flex-start"
                onPress={() => navigation.goBack()}>
                <Image
                  radius={0}
                  width={10}
                  height={18}
                  color={colors.white}
                  source={assets.arrow}
                  transform={[{rotate: '180deg'}]}
                />
                <Text p white marginLeft={sizes.s}>
                  Profile
                </Text>
              </Button>
              <Block flex={0} align="center">
                <Image
                  width={80}
                  height={80}
                  marginBottom={sizes.sm}
                  radius={40}
                  source={{uri: `https://via.placeholder.com/150?text=${employee?.first_name?.charAt(0) || 'U'}`}}
                />
                <Text h4 center white semibold>
                  {employee?.first_name} {employee?.last_name}
                </Text>
                <Text p center white marginTop={sizes.xs}>
                  {employee?.employee_number}
                </Text>
                <Text p center white opacity={0.8}>
                  {jobTitle?.job_title_name} | {department?.department_name}
                </Text>
              </Block>
            </Image>

            {/* Employee Stats */}
            <Block
              flex={0}
              radius={sizes.sm}
              shadow={!isAndroid}
              marginTop={-sizes.l}
              marginHorizontal="8%"
              color="rgba(255,255,255,0.95)">
              <Block
                row
                flex={0}
                radius={sizes.sm}
                overflow="hidden"
                justify="space-evenly"
                paddingVertical={sizes.sm}
                style={{backgroundColor: colors.card}}>
                <Block align="center">
                  <Text h5 semibold primary>{leave_balance_details?.causal_leave || 0}</Text>
                  <Text size={12}>Casual Leave</Text>
                </Block>
                <Block align="center">
                  <Text h5 semibold primary>{leave_balance_details?.earn_leave || 0}</Text>
                  <Text size={12}>Earn Leave</Text>
                </Block>
                <Block align="center">
                  <Text h5 semibold primary>{leave_balance_details?.comp_off_leave || 0}</Text>
                  <Text size={12}>Comp off Leave</Text>
                </Block>
              </Block>
            </Block>

            {/* Personal Information */}
            <Block paddingHorizontal={sizes.sm} marginTop={sizes.sm}>
              <Text h5 semibold marginBottom={sizes.sm}>
                Personal Information
              </Text>
              
              <Block card padding={sizes.sm} marginBottom={sizes.sm}>
                <InfoRow 
                  icon="mail-outline" 
                  label="Email" 
                  value={employee?.email} 
                  colors={colors} 
                  sizes={sizes} 
                />
                <InfoRow 
                  icon="call-outline" 
                  label="Work Phone" 
                  value={employee?.work_telephone_number} 
                  colors={colors} 
                  sizes={sizes} 
                />
                <InfoRow 
                  icon="call-outline" 
                  label="Alternative Phone" 
                  value={employee?.alternative_telephone_number} 
                  colors={colors} 
                  sizes={sizes} 
                />
                <InfoRow 
                  icon="calendar-outline" 
                  label="Date of Birth" 
                  value={employee?.date_of_birth || 'N/A'} 
                  colors={colors} 
                  sizes={sizes} 
                  isLast 
                />
              </Block>
            </Block>

            {/* Employment Details */}
            <Block paddingHorizontal={sizes.sm} marginTop={sizes.sm}>
              <Text h5 semibold marginBottom={sizes.sm}>
                Employment Details
              </Text>
              
              <Block card padding={sizes.sm} marginBottom={sizes.sm}>
                <InfoRow 
                  icon="briefcase-outline" 
                  label="Job Title" 
                  value={jobTitle?.job_title_name} 
                  colors={colors} 
                  sizes={sizes} 
                />
                <InfoRow 
                  icon="stats-chart-outline" 
                  label="Position" 
                  value={position ? `${position.position_name} - ${position.position_description}` : 'N/A'} 
                  colors={colors} 
                  sizes={sizes} 
                />
                <InfoRow 
                  icon="people-outline" 
                  label="Department" 
                  value={department ? `${department.department_name} (${department.department_code})` : 'N/A'} 
                  colors={colors} 
                  sizes={sizes} 
                />
                <InfoRow 
                  icon="person-outline" 
                  label="Employee Type" 
                  value={employeeType?.lookup_meaning} 
                  colors={colors} 
                  sizes={sizes} 
                />
                <InfoRow 
                  icon="calendar-outline" 
                  label="Date of Joining" 
                  value={employee?.date_of_joining} 
                  colors={colors} 
                  sizes={sizes} 
                />
                <InfoRow 
                  icon="finger-print-outline" 
                  label="Biometric ID" 
                  value={employee?.biometric_empno} 
                  colors={colors} 
                  sizes={sizes} 
                  isLast 
                />
              </Block>
            </Block>

            {/* Reporting Managers */}
            <Block paddingHorizontal={sizes.sm} marginTop={sizes.sm}>
              <Text h5 semibold marginBottom={sizes.sm}>
                Reporting Managers
              </Text>
              
              <Block card padding={sizes.sm} marginBottom={sizes.sm}>
                {reportingManager1 && (
                  <>
                    <Text semibold size={13} marginBottom={sizes.xs}>
                      Primary Manager
                    </Text>
                    <InfoRow 
                      icon="person-outline" 
                      label="Name" 
                      value={reportingManager1.name} 
                      colors={colors} 
                      sizes={sizes} 
                    />
                    <InfoRow 
                      icon="mail-outline" 
                      label="Email" 
                      value={reportingManager1.email} 
                      colors={colors} 
                      sizes={sizes} 
                    />
                    {/* <InfoRow 
                      icon="pricetag-outline" 
                      label="Employee No" 
                      value={reportingManager1.employee_number} 
                      colors={colors} 
                      sizes={sizes} 
                      isLast={!reportingManager2} 
                    /> */}
                  </>
                )}
                
                {reportingManager2 && (
                  <>
                    <Text semibold size={13} marginTop={sizes.sm} marginBottom={sizes.xs}>
                      Secondary Manager
                    </Text>
                    <InfoRow 
                      icon="person-outline" 
                      label="Name" 
                      value={reportingManager2.name} 
                      colors={colors} 
                      sizes={sizes} 
                    />
                    <InfoRow 
                      icon="mail-outline" 
                      label="Email" 
                      value={reportingManager2.email} 
                      colors={colors} 
                      sizes={sizes} 
                    />
                    {/* <InfoRow 
                      icon="pricetag-outline" 
                      label="Employee No" 
                      value={reportingManager2.employee_number} 
                      colors={colors} 
                      sizes={sizes} 
                      isLast 
                    /> */}
                  </>
                )}
              </Block>
            </Block>

            {/* PF & ESI Details */}
            <Block paddingHorizontal={sizes.sm} marginTop={sizes.sm} marginBottom={sizes.sm}>
              <Text h5 semibold marginBottom={sizes.sm}>
                PF & ESI Details
              </Text>
              
              <Block card padding={sizes.sm} marginBottom={sizes.sm}>
                <InfoRow 
                  icon="card-outline" 
                  label="Aadhar Number" 
                  value={personal_details?.aadhar_number} 
                  colors={colors} 
                  sizes={sizes} 
                />
                <InfoRow 
                  icon="card-outline" 
                  label="PAN Number" 
                  value={personal_details?.pan_number} 
                  colors={colors} 
                  sizes={sizes} 
                />
                <InfoRow 
                  icon="card-outline" 
                  label="PF Number" 
                  value={employee?.pf_no} 
                  colors={colors} 
                  sizes={sizes} 
                />
                <InfoRow 
                  icon="card-outline" 
                  label="UAN Number" 
                  value={employee?.uan_no} 
                  colors={colors} 
                  sizes={sizes} 
                />
                <InfoRow 
                  icon="calendar-outline" 
                  label="PF Date" 
                  value={employee?.pf_date} 
                  colors={colors} 
                  sizes={sizes} 
                />
                <InfoRow 
                  icon="card-outline" 
                  label="ESI Number" 
                  value={employee?.esi_no || 'N/A'} 
                  colors={colors} 
                  sizes={sizes} 
                />
                <InfoRow 
                  icon="location-outline" 
                  label="ESI Dispensary" 
                  value={employee?.esi_dispensary || 'N/A'} 
                  colors={colors} 
                  sizes={sizes} 
                  isLast 
                />
              </Block>
            </Block>
          </Block>
        )}
      </Block>
    </Block>
  );
};

// Helper component for displaying information rows
interface InfoRowProps {
  icon: string;
  label: string;
  value: any;
  colors: any;
  sizes: any;
  isLast?: boolean;
}

const InfoRow: React.FC<InfoRowProps> = ({icon, label, value, colors, sizes, isLast = false}) => (
  <Block row align="center" marginBottom={isLast ? 0 : sizes.s}>
    <Ionicons name={icon as any} size={18} color={colors.primary} style={{marginRight: 8}} />
    <Block flex={1}>
      <Text size={11} opacity={0.6}>{label}</Text>
      <Text size={13} semibold>{value || 'N/A'}</Text>
    </Block>
  </Block>
);

export default Profile;
