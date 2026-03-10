import React, {useState} from 'react';
import {useTheme, useTranslation} from '../hooks';
import {Block, Input, Text} from '../components';

const LeaveAllData = () => {
  const {t} = useTranslation();
  const {colors, sizes} = useTheme();
  const [searchQuery, setSearchQuery] = useState('');

  const allLeaves = [
    {
      id: 1,
      employeeName: 'John Doe',
      leaveType: 'Casual Leave',
      fromDate: '01/12/2025',
      toDate: '03/12/2025',
      days: 3,
      status: 'Approved',
    },
    {
      id: 2,
      employeeName: 'Jane Smith',
      leaveType: 'Sick Leave',
      fromDate: '05/12/2025',
      toDate: '07/12/2025',
      days: 3,
      status: 'Rejected',
    },
    {
      id: 3,
      employeeName: 'Mike Johnson',
      leaveType: 'Privilege Leave',
      fromDate: '10/12/2025',
      toDate: '15/12/2025',
      days: 6,
      status: 'Approved',
    },
    {
      id: 4,
      employeeName: 'Sarah Williams',
      leaveType: 'Casual Leave',
      fromDate: '12/12/2025',
      toDate: '13/12/2025',
      days: 2,
      status: 'Pending',
    },
  ];

  const getStatusColor = (status: string) => {
    switch (status) {
      case 'Approved':
        return '#4CAF50';
      case 'Rejected':
        return '#F44336';
      case 'Pending':
        return '#FF9800';
      default:
        return colors.text;
    }
  };

  return (
    <Block safe>
      <Block scroll padding={sizes.padding} showsVerticalScrollIndicator={false}>
        <Text h4 marginBottom={sizes.sm}>All Leave Data</Text>
        
        <Input
          search
          placeholder="Search by employee name..."
          value={searchQuery}
          onChangeText={setSearchQuery}
          marginBottom={sizes.sm}
        />

        {allLeaves.map((leave) => (
          <Block key={leave.id} card marginBottom={sizes.sm} padding={sizes.padding}>
            <Block row justify="space-between" marginBottom={sizes.xs}>
              <Text h5 semibold>{leave.employeeName}</Text>
              <Text p semibold style={{color: getStatusColor(leave.status)}}>
                {leave.status}
              </Text>
            </Block>
            <Text p marginBottom={sizes.xs}>
              <Text semibold>Type: </Text>{leave.leaveType}
            </Text>
            <Text p marginBottom={sizes.xs}>
              <Text semibold>Duration: </Text>{leave.fromDate} to {leave.toDate}
            </Text>
            <Text p>
              <Text semibold>Days: </Text>{leave.days}
            </Text>
          </Block>
        ))}
      </Block>
    </Block>
  );
};

export default LeaveAllData;
