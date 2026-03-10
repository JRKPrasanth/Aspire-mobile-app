import React, {useState, useEffect} from 'react';
import {Pressable} from 'react-native';
import {useNavigation} from '@react-navigation/core';
import {Ionicons} from '@expo/vector-icons';

import {useTheme} from '../hooks/';
import {Block, Text} from '../components/';
import PermissionService from '../services/permissionService';

const SalesManagement = () => {
  const navigation = useNavigation();
  const {colors, sizes} = useTheme();

  // Permission states
  const [permissions, setPermissions] = useState({
    canAccessCreateSampleOrder: false,
    canAccessCreateSalesOrder: false,
    canAccessSalesOrderList: false,
    canAccessSalesApproval: false,
  });

  // Load permissions on component mount
  useEffect(() => {
    const loadPermissions = async () => {
      await PermissionService.loadEmployeeAccess();
      
      const sampleOrder = PermissionService.canAccessCreateSampleOrder();
      const salesOrder = PermissionService.canAccessCreateSalesOrder();
      const orderList = PermissionService.canAccessSalesOrderList();
      const approval = PermissionService.canAccessSalesApproval();
      
      setPermissions({
        canAccessCreateSampleOrder: sampleOrder,
        canAccessCreateSalesOrder: salesOrder,
        canAccessSalesOrderList: orderList,
        canAccessSalesApproval: approval,
      });

      console.log('📦 Sales Management Permissions:', {
        createSampleOrder: sampleOrder,
        createSalesOrder: salesOrder,
        salesOrderList: orderList,
        salesApproval: approval,
        groupType: PermissionService.getGroupType(),
        position: PermissionService.getPositionName(),
      });
    };

    loadPermissions();
  }, []);

  const handleCardPress = (screen: string) => {
    navigation.navigate(screen as never);
  };

  return (
    <Block safe>
      {/* Sales Cards */}
      <Block
        scroll
        paddingHorizontal={sizes.padding}
        paddingTop={sizes.sm}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{paddingBottom: sizes.l}}>
        
        {/* SALES ORDERS SECTION */}
        <Block flex={0} marginTop={sizes.sm}>
          <Text h5 semibold marginBottom={sizes.s} style={{color: colors.text}}>
            Sales Orders
          </Text>
        </Block>
        
        <Block row wrap="wrap" justify="space-between" marginBottom={sizes.md}>
          {/* Create Sample Order Card - L1 Only */}
          {permissions.canAccessCreateSampleOrder && (
            <Pressable
              onPress={() => handleCardPress('SampleOrderCreate')}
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
                  <Ionicons name="cube-outline" size={24} color="#FFFFFF" />
                </Block>
                <Text h5 semibold marginBottom={sizes.xs} style={{color: '#6A1B9A'}}>
                  Create Sample{`\n`}Order
                </Text>
                <Text p size={12} style={{color: '#BA68C8'}}>
                  New Sample Request
                </Text>
              </Block>
            </Pressable>
          )}

          {/* Create Sales Order Card - L2, L3 */}
          {permissions.canAccessCreateSalesOrder && (
            <Pressable
              onPress={() => handleCardPress('SalesOrder')}
              style={({pressed}) => [{
                width: '48%',
                opacity: pressed ? 0.7 : 1,
              }]}>
              <Block
                card
                flex={0}
                marginBottom={sizes.sm}
                padding={sizes.sm}
                style={{backgroundColor: '#E3F2FD'}}>
                <Block
                  flex={0}
                  radius={sizes.s}
                  padding={sizes.s}
                  marginBottom={sizes.s}
                  style={{backgroundColor: '#2196F3', alignSelf: 'flex-start'}}>
                  <Ionicons name="cart-outline" size={24} color="#FFFFFF" />
                </Block>
                <Text h5 semibold marginBottom={sizes.xs} style={{color: '#1565C0'}}>
                  Create Sales{`\n`}Order
                </Text>
                <Text p size={12} style={{color: '#64B5F6'}}>
                  Place New Sales Order
                </Text>
              </Block>
            </Pressable>
          )}

          {/* Sales Order List Card - L2, L3 (NEW Version with Search & Filters) */}
          {permissions.canAccessSalesOrderList && (
            <Pressable
              onPress={() => handleCardPress('SalesOrderListNew')}
              style={({pressed}) => [{
                width: '48%',
                opacity: pressed ? 0.7 : 1,
              }]}>
              <Block
                card
                flex={0}
                marginBottom={sizes.sm}
                padding={sizes.sm}
                style={{backgroundColor: '#FFF3E0'}}>
                <Block
                  flex={0}
                  radius={sizes.s}
                  padding={sizes.s}
                  marginBottom={sizes.s}
                  style={{backgroundColor: '#FF9800', alignSelf: 'flex-start'}}>
                  <Ionicons name="list-outline" size={24} color="#FFFFFF" />
                </Block>
                <Text h5 semibold marginBottom={sizes.xs} style={{color: '#E65100'}}>
                  Sales Order {`\n`} List
                </Text>
                <Text p size={12} style={{color: '#FFB74D'}}>
                  View All Orders
                </Text>
              </Block>
            </Pressable>
          )}

          {/* Sales Approval Card - L4, L5 */}
          {permissions.canAccessSalesApproval && (
            <Pressable
              onPress={() => handleCardPress('SalesApproval')}
              style={({pressed}) => [{
                width: '48%',
                opacity: pressed ? 0.7 : 1,
              }]}>
              <Block
                card
                flex={0}
                marginBottom={sizes.sm}
                padding={sizes.sm}
                style={{backgroundColor: '#E8F5E9'}}>
                <Block
                  flex={0}
                  radius={sizes.s}
                  padding={sizes.s}
                  marginBottom={sizes.s}
                  style={{backgroundColor: '#4CAF50', alignSelf: 'flex-start'}}>
                  <Ionicons name="checkmark-circle-outline" size={24} color="#FFFFFF" />
                </Block>
                <Text h5 semibold marginBottom={sizes.xs} style={{color: '#2E7D32'}}>
                  Sales Order{`\n`}Approve
                </Text>
                <Text p size={12} style={{color: '#81C784'}}>
                  Review Orders
                </Text>
              </Block>
            </Pressable>
          )}
        </Block>


      </Block>
    </Block>
  );
};

export default SalesManagement;
