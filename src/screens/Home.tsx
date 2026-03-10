import React, {useState, useEffect} from 'react';
import {Pressable} from 'react-native';
import {useNavigation} from '@react-navigation/core';
import {Ionicons} from '@expo/vector-icons';

import {useTheme, useTranslation} from '../hooks/';
import {Block, Input, Text} from '../components/';
import PermissionService from '../services/permissionService';

const Home = () => {
  const {t} = useTranslation();
  const navigation = useNavigation();
  const {colors, sizes} = useTheme();

  // Permission states
  const [canAccessLeaveManagement, setCanAccessLeaveManagement] = useState(false);
  const [canAccessSalesManagement, setCanAccessSalesManagement] = useState(false);
  const [canAccessPurchaseManagement, setCanAccessPurchaseManagement] = useState(false);

  // Load permissions on component mount
  useEffect(() => {
    const loadPermissions = async () => {
      await PermissionService.loadEmployeeAccess();
      
      const leaveAccess = PermissionService.canAccessLeaveManagement();
      const salesAccess = PermissionService.canAccessSalesManagement();
      const purchaseAccess = PermissionService.canAccessPurchaseManagement();
      
      setCanAccessLeaveManagement(leaveAccess);
      setCanAccessSalesManagement(salesAccess);
      setCanAccessPurchaseManagement(purchaseAccess);
      
      console.log('🏠 Home Permissions:', {
        leaveManagement: leaveAccess,
        salesManagement: salesAccess,
        purchaseManagement: purchaseAccess,
      });
    };

    loadPermissions();
  }, []);

  const handleCardPress = (screen: string) => {
    navigation.navigate(screen as never);
  };

  return (
    <Block>
      {/* search input */}
      {/* <Block color={colors.card} flex={0} padding={sizes.padding}>
        <Input search placeholder={t('common.search')} />
      </Block> */}

      {/* Dashboard - Parent Cards */}
      <Block
        scroll
        paddingHorizontal={sizes.padding}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{paddingBottom: sizes.l}}>
        
        <Block marginTop={sizes.sm}>
          {/* Leave Management Parent Card - Only if user has access */}
          {canAccessLeaveManagement && (
            <Pressable
              onPress={() => handleCardPress('LeaveManagement')}
              style={({pressed}) => [{
                opacity: pressed ? 0.7 : 1,
              }]}>
              <Block
                card
                flex={0}
                marginBottom={sizes.sm}
                padding={sizes.m}
                style={{backgroundColor: '#E8F5E9'}}>
                <Block row align="center">
                  <Block
                    flex={0}
                    radius={sizes.s}
                    padding={sizes.sm}
                    marginRight={sizes.sm}
                    style={{backgroundColor: '#4CAF50'}}>
                    <Ionicons name="calendar" size={32} color="#FFFFFF" />
                  </Block>
                  <Block flex={1}>
                    <Text h4 semibold marginBottom={sizes.xs} style={{color: '#2E7D32'}}>
                      Leave Management
                    </Text>
                    <Text p size={13} style={{color: '#66BB6A'}}>
                      View leave balances, approvals & requests
                    </Text>
                  </Block>
                  <Ionicons name="chevron-forward" size={24} color="#2E7D32" />
                </Block>
              </Block>
            </Pressable>
          )}

          {/* Sales Management Parent Card - Only if user has access */}
          {canAccessSalesManagement && (
            <Pressable
              onPress={() => handleCardPress('SalesManagement')}
              style={({pressed}) => [{
                opacity: pressed ? 0.7 : 1,
              }]}>
              <Block
                card
                flex={0}
                marginBottom={sizes.sm}
                padding={sizes.m}
                style={{backgroundColor: '#E3F2FD'}}>
                <Block row align="center">
                  <Block
                    flex={0}
                    radius={sizes.s}
                    padding={sizes.sm}
                    marginRight={sizes.sm}
                    style={{backgroundColor: '#2196F3'}}>
                    <Ionicons name="cart" size={32} color="#FFFFFF" />
                  </Block>
                  <Block flex={1}>
                    <Text h4 semibold marginBottom={sizes.xs} style={{color: '#1565C0'}}>
                      Sales Management
                    </Text>
                    <Text p size={13} style={{color: '#64B5F6'}}>
                      Create orders, approve & view order list
                    </Text>
                  </Block>
                  <Ionicons name="chevron-forward" size={24} color="#1565C0" />
                </Block>
              </Block>
            </Pressable>
          )}

          {/* Purchase Management Parent Card - Always visible for now */}
          {canAccessPurchaseManagement && (
            <Pressable
              onPress={() => handleCardPress('PurchaseManagement')}
              style={({pressed}) => [{
                opacity: pressed ? 0.7 : 1,
              }]}>
              <Block
                card
                flex={0}
                marginBottom={sizes.sm}
                padding={sizes.m}
                style={{backgroundColor: '#FCE4EC'}}>
                <Block row align="center">
                  <Block
                    flex={0}
                    radius={sizes.s}
                    padding={sizes.sm}
                    marginRight={sizes.sm}
                    style={{backgroundColor: '#E91E63'}}>
                    <Ionicons name="document" size={32} color="#FFFFFF" />
                  </Block>
                  <Block flex={1}>
                    <Text h4 semibold marginBottom={sizes.xs} style={{color: '#AD1457'}}>
                      Purchase Management
                    </Text>
                    <Text p size={13} style={{color: '#F48FB1'}}>
                      Create quotes, approve & view quote list
                    </Text>
                  </Block>
                  <Ionicons name="chevron-forward" size={24} color="#AD1457" />
                </Block>
              </Block>
            </Pressable>
          )}

          {/* Profile Parent Card - Always visible */}
          <Pressable
            onPress={() => handleCardPress('Profile')}
            style={({pressed}) => [{
              opacity: pressed ? 0.7 : 1,
            }]}>
            <Block
              card
              flex={0}
              marginBottom={sizes.sm}
              padding={sizes.m}
              style={{backgroundColor: '#F3E5F5'}}>
              <Block row align="center">
                <Block
                  flex={0}
                  radius={sizes.s}
                  padding={sizes.sm}
                  marginRight={sizes.sm}
                  style={{backgroundColor: '#9C27B0'}}>
                  <Ionicons name="person" size={32} color="#FFFFFF" />
                </Block>
                <Block flex={1}>
                  <Text h4 semibold marginBottom={sizes.xs} style={{color: '#6A1B9A'}}>
                    Profile
                  </Text>
                  <Text p size={13} style={{color: '#BA68C8'}}>
                    View employee details & information
                  </Text>
                </Block>
                <Ionicons name="chevron-forward" size={24} color="#6A1B9A" />
              </Block>
            </Block>
          </Pressable>
        </Block>
      </Block>
    </Block>
  );
};

export default Home;