import React, {useEffect, useRef, useState} from 'react';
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

const SchemeManagement = () => {
  const navigation = useNavigation<any>();
  const {sizes} = useTheme();
  const {statusBarHeight, bottomBarHeight} = useAppInsets();
  const [permissions, setPermissions] = useState({
    canAccessSchemeListing: false,
    canAccessSchemeCreation: false,
    canAccessSchemeApprovalL1: false,
    canAccessSchemeApprovalL2: false,
  });

  useEffect(() => {
    const loadPermissions = async () => {
      await PermissionService.loadEmployeeAccess();

      const nextPermissions = {
        canAccessSchemeListing: PermissionService.canAccessSchemeListing(),
        canAccessSchemeCreation: PermissionService.canAccessSchemeCreation(),
        canAccessSchemeApprovalL1: PermissionService.canAccessSchemeApprovalL1(),
        canAccessSchemeApprovalL2: PermissionService.canAccessSchemeApprovalL2(),
      };

      setPermissions(nextPermissions);

      console.log('[SchemeManagement] permissions', {
        ...nextPermissions,
        groupType: PermissionService.getGroupType(),
        position: PermissionService.getPositionName(),
      });
    };

    loadPermissions();
  }, []);

  const handleCardPress = (screen: string) => {
    navigation.navigate(screen);
  };

  return (
    <LinearGradient colors={['#14532d', '#166534', '#064e3b']} style={styles.gradient}>
      <View style={{flex: 1}}>
        <Block
          flex={0}
          row
          align="center"
          paddingHorizontal={sizes.padding}
          style={[styles.header, {paddingTop: statusBarHeight + 14, paddingBottom: 14}]}>
          <Pressable onPress={() => navigation.goBack()} style={styles.backBtn}>
            <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
          </Pressable>
          <View style={styles.headerIcon}>
            <Ionicons name="pricetags-outline" size={20} color="#FFFFFF" />
          </View>
          <Block flex={1} marginLeft={10}>
            <Text h5 semibold style={{color: '#FFFFFF'}}>Scheme Management</Text>
            <Text size={11} style={{color: 'rgba(255,255,255,0.68)'}}>Manage scheme listing, creation, and approvals</Text>
          </Block>
        </Block>

        <Block
          scroll
          paddingHorizontal={sizes.padding}
          paddingTop={sizes.sm}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{paddingBottom: sizes.l + bottomBarHeight}}>

          <Block flex={0} marginTop={sizes.sm}>
            <Text h5 semibold marginBottom={sizes.s} style={{color: 'rgba(255,255,255,0.75)'}}>
              Scheme Workflows
            </Text>
          </Block>

          <Block row wrap="wrap" justify="space-between" flex={0}>
            {permissions.canAccessSchemeListing && (
              <ScaleCard onPress={() => handleCardPress('SchemesList')} style={{width: '48%'}}>
                <Block flex={0} marginBottom={sizes.sm} padding={sizes.sm} style={styles.glassCard}>
                  <View style={[styles.iconContainer, {backgroundColor: '#2563EB'}]}>
                    <Ionicons name="list-outline" size={24} color="#FFFFFF" />
                  </View>
                  <Text h5 semibold marginTop={sizes.xs} style={{color: '#FFFFFF'}}>
                    Scheme{`\n`}Listing
                  </Text>
                  <Text p size={12} style={{color: 'rgba(255,255,255,0.65)'}}>
                    View all schemes
                  </Text>
                </Block>
              </ScaleCard>
            )}

            {permissions.canAccessSchemeCreation && (
              <ScaleCard onPress={() => handleCardPress('SchemeCreate')} style={{width: '48%'}}>
                <Block flex={0} marginBottom={sizes.sm} padding={sizes.sm} style={styles.glassCard}>
                  <View style={[styles.iconContainer, {backgroundColor: '#F59E0B'}]}>
                    <Ionicons name="add-circle-outline" size={24} color="#FFFFFF" />
                  </View>
                  <Text h5 semibold marginTop={sizes.xs} style={{color: '#FFFFFF'}}>
                    Scheme{`\n`}Creation
                  </Text>
                  <Text p size={12} style={{color: 'rgba(255,255,255,0.65)'}}>
                    Create a new scheme
                  </Text>
                </Block>
              </ScaleCard>
            )}

            {permissions.canAccessSchemeApprovalL1 && (
              <ScaleCard onPress={() => handleCardPress('SchemeApprovalL1')} style={{width: '48%'}}>
                <Block flex={0} marginBottom={sizes.sm} padding={sizes.sm} style={styles.glassCard}>
                  <View style={[styles.iconContainer, {backgroundColor: '#8B5CF6'}]}>
                    <Ionicons name="checkmark-done-outline" size={24} color="#FFFFFF" />
                  </View>
                  <Text h5 semibold marginTop={sizes.xs} style={{color: '#FFFFFF'}}>
                    Scheme Approval{`\n`}L1
                  </Text>
                  <Text p size={12} style={{color: 'rgba(255,255,255,0.65)'}}>
                    First-level review
                  </Text>
                </Block>
              </ScaleCard>
            )}

            {permissions.canAccessSchemeApprovalL2 && (
              <ScaleCard onPress={() => handleCardPress('SchemeApprovalL2')} style={{width: '48%'}}>
                <Block flex={0} marginBottom={sizes.sm} padding={sizes.sm} style={styles.glassCard}>
                  <View style={[styles.iconContainer, {backgroundColor: '#EC4899'}]}>
                    <Ionicons name="shield-checkmark-outline" size={24} color="#FFFFFF" />
                  </View>
                  <Text h5 semibold marginTop={sizes.xs} style={{color: '#FFFFFF'}}>
                    Scheme Approval{`\n`}L2
                  </Text>
                  <Text p size={12} style={{color: 'rgba(255,255,255,0.65)'}}>
                    Final approval queue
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

const styles = StyleSheet.create({
  gradient: {flex: 1},
  header: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.16)',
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
    backgroundColor: '#10B981',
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

export default SchemeManagement;
