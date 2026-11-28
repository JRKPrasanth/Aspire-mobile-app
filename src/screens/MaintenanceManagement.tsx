import React, {useEffect, useRef, useState} from 'react';
import {Animated, Pressable, StyleSheet, View} from 'react-native';
import {useNavigation} from '@react-navigation/core';
import {Ionicons} from '@expo/vector-icons';
import {LinearGradient} from 'expo-linear-gradient';

import {useTheme} from '../hooks';
import {useAppInsets} from '../hooks/useAppInsets';
import {Block, Text} from '../components';
import PermissionService from '../services/permissionService';

const ScaleCard = ({
  onPress,
  style,
  children,
}: {
  onPress: () => void;
  style?: any;
  children: React.ReactNode;
}) => {
  const scale = useRef(new Animated.Value(1)).current;

  return (
    <Pressable
      onPress={onPress}
      onPressIn={() =>
        Animated.spring(scale, {
          toValue: 1.04,
          useNativeDriver: true,
          speed: 50,
          bounciness: 5,
        }).start()
      }
      onPressOut={() =>
        Animated.spring(scale, {
          toValue: 1,
          useNativeDriver: true,
          speed: 50,
          bounciness: 5,
        }).start()
      }
      style={style}>
      <Animated.View style={{transform: [{scale}]}}>{children}</Animated.View>
    </Pressable>
  );
};

const MaintenanceManagement = () => {
  const navigation = useNavigation();
  const {sizes} = useTheme();
  const {statusBarHeight, bottomBarHeight} = useAppInsets();
  const [permissions, setPermissions] = useState({
    canManualActivity: false,
    canCreate: false,
    canList: false,
  });

  useEffect(() => {
    const loadPermissions = async () => {
      await PermissionService.loadEmployeeAccess();

      const canManualActivity = PermissionService.canAccessManualActivity();
      const canCreate = PermissionService.canAccessManualActivityCreate();
      const canList = PermissionService.canAccessManualActivityList();

      setPermissions({canManualActivity, canCreate, canList});
    };

    loadPermissions();
  }, []);

  const handleCardPress = (screen: string) => {
    navigation.navigate(screen as never);
  };

  return (
    <LinearGradient colors={['#0f766e', '#0f3d56', '#1f2937']} style={styles.gradient}>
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
            <Ionicons name="build-outline" size={20} color="#FFFFFF" />
          </View>
          <Block flex={1} marginLeft={10}>
            <Text h5 semibold style={{color: '#FFFFFF'}}>
              Maintenance Management
            </Text>
            <Text size={11} style={{color: 'rgba(255,255,255,0.65)'}}>
              Manual activity create and list
            </Text>
          </Block>
        </Block>

        <Block
          scroll
          paddingHorizontal={sizes.padding}
          paddingTop={sizes.sm}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{paddingBottom: sizes.l + bottomBarHeight}}>
          {permissions.canManualActivity && (
            <>
              <Block flex={0} marginTop={sizes.sm}>
                <Text h5 semibold marginBottom={sizes.s} style={{color: 'rgba(255,255,255,0.75)'}}>
                  Manual Activity
                </Text>
              </Block>

              <Block row wrap="wrap" justify="space-between" flex={0}>
                {permissions.canCreate && (
                  <ScaleCard
                    onPress={() => handleCardPress('ManualActivityForm')}
                    style={{width: '48%'}}>
                    <Block flex={0} marginBottom={sizes.sm} padding={sizes.sm} style={styles.glassCard}>
                      <View style={[styles.iconContainer, {backgroundColor: '#14B8A6'}]}>
                        <Ionicons name="add-circle-outline" size={24} color="#FFFFFF" />
                      </View>
                      <Text h5 semibold marginTop={sizes.xs} style={{color: '#FFFFFF'}}>
                        Create MA
                      </Text>
                      <Text p size={12} style={{color: 'rgba(255,255,255,0.65)'}}>
                        New manual activity
                      </Text>
                    </Block>
                  </ScaleCard>
                )}

                {permissions.canList && (
                  <ScaleCard
                    onPress={() => handleCardPress('ManualActivityList')}
                    style={{width: '48%'}}>
                    <Block flex={0} marginBottom={sizes.sm} padding={sizes.sm} style={styles.glassCard}>
                      <View style={[styles.iconContainer, {backgroundColor: '#0EA5E9'}]}>
                        <Ionicons name="list-outline" size={24} color="#FFFFFF" />
                      </View>
                      <Text h5 semibold marginTop={sizes.xs} style={{color: '#FFFFFF'}}>
                        Activity List
                      </Text>
                      <Text p size={12} style={{color: 'rgba(255,255,255,0.65)'}}>
                        View and edit entries
                      </Text>
                    </Block>
                  </ScaleCard>
                )}
              </Block>
            </>
          )}
        </Block>
      </View>
    </LinearGradient>
  );
};

const styles = StyleSheet.create({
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
    backgroundColor: '#0D9488',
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

export default MaintenanceManagement;
