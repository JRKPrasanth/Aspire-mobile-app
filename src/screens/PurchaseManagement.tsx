import React, {useState, useEffect} from 'react';
import {Pressable} from 'react-native';
import {useNavigation} from '@react-navigation/core';
import {Ionicons} from '@expo/vector-icons';

import {useTheme} from '../hooks/';
import {Block, Text} from '../components/';
import PermissionService from '../services/permissionService';

const PurchaseManagement = () => {
  const navigation = useNavigation();
  const {colors, sizes} = useTheme();

  // Permission states
  const [permissions, setPermissions] = useState({
    canAccessCreatePurchaseQuote: false,
    canAccessPurchaseQuoteList: false,
    canAccessPurchaseQuoteApproval: false,
    canAccessCreatePurchaseOrder: false,
    canAccessPurchaseOrderList: false,
    canAccessPurchaseOrderApproval: false,
  });

  // Load permissions on component mount
  useEffect(() => {
    const loadPermissions = async () => {
      await PermissionService.loadEmployeeAccess();
      
      const createPQ = PermissionService.canAccessCreatePurchaseQuote();
      const pqList = PermissionService.canAccessPurchaseQuoteList();
      const pqApproval = PermissionService.canAccessPurchaseQuoteApproval();
      
      // Call specific Purchase Order permission methods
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
        createPurchaseQuote: createPQ,
        purchaseQuoteList: pqList,
        purchaseQuoteApproval: pqApproval,
        createPurchaseOrder: createPO,
        purchaseOrderList: poList,
        purchaseOrderApproval: poApproval,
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
      {/* Purchase Quote Cards */}
      <Block
        scroll
        paddingHorizontal={sizes.padding}
        paddingTop={sizes.sm}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{paddingBottom: sizes.l}}>
        
        <Block row wrap="wrap" justify="space-between" marginTop={sizes.sm}>
          {/* Create Purchase Quote Card */}
          {permissions.canAccessCreatePurchaseQuote && (
            <Pressable
              onPress={() => handleCardPress('PurchaseQuoteCreate')}
              style={({pressed}) => [{
                width: '48%',
                opacity: pressed ? 0.7 : 1,
              }]}>
              <Block
                card
                flex={0}
                marginBottom={sizes.sm}
                padding={sizes.sm}
                style={{backgroundColor: '#FCE4EC'}}>
                <Block
                  flex={0}
                  radius={sizes.s}
                  padding={sizes.s}
                  marginBottom={sizes.s}
                  style={{backgroundColor: '#E91E63', alignSelf: 'flex-start'}}>
                  <Ionicons name="document-outline" size={24} color="#FFFFFF" />
                </Block>
                <Text h5 semibold marginBottom={sizes.xs} style={{color: '#AD1457'}}>
                  Create Purchase{`\n`}Quote
                </Text>
                <Text p size={12} style={{color: '#F48FB1'}}>
                  New Quote Request
                </Text>
              </Block>
            </Pressable>
          )}

          {/* Purchase Quote List Card */}
          {permissions.canAccessPurchaseQuoteList && (
            <Pressable
              onPress={() => handleCardPress('PurchaseQuoteList')}
              style={({pressed}) => [{
                width: '48%',
                opacity: pressed ? 0.7 : 1,
              }]}>
              <Block
                card
                flex={0}
                marginBottom={sizes.sm}
                padding={sizes.sm}
                style={{backgroundColor: '#E0F2F1'}}>
                <Block
                  flex={0}
                  radius={sizes.s}
                  padding={sizes.s}
                  marginBottom={sizes.s}
                  style={{backgroundColor: '#009688', alignSelf: 'flex-start'}}>
                  <Ionicons name="document-text-outline" size={24} color="#FFFFFF" />
                </Block>
                <Text h5 semibold marginBottom={sizes.xs} style={{color: '#00695C'}}>
                  Purchase Quote{`\n`}List
                </Text>
                <Text p size={12} style={{color: '#4DB6AC'}}>
                  View All Quotes
                </Text>
              </Block>
            </Pressable>
          )}

          {/* Purchase Quote Approval Card */}
          {permissions.canAccessPurchaseQuoteApproval && (
            <Pressable
              onPress={() => handleCardPress('PurchaseQuoteApproval')}
              style={({pressed}) => [{
                width: '48%',
                opacity: pressed ? 0.7 : 1,
              }]}>
              <Block
                card
                flex={0}
                marginBottom={sizes.sm}
                padding={sizes.sm}
                style={{backgroundColor: '#F0F4C3'}}>
                <Block
                  flex={0}
                  radius={sizes.s}
                  padding={sizes.s}
                  marginBottom={sizes.s}
                  style={{backgroundColor: '#827717', alignSelf: 'flex-start'}}>
                  <Ionicons name="checkmark-done-circle-outline" size={24} color="#FFFFFF" />
                </Block>
                <Text h5 semibold marginBottom={sizes.xs} style={{color: '#558B2F'}}>
                  Purchase Quote{`\n`}Approve
                </Text>
                <Text p size={12} style={{color: '#AED581'}}>
                  Review Quotes
                </Text>
              </Block>
            </Pressable>
          )}

          {/* Purchase Order Cards */}
          {/* Create Purchase Order Card */}
          {permissions.canAccessCreatePurchaseOrder && (
            <Pressable
              onPress={() => handleCardPress('PurchaseOrderCreate')}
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
                  style={{backgroundColor: '#1976D2', alignSelf: 'flex-start'}}>
                  <Ionicons name="document-text" size={24} color="#FFFFFF" />
                </Block>
                <Text h5 semibold marginBottom={sizes.xs} style={{color: '#0D47A1'}}>
                  Create Purchase{`\n`}Order
                </Text>
                <Text p size={12} style={{color: '#64B5F6'}}>
                  New PO
                </Text>
              </Block>
            </Pressable>
          )}

          {/* Purchase Order List Card */}
          {permissions.canAccessPurchaseOrderList && (
            <Pressable
              onPress={() => handleCardPress('PurchaseOrderList')}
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
                  style={{backgroundColor: '#7B1FA2', alignSelf: 'flex-start'}}>
                  <Ionicons name="list" size={24} color="#FFFFFF" />
                </Block>
                <Text h5 semibold marginBottom={sizes.xs} style={{color: '#4A148C'}}>
                  Purchase Order{`\n`}List
                </Text>
                <Text p size={12} style={{color: '#BA68C8'}}>
                  View All POs
                </Text>
              </Block>
            </Pressable>
          )}

          {/* Purchase Order Approval Card */}
          {permissions.canAccessPurchaseOrderApproval && (
            <Pressable
              onPress={() => handleCardPress('PurchaseOrderApproval')}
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
                  style={{backgroundColor: '#E65100', alignSelf: 'flex-start'}}>
                  <Ionicons name="shield-checkmark" size={24} color="#FFFFFF" />
                </Block>
                <Text h5 semibold marginBottom={sizes.xs} style={{color: '#BF360C'}}>
                  Purchase Order{`\n`}Approve
                </Text>
                <Text p size={12} style={{color: '#FF9800'}}>
                  Review POs
                </Text>
              </Block>
            </Pressable>
          )}
        </Block>
      </Block>
    </Block>
  );
};

export default PurchaseManagement;
