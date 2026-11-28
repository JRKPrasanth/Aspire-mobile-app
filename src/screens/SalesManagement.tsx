import React, {useState, useEffect, useRef} from 'react';
import {Pressable, StyleSheet, View, Animated} from 'react-native';
import {useNavigation} from '@react-navigation/core';
import {Ionicons} from '@expo/vector-icons';
import {LinearGradient} from 'expo-linear-gradient';

import {useTheme} from '../hooks/';
import {useAppInsets} from '../hooks/useAppInsets';
import {Block, Text} from '../components/';
import PermissionService from '../services/permissionService';

const ScaleCard = ({onPress, style, children}: {onPress: () => void; style?: any; children: React.ReactNode}) => {
  const scale = useRef(new Animated.Value(1)).current;
  return (
    <Pressable
      onPress={onPress}
      onPressIn={() => Animated.spring(scale, {toValue: 1.04, useNativeDriver: true, speed: 50, bounciness: 5}).start()}
      onPressOut={() => Animated.spring(scale, {toValue: 1, useNativeDriver: true, speed: 50, bounciness: 5}).start()}
      style={style}>
      <Animated.View style={{transform: [{scale}]}}>
        {children}
      </Animated.View>
    </Pressable>
  );
};

const SalesManagement = () => {
  const navigation = useNavigation();
  const {sizes} = useTheme();
  const {statusBarHeight, bottomBarHeight} = useAppInsets();

  // Permission states
  const [permissions, setPermissions] = useState({
    canAccessCreateSampleOrder: false,
    canAccessCreateSalesOrder: false,
    canAccessSalesOrderList: false,
    canAccessSalesApproval: false,
    canAccessSalesMis: false,
  });

  // Load permissions on component mount
  useEffect(() => {
    const loadPermissions = async () => {
      await PermissionService.loadEmployeeAccess();
      
      const sampleOrder = PermissionService.canAccessCreateSampleOrder();
      const salesOrder = PermissionService.canAccessCreateSalesOrder();
      const orderList = PermissionService.canAccessSalesOrderList();
      const approval = PermissionService.canAccessSalesApproval();
      const salesMis = PermissionService.canAccessSalesMis();
      
      setPermissions({
        canAccessCreateSampleOrder: sampleOrder,
        canAccessCreateSalesOrder: salesOrder,
        canAccessSalesOrderList: orderList,
        canAccessSalesApproval: approval,
        canAccessSalesMis: salesMis,
      });

      console.log('📦 Sales Management Permissions:', {
        createSampleOrder: sampleOrder,
        createSalesOrder: salesOrder,
        salesOrderList: orderList,
        salesApproval: approval,
        salesMis,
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
    <LinearGradient colors={['#4a1d96', '#1e3a8a', '#312e81']} style={smStyles.gradient}>
      <View style={{flex: 1}}>
        {/* Glassmorphic Header — background bleeds to top, content padded below status bar */}
        <Block flex={0} row align="center" paddingHorizontal={sizes.padding} style={[smStyles.header, {paddingTop: statusBarHeight + 14, paddingBottom: 14}]}>
          <Pressable onPress={() => navigation.goBack()} style={smStyles.backBtn}>
            <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
          </Pressable>
          <View style={[smStyles.headerIcon, {backgroundColor: '#10B981'}]}>
            <Ionicons name="cart-outline" size={20} color="#FFFFFF" />
          </View>
          <Block flex={1} marginLeft={10}>
            <Text h5 semibold style={{color: '#FFFFFF'}}>Sales Management</Text>
            <Text size={11} style={{color: 'rgba(255,255,255,0.6)'}}>Manage your sales orders</Text>
          </Block>
        </Block>
        <Block
          scroll
          paddingHorizontal={sizes.padding}
          paddingTop={sizes.sm}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{paddingBottom: sizes.l + bottomBarHeight}}>

          <Block flex={0} marginTop={sizes.sm}>
            <Text h5 semibold marginBottom={sizes.s} style={{color: 'rgba(255,255,255,0.7)'}}>
              Sales Orders
            </Text>
          </Block>

          <Block row wrap="wrap" justify="space-between" flex={0}>
            {/* Create Sample Order Card - L1 Only */}
            {permissions.canAccessCreateSampleOrder && (
              <ScaleCard
                onPress={() => handleCardPress('SampleOrderCreate')}
                style={{width: '48%'}}>
                <Block flex={0} marginBottom={sizes.sm} padding={sizes.sm} style={smStyles.glassCard}>
                  <View style={[smStyles.iconContainer, {backgroundColor: '#8B5CF6'}]}>
                    <Ionicons name="cube-outline" size={24} color="#FFFFFF" />
                  </View>
                  <Text h5 semibold marginTop={sizes.xs} style={{color: '#FFFFFF'}}>
                    Create Sample{`\n`}Order
                  </Text>
                  <Text p size={12} style={{color: 'rgba(255,255,255,0.6)'}}>
                    New Sample Request
                  </Text>
                </Block>
              </ScaleCard>
            )}

            {/* Create Sales Order Card - L2, L3 */}
            {permissions.canAccessCreateSalesOrder && (
              <ScaleCard
                onPress={() => handleCardPress('SalesOrder')}
                style={{width: '48%'}}>
                <Block flex={0} marginBottom={sizes.sm} padding={sizes.sm} style={smStyles.glassCard}>
                  <View style={[smStyles.iconContainer, {backgroundColor: '#3B82F6'}]}>
                    <Ionicons name="cart-outline" size={24} color="#FFFFFF" />
                  </View>
                  <Text h5 semibold marginTop={sizes.xs} style={{color: '#FFFFFF'}}>
                    Create Sales{`\n`}Order
                  </Text>
                  <Text p size={12} style={{color: 'rgba(255,255,255,0.6)'}}>
                    Place New Sales Order
                  </Text>
                </Block>
              </ScaleCard>
            )}

            {/* Sales Order List Card - L2, L3 */}
            {permissions.canAccessSalesOrderList && (
              <ScaleCard
                onPress={() => handleCardPress('SalesOrderListNew')}
                style={{width: '48%'}}>
                <Block flex={0} marginBottom={sizes.sm} padding={sizes.sm} style={smStyles.glassCard}>
                  <View style={[smStyles.iconContainer, {backgroundColor: '#F97316'}]}>
                    <Ionicons name="list-outline" size={24} color="#FFFFFF" />
                  </View>
                  <Text h5 semibold marginTop={sizes.xs} style={{color: '#FFFFFF'}}>
                    Sales Order{`\n`}List
                  </Text>
                  <Text p size={12} style={{color: 'rgba(255,255,255,0.6)'}}>
                    View All Orders
                  </Text>
                </Block>
              </ScaleCard>
            )}

            {/* Sales Approval Card - L4, L5 */}
            {permissions.canAccessSalesApproval && (
              <ScaleCard
                onPress={() => handleCardPress('SalesApproval')}
                style={{width: '48%'}}>
                <Block flex={0} marginBottom={sizes.sm} padding={sizes.sm} style={smStyles.glassCard}>
                  <View style={[smStyles.iconContainer, {backgroundColor: '#10B981'}]}>
                    <Ionicons name="checkmark-circle-outline" size={24} color="#FFFFFF" />
                  </View>
                  <Text h5 semibold marginTop={sizes.xs} style={{color: '#FFFFFF'}}>
                    Sales Order{`\n`}Approve
                  </Text>
                  <Text p size={12} style={{color: 'rgba(255,255,255,0.6)'}}>
                    Review Orders
                  </Text>
                </Block>
              </ScaleCard>
            )}
          </Block>

          {permissions.canAccessSalesMis && (
            <>
              <Block flex={0} marginTop={sizes.s}>
                <Text h5 semibold marginBottom={sizes.s} style={{color: 'rgba(255,255,255,0.7)'}}>
                  Sales MIS
                </Text>
              </Block>

              <Block row wrap="wrap" justify="space-between" flex={0}>
              <ScaleCard
                onPress={() => handleCardPress('SalesMisHub')}
                style={{width: '100%'}}>
                <Block flex={0} marginBottom={sizes.sm} padding={sizes.sm} style={smStyles.featureCard}>
                  <View style={[smStyles.featureBadge, {backgroundColor: '#F59E0B'}]}>
                    <Ionicons name="stats-chart-outline" size={24} color="#FFFFFF" />
                  </View>
                  <Text h5 semibold marginTop={sizes.xs} style={{color: '#FFFFFF'}}>
                    Global Reports and Trends
                  </Text>
                  <Text p size={12} style={{color: 'rgba(255,255,255,0.72)', marginTop: 6}}>
                    Open Sales MIS dashboards built for quick analysis, trend checks, and future report expansion.
                  </Text>
                  <View style={smStyles.featureFooter}>
                    <Text size={12} semibold style={{color: '#FDE68A'}}>
                      Explore Sales MIS
                    </Text>
                    <Ionicons name="arrow-forward" size={18} color="#FDE68A" />
                  </View>
                </Block>
              </ScaleCard>
              </Block>
            </>
          )}

        </Block>
      </View>
    </LinearGradient>
  );
};

const smStyles = StyleSheet.create({
  gradient: {flex: 1},
  header: {
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.2)',
  },
  backBtn: {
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
  featureCard: {
    backgroundColor: 'rgba(15,23,42,0.4)',
    borderColor: 'rgba(250,204,21,0.25)',
    borderWidth: 1,
    borderRadius: 24,
  },
  featureBadge: {
    width: 48,
    height: 48,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
  },
  featureFooter: {
    marginTop: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  iconContainer: {
    width: 44,
    height: 44,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
});

export default SalesManagement;
