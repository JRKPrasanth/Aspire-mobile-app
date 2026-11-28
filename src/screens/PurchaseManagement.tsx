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

const PurchaseManagement = () => {
  const navigation = useNavigation();
  const {sizes} = useTheme();
  const {statusBarHeight, bottomBarHeight} = useAppInsets();

  const [permissions, setPermissions] = useState({
    canAccessCreatePurchaseQuote: false,
    canAccessPurchaseQuoteList: false,
    canAccessPurchaseQuoteApproval: false,
    canAccessCreatePurchaseOrder: false,
    canAccessPurchaseOrderList: false,
    canAccessPurchaseOrderApproval: false,
  });

  useEffect(() => {
    const loadPermissions = async () => {
      await PermissionService.loadEmployeeAccess();

      const createPQ = PermissionService.canAccessCreatePurchaseQuote();
      const pqList = PermissionService.canAccessPurchaseQuoteList();
      const pqApproval = PermissionService.canAccessPurchaseQuoteApproval();
      const createPO = PermissionService.canAccessCreatePurchaseOrder();
      const poList = PermissionService.canAccessPurchaseOrderList();
      const poApproval = PermissionService.canAccessPurchaseOrderApproval();

      setPermissions({
        canAccessCreatePurchaseQuote: createPQ,
        canAccessPurchaseQuoteList: pqList,
        canAccessPurchaseQuoteApproval: pqApproval,
        canAccessCreatePurchaseOrder: createPO,
        canAccessPurchaseOrderList: poList,
        canAccessPurchaseOrderApproval: poApproval,
      });

      console.log('🛒 Purchase Management Permissions:', {
        createPQ, pqList, pqApproval, createPO, poList, poApproval,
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
    <LinearGradient colors={['#4a1d96', '#1e3a8a', '#312e81']} style={pmStyles.gradient}>
      <View style={{flex: 1}}>
        {/* Glassmorphic Header — background bleeds to top, content padded below status bar */}
        <Block flex={0} row align="center" paddingHorizontal={sizes.padding} style={[pmStyles.header, {paddingTop: statusBarHeight + 14, paddingBottom: 14}]}>
          <Pressable onPress={() => navigation.goBack()} style={pmStyles.backBtn}>
            <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
          </Pressable>
          <View style={[pmStyles.headerIcon, {backgroundColor: '#8B5CF6'}]}>
            <Ionicons name="bag-handle-outline" size={20} color="#FFFFFF" />
          </View>
          <Block flex={1} marginLeft={10}>
            <Text h5 semibold style={{color: '#FFFFFF'}}>Purchase Management</Text>
            <Text size={11} style={{color: 'rgba(255,255,255,0.6)'}}>Manage quotes & orders</Text>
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
              Purchase Quotation
            </Text>
          </Block>

          <Block row wrap="wrap" justify="space-between" flex={0}>
            {permissions.canAccessCreatePurchaseQuote && (
              <ScaleCard
                onPress={() => handleCardPress('PurchaseQuoteCreate')}
                style={{width: '48%'}}>
                <Block flex={0} marginBottom={sizes.sm} padding={sizes.sm} style={pmStyles.glassCard}>
                  <View style={[pmStyles.iconContainer, {backgroundColor: '#8B5CF6'}]}>
                    <Ionicons name="document-text-outline" size={24} color="#FFFFFF" />
                  </View>
                  <Text h5 semibold marginTop={sizes.xs} style={{color: '#FFFFFF'}}>
                    Create PQ
                  </Text>
                  <Text p size={12} style={{color: 'rgba(255,255,255,0.6)'}}>
                    New Purchase Quote
                  </Text>
                </Block>
              </ScaleCard>
            )}

            {permissions.canAccessPurchaseQuoteList && (
              <ScaleCard
                onPress={() => handleCardPress('PurchaseQuoteList')}
                style={{width: '48%'}}>
                <Block flex={0} marginBottom={sizes.sm} padding={sizes.sm} style={pmStyles.glassCard}>
                  <View style={[pmStyles.iconContainer, {backgroundColor: '#3B82F6'}]}>
                    <Ionicons name="list-outline" size={24} color="#FFFFFF" />
                  </View>
                  <Text h5 semibold marginTop={sizes.xs} style={{color: '#FFFFFF'}}>
                    PQ List
                  </Text>
                  <Text p size={12} style={{color: 'rgba(255,255,255,0.6)'}}>
                    View Quotations
                  </Text>
                </Block>
              </ScaleCard>
            )}

            {permissions.canAccessPurchaseQuoteApproval && (
              <ScaleCard
                onPress={() => handleCardPress('PurchaseQuoteApproval')}
                style={{width: '48%'}}>
                <Block flex={0} marginBottom={sizes.sm} padding={sizes.sm} style={pmStyles.glassCard}>
                  <View style={[pmStyles.iconContainer, {backgroundColor: '#10B981'}]}>
                    <Ionicons name="checkmark-circle-outline" size={24} color="#FFFFFF" />
                  </View>
                  <Text h5 semibold marginTop={sizes.xs} style={{color: '#FFFFFF'}}>
                    PQ Approval
                  </Text>
                  <Text p size={12} style={{color: 'rgba(255,255,255,0.6)'}}>
                    Approve Quotations
                  </Text>
                </Block>
              </ScaleCard>
            )}
          </Block>

          <Block flex={0} marginTop={sizes.sm}>
            <Text h5 semibold marginBottom={sizes.s} style={{color: 'rgba(255,255,255,0.7)'}}>
              Purchase Order
            </Text>
          </Block>

          <Block row wrap="wrap" justify="space-between" flex={0}>
            {permissions.canAccessCreatePurchaseOrder && (
              <ScaleCard
                onPress={() => handleCardPress('PurchaseOrderCreate')}
                style={{width: '48%'}}>
                <Block flex={0} marginBottom={sizes.sm} padding={sizes.sm} style={pmStyles.glassCard}>
                  <View style={[pmStyles.iconContainer, {backgroundColor: '#F97316'}]}>
                    <Ionicons name="cart-outline" size={24} color="#FFFFFF" />
                  </View>
                  <Text h5 semibold marginTop={sizes.xs} style={{color: '#FFFFFF'}}>
                    Create PO
                  </Text>
                  <Text p size={12} style={{color: 'rgba(255,255,255,0.6)'}}>
                    New Purchase Order
                  </Text>
                </Block>
              </ScaleCard>
            )}

            {permissions.canAccessPurchaseOrderList && (
              <ScaleCard
                onPress={() => handleCardPress('PurchaseOrderList')}
                style={{width: '48%'}}>
                <Block flex={0} marginBottom={sizes.sm} padding={sizes.sm} style={pmStyles.glassCard}>
                  <View style={[pmStyles.iconContainer, {backgroundColor: '#EF4444'}]}>
                    <Ionicons name="list-circle-outline" size={24} color="#FFFFFF" />
                  </View>
                  <Text h5 semibold marginTop={sizes.xs} style={{color: '#FFFFFF'}}>
                    PO List
                  </Text>
                  <Text p size={12} style={{color: 'rgba(255,255,255,0.6)'}}>
                    View Orders
                  </Text>
                </Block>
              </ScaleCard>
            )}

            {permissions.canAccessPurchaseOrderApproval && (
              <ScaleCard
                onPress={() => handleCardPress('PurchaseOrderApproval')}
                style={{width: '48%'}}>
                <Block flex={0} marginBottom={sizes.sm} padding={sizes.sm} style={pmStyles.glassCard}>
                  <View style={[pmStyles.iconContainer, {backgroundColor: '#06B6D4'}]}>
                    <Ionicons name="shield-checkmark-outline" size={24} color="#FFFFFF" />
                  </View>
                  <Text h5 semibold marginTop={sizes.xs} style={{color: '#FFFFFF'}}>
                    PO Approval
                  </Text>
                  <Text p size={12} style={{color: 'rgba(255,255,255,0.6)'}}>
                    Approve Orders
                  </Text>
                </Block>
              </ScaleCard>
            )}
          </Block>
        </Block>
      </View>
    </LinearGradient>
  );
};

const pmStyles = StyleSheet.create({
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
  iconContainer: {
    width: 44,
    height: 44,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
});

export default PurchaseManagement;