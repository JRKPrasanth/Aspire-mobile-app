import React, {useMemo, useState} from 'react';
import {Animated, Pressable, StyleSheet, View} from 'react-native';
import {useFocusEffect, useNavigation} from '@react-navigation/core';
import {Ionicons} from '@expo/vector-icons';
import {LinearGradient} from 'expo-linear-gradient';

import {useTheme} from '../hooks';
import {useAppInsets} from '../hooks/useAppInsets';
import {Block, Text} from '../components';
import PermissionService from '../services/permissionService';

// Keep future QC workflows implemented but hidden until they are approved for rollout.
const ENABLE_FUTURE_QUALITY_WORKFLOWS = false;

const ScaleCard = ({
  onPress,
  style,
  children,
}: {
  onPress: () => void;
  style?: any;
  children: React.ReactNode;
}) => {
  const scale = React.useRef(new Animated.Value(1)).current;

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

const QualityManagement = () => {
  const navigation = useNavigation();
  const {sizes} = useTheme();
  const {statusBarHeight, bottomBarHeight} = useAppInsets();
  const [permissions, setPermissions] = useState({
    createPurchaseQc: false,
    purchaseQcList: false,
    productionQc: false,
    qaApproval: false,
    productionQcView: false,
    qualityIndent: false,
    purchaseMove: false,
    productionMove: false,
  });

  useFocusEffect(
    React.useCallback(() => {
      let active = true;

      const loadPermissions = async () => {
        await PermissionService.loadEmployeeAccess();
        if (!active) {
          return;
        }

        setPermissions({
          createPurchaseQc: PermissionService.canAccessCreatePurchaseQc(),
          purchaseQcList: PermissionService.canAccessPurchaseQcList(),
          productionQc: PermissionService.canAccessProductionQc(),
          qaApproval: PermissionService.canAccessQaApproval(),
          productionQcView: PermissionService.canAccessProductionQcView(),
          qualityIndent: PermissionService.canAccessQualityIndent(),
          purchaseMove: PermissionService.canAccessPurchaseMove(),
          productionMove: PermissionService.canAccessProductionMove(),
        });
      };

      loadPermissions();

      return () => {
        active = false;
      };
    }, [])
  );

  const cards = useMemo(
    () => [
      {
        title: 'Create Purchase QC',
        description: 'Select a pending GRN and record quality results',
        icon: 'add-circle-outline' as const,
        color: '#0EA5E9',
        route: 'QcWorkflowSourceList',
        params: {
          workflow: 'purchaseQc',
          title: 'Purchase QC',
          subtitle: 'GRN items pending quality check',
          headerTitle: 'Create Purchase QC',
          actionMode: 'create',
        },
        show: permissions.createPurchaseQc,
      },
      {
        title: 'Purchase QC List',
        description: 'View drafts, initiated QC and pending approvals',
        icon: 'list-outline' as const,
        color: '#0369A1',
        route: 'PurchaseQcWorkflow',
        params: undefined,
        show: permissions.purchaseQcList,
      },
      {
        title: 'Production QC',
        description: 'Pending production QC queue',
        icon: 'construct-outline' as const,
        color: '#14B8A6',
        route: 'ProductionQcWorkflow',
        params: undefined,
        show: permissions.productionQc,
      },
      {
        title: 'QA Approval',
        description: 'Completed QC approval queue',
        icon: 'checkmark-done-outline' as const,
        color: '#0D9488',
        route: 'ProductionQcApprovalQueue',
        params: undefined,
        show: permissions.qaApproval,
      },
      {
        title: 'Production QC View',
        description: 'Saved production QC records',
        icon: 'eye-outline' as const,
        color: '#0F766E',
        route: 'ProductionQcViewWorkflow',
        params: undefined,
        show: permissions.productionQcView,
      },
      {
        title: 'Quality Indent',
        description: 'Indent and issue tracking',
        icon: 'document-text-outline' as const,
        color: '#F59E0B',
        route: 'QualityIndentWorkflow',
        params: undefined,
        show: ENABLE_FUTURE_QUALITY_WORKFLOWS && permissions.qualityIndent,
      },
      {
        title: 'Purchase Move',
        description: 'Move purchase items to stock',
        icon: 'cube-outline' as const,
        color: '#8B5CF6',
        route: 'PurchaseMoveWorkflow',
        params: undefined,
        show: ENABLE_FUTURE_QUALITY_WORKFLOWS && permissions.purchaseMove,
      },
      {
        title: 'Production Move',
        description: 'Move production output',
        icon: 'archive-outline' as const,
        color: '#EF4444',
        route: 'ProductionMoveWorkflow',
        params: undefined,
        show: ENABLE_FUTURE_QUALITY_WORKFLOWS && permissions.productionMove,
      },
    ],
    [permissions]
  );

  const visibleCards = cards.filter(card => card.show);

  return (
    <LinearGradient colors={['#4a1626', '#243b53', '#111827']} style={styles.gradient}>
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
            <Ionicons name="shield-checkmark-outline" size={20} color="#FFFFFF" />
          </View>
          <Block flex={1} marginLeft={10}>
            <Text h5 semibold style={{color: '#FFFFFF'}}>
              Quality Management
            </Text>
            <Text size={11} style={{color: 'rgba(255,255,255,0.68)'}}>
              QC, indent and move-to-inventory workflows
            </Text>
          </Block>
        </Block>

        <Block scroll paddingHorizontal={sizes.padding} showsVerticalScrollIndicator={false} contentContainerStyle={{paddingTop: sizes.sm, paddingBottom: sizes.l + bottomBarHeight}}>
          

          <Block flex={0} marginBottom={sizes.s}>
            <Text h5 semibold style={{color: 'rgba(255,255,255,0.82)'}}>
              Workflows
            </Text>
          </Block>

          <Block flex={0} row wrap="wrap" justify="space-between">
            {visibleCards.map(card => (
              <ScaleCard
                key={card.route}
                onPress={() => (navigation as any).navigate(card.route, card.params)}
                style={styles.cardColumn}>
                <Block flex={0} marginBottom={sizes.sm} padding={sizes.sm} style={styles.workflowCard}>
                  <View style={styles.cardTopRow}>
                    <View style={[styles.iconContainer, {backgroundColor: card.color}]}>
                      <Ionicons name={card.icon} size={22} color="#FFFFFF" />
                    </View>
                      {/* <View style={styles.cardTail}>
                        <Ionicons name="arrow-forward" size={16} color="#E2E8F0" />
                      </View> */}
                  </View>
                  <Text h5 semibold marginTop={sizes.xs} style={{color: '#FFFFFF'}}>
                    {card.title}
                  </Text>
                  <Text p size={12} style={styles.cardDescription}>
                    {card.description}
                  </Text>
                </Block>
              </ScaleCard>
            ))}
          </Block>

          {visibleCards.length === 0 ? (
            <Block flex={0} style={styles.emptyState}>
              <Text semibold style={{color: '#FFFFFF'}}>
                No quality workflow access
              </Text>
              <Text size={12} style={{color: 'rgba(255,255,255,0.65)', marginTop: 6}}>
                Enable purchase QC, production QC, indent or move menus for this user.
              </Text>
            </Block>
          ) : null}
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
    backgroundColor: '#BE123C',
    justifyContent: 'center',
    alignItems: 'center',
    marginRight: 10,
  },
  heroCard: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderColor: 'rgba(255,255,255,0.16)',
    borderWidth: 1,
    borderRadius: 20,
    padding: 18,
    marginBottom: 18,
  },
  heroFooter: {
    flexDirection: 'row',
    marginTop: 12,
  },
  heroPill: {
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 8,
    backgroundColor: 'rgba(15,23,42,0.55)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  workflowCard: {
    minHeight: 154,
    backgroundColor: 'rgba(255,255,255,0.1)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
    borderRadius: 20,
  },
  cardColumn: {
    width: '48%',
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  cardDescription: {
    color: 'rgba(255,255,255,0.65)',
    marginTop: 5,
    lineHeight: 17,
  },
  iconContainer: {
    width: 44,
    height: 44,
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  cardTail: {
    width: 30,
    height: 30,
    borderRadius: 10,
    backgroundColor: 'rgba(255,255,255,0.08)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyState: {
    marginTop: 6,
    padding: 16,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.14)',
    backgroundColor: 'rgba(255,255,255,0.06)',
  },
});

export default QualityManagement;
