import React, {useState, useCallback, useRef} from 'react';
import {
  Pressable,
  StyleSheet,
  View,
  Animated,
  ActivityIndicator,
  RefreshControl,
} from 'react-native';
import {useNavigation, useFocusEffect} from '@react-navigation/core';
import {Ionicons} from '@expo/vector-icons';
import {LinearGradient} from 'expo-linear-gradient';

import {useTheme} from '../hooks/';
import {useAppInsets} from '../hooks/useAppInsets';
import {Block, Text} from '../components/';
import MrpService from '../services/MrpService';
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
      style={style}
    >
      <Animated.View style={{transform: [{scale}]}}>{children}</Animated.View>
    </Pressable>
  );
};

interface WipStats {
  pending_plans: number;
  approved_plans: number;
  active_job_cards: number;
}

const WipManagement = () => {
  const navigation = useNavigation();
  const {sizes} = useTheme();
  const {statusBarHeight, bottomBarHeight} = useAppInsets();

  const [stats, setStats] = useState<WipStats>({
    pending_plans: 0,
    approved_plans: 0,
    active_job_cards: 0,
  });
  const [permissions, setPermissions] = useState({
    createWorkOrder: false,
    workOrderList: false,
    createMrp: false,
    mrpList: false,
    planApprovalQueue: false,
    createJobCard: false,
    jobCardList: false,
    issueProd: false,
    issuePack: false,
    receiveProd: false,
    receivePack: false,
    packingStatus: false,
    completeProd: false,
    completePack: false,
    employeeMyWork: false,
    employeeTeamBoard: false,
    employeeWorkCreate: false,
    employeeProductionWorkCreate: false,
    employeeWorkValidate: false,
    employeeWorkReports: false,
    employeeMyWorkReport: false,
  });
  const [isManagement, setIsManagement] = useState(false);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);

  const loadPermissions = async () => {
    await PermissionService.loadEmployeeAccess();
    setPermissions({
      createWorkOrder: PermissionService.canAccessCreateWorkOrder(),
      workOrderList: PermissionService.canAccessWorkOrderList(),
      createMrp: PermissionService.canAccessCreateMrp(),
      mrpList: PermissionService.canAccessMrpList(),
      planApprovalQueue: PermissionService.canAccessPlanApprovalQueue(),
      createJobCard: PermissionService.canAccessCreateJobCard(),
      jobCardList: PermissionService.canAccessJobCardList(),
      issueProd: PermissionService.canAccessIssueProd(),
      issuePack: PermissionService.canAccessIssuePack(),
      receiveProd: PermissionService.canAccessReceiveProd(),
      receivePack: PermissionService.canAccessReceivePack(),
      packingStatus: PermissionService.canAccessPackingStatus(),
      completeProd: PermissionService.canAccessCompleteProd(),
      completePack: PermissionService.canAccessCompletePack(),
      employeeMyWork: PermissionService.canAccessEmployeeMyWork(),
      employeeTeamBoard: PermissionService.canAccessEmployeeTeamBoard(),
      employeeWorkCreate: PermissionService.canAccessEmployeeWorkCreate(),
      employeeProductionWorkCreate: PermissionService.canAccessEmployeeProductionWorkCreate(),
      employeeWorkValidate: PermissionService.canAccessEmployeeWorkValidate(),
      employeeWorkReports: PermissionService.canAccessEmployeeWorkReports(),
      employeeMyWorkReport: PermissionService.canAccessMyWorkReport(),
    });
  };

  const fetchStats = async () => {
    try {
      const res = await MrpService.getWipStats();
      const data = res?.data;
      if (data?.stats) {
        setStats({
          pending_plans: data.stats.pending_plans ?? 0,
          approved_plans: data.stats.approved_plans ?? 0,
          active_job_cards: data.stats.active_job_cards ?? 0,
        });
        setIsManagement(data.is_management ?? false);
      }
    } catch (e) {
      // silent
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useFocusEffect(
    useCallback(() => {
      const loadPage = async () => {
        setLoading(true);
        await loadPermissions();
        await fetchStats();
      };

      loadPage();
    }, []),
  );

  const onRefresh = async () => {
    setRefreshing(true);
    await loadPermissions();
    await fetchStats();
  };

  const go = (screen: string) => navigation.navigate(screen as never);
  const showWorkOrders =
    permissions.createWorkOrder || permissions.workOrderList;
  const showMrpPlans = permissions.createMrp || permissions.mrpList;
  const showPlanApproval = permissions.planApprovalQueue;
  const showJobCards = permissions.createJobCard || permissions.jobCardList;
  const showMaterialIssue = permissions.issueProd || permissions.issuePack;
  const showMaterialReceive =
    permissions.receiveProd || permissions.receivePack;
  const showPackingStoreMove = permissions.packingStatus;
  const showJobCompletion =
    permissions.completeProd || permissions.completePack;
  const showEmployeeWorkTracking =
    permissions.employeeMyWork ||
    permissions.employeeMyWorkReport ||
    (
      permissions.employeeTeamBoard ||
      permissions.employeeWorkCreate ||
      permissions.employeeProductionWorkCreate ||
      permissions.employeeWorkValidate ||
      permissions.employeeWorkReports);

  return (
    <LinearGradient
      colors={['#4a1d96', '#1e3a8a', '#312e81']}
      style={wipStyles.gradient}
    >
      <View style={{flex: 1}}>
        <Block
          flex={0}
          row
          align="center"
          paddingHorizontal={sizes.padding}
          style={[
            wipStyles.header,
            {paddingTop: statusBarHeight + 14, paddingBottom: 14},
          ]}
        >
          <Pressable
            onPress={() => navigation.goBack()}
            style={wipStyles.backBtn}
          >
            <Ionicons name="arrow-back" size={22} color="#FFFFFF" />
          </Pressable>
          <View style={[wipStyles.headerIcon, {backgroundColor: '#EF4444'}]}>
            <Ionicons name="construct-outline" size={20} color="#FFFFFF" />
          </View>
          <Block flex={1} marginLeft={10}>
            <Text h5 semibold style={{color: '#FFFFFF'}}>
              Work In Progress
            </Text>
            <Text size={11} style={{color: 'rgba(255,255,255,0.6)'}}>
              {isManagement
                ? 'Management � Full Access'
                : 'Manage production workflow'}
            </Text>
          </Block>
        </Block>

        <Block
          scroll
          paddingHorizontal={sizes.padding}
          paddingTop={sizes.sm}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{paddingBottom: sizes.l + bottomBarHeight}}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={onRefresh}
              tintColor="rgba(255,255,255,0.5)"
            />
          }
        >
          {loading ? (
            <ActivityIndicator
              color="rgba(255,255,255,0.6)"
              style={{marginVertical: 20}}
            />
          ) : (
            <Block row justify="space-between" flex={0} marginBottom={sizes.sm}>
              <View
                style={[
                  wipStyles.statCard,
                  {borderColor: 'rgba(245,158,11,0.4)'},
                ]}
              >
                <Ionicons name="time-outline" size={18} color="#F59E0B" />
                <Text bold size={22} style={{color: '#F59E0B', marginTop: 4}}>
                  {stats.pending_plans}
                </Text>
                <Text
                  size={10}
                  style={{
                    color: 'rgba(255,255,255,0.5)',
                    textAlign: 'center',
                    marginTop: 2,
                  }}
                >
                  Pending Plans
                </Text>
              </View>
              <View
                style={[
                  wipStyles.statCard,
                  {borderColor: 'rgba(16,185,129,0.4)'},
                ]}
              >
                <Ionicons
                  name="checkmark-done-outline"
                  size={18}
                  color="#10B981"
                />
                <Text bold size={22} style={{color: '#10B981', marginTop: 4}}>
                  {stats.approved_plans}
                </Text>
                <Text
                  size={10}
                  style={{
                    color: 'rgba(255,255,255,0.5)',
                    textAlign: 'center',
                    marginTop: 2,
                  }}
                >
                  Approved Plans
                </Text>
              </View>
              <View
                style={[
                  wipStyles.statCard,
                  {borderColor: 'rgba(99,102,241,0.4)'},
                ]}
              >
                <Ionicons name="layers-outline" size={18} color="#818CF8" />
                <Text bold size={22} style={{color: '#818CF8', marginTop: 4}}>
                  {stats.active_job_cards}
                </Text>
                <Text
                  size={10}
                  style={{
                    color: 'rgba(255,255,255,0.5)',
                    textAlign: 'center',
                    marginTop: 2,
                  }}
                >
                  Active Job Cards
                </Text>
              </View>
            </Block>
          )}

          {showEmployeeWorkTracking && (
            <Block flex={0} marginTop={sizes.sm}>
              <Text
                h5
                semibold
                marginBottom={sizes.s}
                style={{color: 'rgba(255,255,255,0.7)'}}
              >
                Employee Work Tracking
              </Text>
            </Block>
          )}
          {showEmployeeWorkTracking && (
            <Block row wrap="wrap" justify="space-between" flex={0}>
              {permissions.employeeMyWork && (
                <ScaleCard
                  onPress={() => go('EmployeeMyWork')}
                  style={{width: '48%'}}
                >
                  <Block
                    flex={0}
                    marginBottom={sizes.sm}
                    padding={sizes.sm}
                    style={wipStyles.glassCard}
                  >
                    <View
                      style={[
                        wipStyles.iconContainer,
                        {backgroundColor: '#10B981'},
                      ]}
                    >
                      <Ionicons
                        name="play-circle-outline"
                        size={24}
                        color="#FFFFFF"
                      />
                    </View>
                    <Text
                      h5
                      semibold
                      marginTop={sizes.xs}
                      style={{color: '#FFFFFF'}}
                    >
                      My Work
                    </Text>
                    <Text p size={12} style={{color: 'rgba(255,255,255,0.6)'}}>
                      Time & Quantity
                    </Text>
                  </Block>
                </ScaleCard>
              )}
              {permissions.employeeMyWorkReport && (
                <ScaleCard onPress={() => go('EmployeeMyWorkReport')} style={{width: '48%'}}>
                  <Block flex={0} marginBottom={sizes.sm} padding={sizes.sm} style={wipStyles.glassCard}>
                    <View style={[wipStyles.iconContainer, {backgroundColor: '#0891B2'}]}>
                      <Ionicons name="calendar-outline" size={24} color="#FFFFFF" />
                    </View>
                    <Text h5 semibold marginTop={sizes.xs} style={{color: '#FFFFFF'}}>
                      My Work Report
                    </Text>
                    <Text p size={12} style={{color: 'rgba(255,255,255,0.6)'}}>
                      History & upcoming
                    </Text>
                  </Block>
                </ScaleCard>
              )}
              {permissions.employeeTeamBoard && (
                <ScaleCard
                  onPress={() => go('EmployeeWorkTeamBoard')}
                  style={{width: '48%'}}
                >
                  <Block
                    flex={0}
                    marginBottom={sizes.sm}
                    padding={sizes.sm}
                    style={wipStyles.glassCard}
                  >
                    <View
                      style={[
                        wipStyles.iconContainer,
                        {backgroundColor: '#0EA5E9'},
                      ]}
                    >
                      <Ionicons
                        name="people-outline"
                        size={24}
                        color="#FFFFFF"
                      />
                    </View>
                    <Text
                      h5
                      semibold
                      marginTop={sizes.xs}
                      style={{color: '#FFFFFF'}}
                    >
                      Team Board
                    </Text>
                    <Text p size={12} style={{color: 'rgba(255,255,255,0.6)'}}>
                      Assign & Validate
                    </Text>
                  </Block>
                </ScaleCard>
              )}
              {permissions.employeeProductionWorkCreate && (
                <ScaleCard onPress={() => go('EmployeeProductionTaskCreate')} style={{width: '48%'}}>
                  <Block flex={0} marginBottom={sizes.sm} padding={sizes.sm} style={wipStyles.glassCard}>
                    <View style={[wipStyles.iconContainer, {backgroundColor: '#0D9488'}]}>
                      <Ionicons name="construct-outline" size={24} color="#FFFFFF" />
                    </View>
                    <Text h5 semibold marginTop={sizes.xs} style={{color: '#FFFFFF'}}>Production Work</Text>
                    <Text p size={12} style={{color: 'rgba(255,255,255,0.6)'}}>Assign job and employees</Text>
                  </Block>
                </ScaleCard>
              )}
              {permissions.employeeWorkCreate && (
                <ScaleCard
                  onPress={() => go('EmployeeWorkTaskCreate')}
                  style={{width: '48%'}}
                >
                  <Block
                    flex={0}
                    marginBottom={sizes.sm}
                    padding={sizes.sm}
                    style={wipStyles.glassCard}
                  >
                    <View
                      style={[
                        wipStyles.iconContainer,
                        {backgroundColor: '#F59E0B'},
                      ]}
                    >
                      <Ionicons
                        name="add-circle-outline"
                        size={24}
                        color="#FFFFFF"
                      />
                    </View>
                    <Text
                      h5
                      semibold
                      marginTop={sizes.xs}
                      style={{color: '#FFFFFF'}}
                    >
                      Create Work Task
                    </Text>
                    <Text p size={12} style={{color: 'rgba(255,255,255,0.6)'}}>
                      Job & Employee Assignment
                    </Text>
                  </Block>
                </ScaleCard>
              )}
              {permissions.employeeWorkValidate && (
                <ScaleCard
                  onPress={() => go('EmployeeWorkValidationQueue')}
                  style={{width: '48%'}}
                >
                  <Block
                    flex={0}
                    marginBottom={sizes.sm}
                    padding={sizes.sm}
                    style={wipStyles.glassCard}
                  >
                    <View
                      style={[
                        wipStyles.iconContainer,
                        {backgroundColor: '#EF4444'},
                      ]}
                    >
                      <Ionicons
                        name="shield-checkmark-outline"
                        size={24}
                        color="#FFFFFF"
                      />
                    </View>
                    <Text
                      h5
                      semibold
                      marginTop={sizes.xs}
                      style={{color: '#FFFFFF'}}
                    >
                      Validate Work
                    </Text>
                    <Text p size={12} style={{color: 'rgba(255,255,255,0.6)'}}>
                      Quantity & Final Review
                    </Text>
                  </Block>
                </ScaleCard>
              )}
              {permissions.employeeWorkReports && (
                <ScaleCard
                  onPress={() => go('EmployeeWorkReports')}
                  style={{width: '48%'}}
                >
                  <Block
                    flex={0}
                    marginBottom={sizes.sm}
                    padding={sizes.sm}
                    style={wipStyles.glassCard}
                  >
                    <View
                      style={[
                        wipStyles.iconContainer,
                        {backgroundColor: '#8B5CF6'},
                      ]}
                    >
                      <Ionicons
                        name="analytics-outline"
                        size={24}
                        color="#FFFFFF"
                      />
                    </View>
                    <Text
                      h5
                      semibold
                      marginTop={sizes.xs}
                      style={{color: '#FFFFFF'}}
                    >
                      Work Reports
                    </Text>
                    <Text p size={12} style={{color: 'rgba(255,255,255,0.6)'}}>
                      Time & Output
                    </Text>
                  </Block>
                </ScaleCard>
              )}
            </Block>
          )}

          {showWorkOrders && (
            <>
              <Block flex={0} marginTop={sizes.sm}>
                <Text
                  h5
                  semibold
                  marginBottom={sizes.s}
                  style={{color: 'rgba(255,255,255,0.7)'}}
                >
                  Work Orders
                </Text>
              </Block>
              <Block row wrap="wrap" justify="space-between" flex={0}>
                {permissions.createWorkOrder && (
                  <ScaleCard
                    onPress={() => go('WorkorderCreate')}
                    style={{width: '48%'}}
                  >
                    <Block
                      flex={0}
                      marginBottom={sizes.sm}
                      padding={sizes.sm}
                      style={wipStyles.glassCard}
                    >
                      <View
                        style={[
                          wipStyles.iconContainer,
                          {backgroundColor: '#6366F1'},
                        ]}
                      >
                        <Ionicons
                          name="add-circle-outline"
                          size={24}
                          color="#FFFFFF"
                        />
                      </View>
                      <Text
                        h5
                        semibold
                        marginTop={sizes.xs}
                        style={{color: '#FFFFFF'}}
                      >
                        Create WO
                      </Text>
                      <Text
                        p
                        size={12}
                        style={{color: 'rgba(255,255,255,0.6)'}}
                      >
                        New Work Order
                      </Text>
                    </Block>
                  </ScaleCard>
                )}
                {permissions.workOrderList && (
                  <ScaleCard
                    onPress={() => go('WorkorderList')}
                    style={{width: '48%'}}
                  >
                    <Block
                      flex={0}
                      marginBottom={sizes.sm}
                      padding={sizes.sm}
                      style={wipStyles.glassCard}
                    >
                      <View
                        style={[
                          wipStyles.iconContainer,
                          {backgroundColor: '#3B82F6'},
                        ]}
                      >
                        <Ionicons
                          name="list-outline"
                          size={24}
                          color="#FFFFFF"
                        />
                      </View>
                      <Text
                        h5
                        semibold
                        marginTop={sizes.xs}
                        style={{color: '#FFFFFF'}}
                      >
                        WO List
                      </Text>
                      <Text
                        p
                        size={12}
                        style={{color: 'rgba(255,255,255,0.6)'}}
                      >
                        View Work Orders
                      </Text>
                    </Block>
                  </ScaleCard>
                )}
              </Block>
            </>
          )}

          {showMrpPlans && (
            <>
              <Block flex={0} marginTop={sizes.sm}>
                <Text
                  h5
                  semibold
                  marginBottom={sizes.s}
                  style={{color: 'rgba(255,255,255,0.7)'}}
                >
                  MRP Plans
                </Text>
              </Block>
              <Block row wrap="wrap" justify="space-between" flex={0}>
                {permissions.createMrp && (
                  <ScaleCard
                    onPress={() => go('MrpCreate')}
                    style={{width: '48%'}}
                  >
                    <Block
                      flex={0}
                      marginBottom={sizes.sm}
                      padding={sizes.sm}
                      style={wipStyles.glassCard}
                    >
                      <View
                        style={[
                          wipStyles.iconContainer,
                          {backgroundColor: '#0EA5E9'},
                        ]}
                      >
                        <Ionicons
                          name="create-outline"
                          size={24}
                          color="#FFFFFF"
                        />
                      </View>
                      <Text
                        h5
                        semibold
                        marginTop={sizes.xs}
                        style={{color: '#FFFFFF'}}
                      >
                        Create MRP
                      </Text>
                      <Text
                        p
                        size={12}
                        style={{color: 'rgba(255,255,255,0.6)'}}
                      >
                        New MRP Plan
                      </Text>
                    </Block>
                  </ScaleCard>
                )}
                {permissions.mrpList && (
                  <ScaleCard
                    onPress={() => go('MrpList')}
                    style={{width: '48%'}}
                  >
                    <Block
                      flex={0}
                      marginBottom={sizes.sm}
                      padding={sizes.sm}
                      style={wipStyles.glassCard}
                    >
                      <View
                        style={[
                          wipStyles.iconContainer,
                          {backgroundColor: '#06B6D4'},
                        ]}
                      >
                        <Ionicons
                          name="document-text-outline"
                          size={24}
                          color="#FFFFFF"
                        />
                      </View>
                      <Text
                        h5
                        semibold
                        marginTop={sizes.xs}
                        style={{color: '#FFFFFF'}}
                      >
                        MRP List
                      </Text>
                      <Text
                        p
                        size={12}
                        style={{color: 'rgba(255,255,255,0.6)'}}
                      >
                        View MRP Plans
                      </Text>
                    </Block>
                  </ScaleCard>
                )}
              </Block>
            </>
          )}

          {showPlanApproval && (
            <>
              <Block flex={0} marginTop={sizes.sm}>
                <Text
                  h5
                  semibold
                  marginBottom={sizes.s}
                  style={{color: 'rgba(255,255,255,0.7)'}}
                >
                  Plan Approval
                </Text>
              </Block>
              <Block row wrap="wrap" justify="space-between" flex={0}>
                <ScaleCard
                  onPress={() => go('PlanApprovalList')}
                  style={{width: '48%'}}
                >
                  <Block
                    flex={0}
                    marginBottom={sizes.sm}
                    padding={sizes.sm}
                    style={wipStyles.glassCard}
                  >
                    <View
                      style={[
                        wipStyles.iconContainer,
                        {backgroundColor: '#F59E0B'},
                      ]}
                    >
                      <Ionicons
                        name="checkmark-circle-outline"
                        size={24}
                        color="#FFFFFF"
                      />
                    </View>
                    <Text
                      h5
                      semibold
                      marginTop={sizes.xs}
                      style={{color: '#FFFFFF'}}
                    >
                      Approval Queue
                    </Text>
                    <Text p size={12} style={{color: 'rgba(255,255,255,0.6)'}}>
                      {stats.pending_plans > 0
                        ? `${stats.pending_plans} pending`
                        : 'Approve Plans'}
                    </Text>
                  </Block>
                </ScaleCard>
              </Block>
            </>
          )}

          {showJobCards && (
            <>
              <Block flex={0} marginTop={sizes.sm}>
                <Text
                  h5
                  semibold
                  marginBottom={sizes.s}
                  style={{color: 'rgba(255,255,255,0.7)'}}
                >
                  Job Cards
                </Text>
              </Block>
              <Block row wrap="wrap" justify="space-between" flex={0}>
                {permissions.createJobCard && (
                  <ScaleCard
                    onPress={() => go('JobCardCreate')}
                    style={{width: '48%'}}
                  >
                    <Block
                      flex={0}
                      marginBottom={sizes.sm}
                      padding={sizes.sm}
                      style={wipStyles.glassCard}
                    >
                      <View
                        style={[
                          wipStyles.iconContainer,
                          {backgroundColor: '#10B981'},
                        ]}
                      >
                        <Ionicons
                          name="file-tray-full-outline"
                          size={24}
                          color="#FFFFFF"
                        />
                      </View>
                      <Text
                        h5
                        semibold
                        marginTop={sizes.xs}
                        style={{color: '#FFFFFF'}}
                      >
                        Create Job Card
                      </Text>
                      <Text
                        p
                        size={12}
                        style={{color: 'rgba(255,255,255,0.6)'}}
                      >
                        New Job Card
                      </Text>
                    </Block>
                  </ScaleCard>
                )}
                {permissions.jobCardList && (
                  <ScaleCard
                    onPress={() => go('JobCardList')}
                    style={{width: '48%'}}
                  >
                    <Block
                      flex={0}
                      marginBottom={sizes.sm}
                      padding={sizes.sm}
                      style={wipStyles.glassCard}
                    >
                      <View
                        style={[
                          wipStyles.iconContainer,
                          {backgroundColor: '#14B8A6'},
                        ]}
                      >
                        <Ionicons
                          name="albums-outline"
                          size={24}
                          color="#FFFFFF"
                        />
                      </View>
                      <Text
                        h5
                        semibold
                        marginTop={sizes.xs}
                        style={{color: '#FFFFFF'}}
                      >
                        Job Card List
                      </Text>
                      <Text
                        p
                        size={12}
                        style={{color: 'rgba(255,255,255,0.6)'}}
                      >
                        View Job Cards
                      </Text>
                    </Block>
                  </ScaleCard>
                )}
              </Block>
            </>
          )}

          {showMaterialIssue && (
            <>
              <Block flex={0} marginTop={sizes.sm}>
                <Text
                  h5
                  semibold
                  marginBottom={sizes.s}
                  style={{color: 'rgba(255,255,255,0.7)'}}
                >
                  Material Issue
                </Text>
              </Block>
              <Block row wrap="wrap" justify="space-between" flex={0}>
                {permissions.issueProd && (
                  <ScaleCard
                    onPress={() =>
                      (navigation as any).navigate('MaterialIssueList', {
                        type: 'production',
                        lockTab: true,
                      })
                    }
                    style={{width: '48%'}}
                  >
                    <Block
                      flex={0}
                      marginBottom={sizes.sm}
                      padding={sizes.sm}
                      style={wipStyles.glassCard}
                    >
                      <View
                        style={[
                          wipStyles.iconContainer,
                          {backgroundColor: '#0EA5E9'},
                        ]}
                      >
                        <Ionicons
                          name="cube-outline"
                          size={24}
                          color="#FFFFFF"
                        />
                      </View>
                      <Text
                        h5
                        semibold
                        marginTop={sizes.xs}
                        style={{color: '#FFFFFF'}}
                      >
                        Issue - Prod
                      </Text>
                      <Text
                        p
                        size={12}
                        style={{color: 'rgba(255,255,255,0.6)'}}
                      >
                        Production Materials
                      </Text>
                    </Block>
                  </ScaleCard>
                )}
                {permissions.issuePack && (
                  <ScaleCard
                    onPress={() =>
                      (navigation as any).navigate('MaterialIssueList', {
                        type: 'packing',
                        lockTab: true,
                      })
                    }
                    style={{width: '48%'}}
                  >
                    <Block
                      flex={0}
                      marginBottom={sizes.sm}
                      padding={sizes.sm}
                      style={wipStyles.glassCard}
                    >
                      <View
                        style={[
                          wipStyles.iconContainer,
                          {backgroundColor: '#7C3AED'},
                        ]}
                      >
                        <Ionicons
                          name="cube-outline"
                          size={24}
                          color="#FFFFFF"
                        />
                      </View>
                      <Text
                        h5
                        semibold
                        marginTop={sizes.xs}
                        style={{color: '#FFFFFF'}}
                      >
                        Issue - Pack
                      </Text>
                      <Text
                        p
                        size={12}
                        style={{color: 'rgba(255,255,255,0.6)'}}
                      >
                        Packing Materials
                      </Text>
                    </Block>
                  </ScaleCard>
                )}
              </Block>
            </>
          )}

          {showMaterialReceive && (
            <>
              <Block flex={0} marginTop={sizes.sm}>
                <Text
                  h5
                  semibold
                  marginBottom={sizes.s}
                  style={{color: 'rgba(255,255,255,0.7)'}}
                >
                  Material Receive
                </Text>
              </Block>
              <Block row wrap="wrap" justify="space-between" flex={0}>
                {permissions.receiveProd && (
                  <ScaleCard
                    onPress={() =>
                      (navigation as any).navigate('MaterialReceiveList', {
                        type: 'production',
                        lockTab: true,
                      })
                    }
                    style={{width: '48%'}}
                  >
                    <Block
                      flex={0}
                      marginBottom={sizes.sm}
                      padding={sizes.sm}
                      style={wipStyles.glassCard}
                    >
                      <View
                        style={[
                          wipStyles.iconContainer,
                          {backgroundColor: '#059669'},
                        ]}
                      >
                        <Ionicons
                          name="archive-outline"
                          size={24}
                          color="#FFFFFF"
                        />
                      </View>
                      <Text
                        h5
                        semibold
                        marginTop={sizes.xs}
                        style={{color: '#FFFFFF'}}
                      >
                        Receive - Prod
                      </Text>
                      <Text
                        p
                        size={12}
                        style={{color: 'rgba(255,255,255,0.6)'}}
                      >
                        Acknowledge Materials
                      </Text>
                    </Block>
                  </ScaleCard>
                )}
                {permissions.receivePack && (
                  <ScaleCard
                    onPress={() =>
                      (navigation as any).navigate('MaterialReceiveList', {
                        type: 'packing',
                        lockTab: true,
                      })
                    }
                    style={{width: '48%'}}
                  >
                    <Block
                      flex={0}
                      marginBottom={sizes.sm}
                      padding={sizes.sm}
                      style={wipStyles.glassCard}
                    >
                      <View
                        style={[
                          wipStyles.iconContainer,
                          {backgroundColor: '#0D9488'},
                        ]}
                      >
                        <Ionicons
                          name="archive-outline"
                          size={24}
                          color="#FFFFFF"
                        />
                      </View>
                      <Text
                        h5
                        semibold
                        marginTop={sizes.xs}
                        style={{color: '#FFFFFF'}}
                      >
                        Receive - Pack
                      </Text>
                      <Text
                        p
                        size={12}
                        style={{color: 'rgba(255,255,255,0.6)'}}
                      >
                        Acknowledge Materials
                      </Text>
                    </Block>
                  </ScaleCard>
                )}
              </Block>
            </>
          )}

          {showPackingStoreMove && (
            <>
              <Block flex={0} marginTop={sizes.sm}>
                <Text
                  h5
                  semibold
                  marginBottom={sizes.s}
                  style={{color: 'rgba(255,255,255,0.7)'}}
                >
                  Packing - Store Move
                </Text>
              </Block>
              <Block row wrap="wrap" justify="space-between" flex={0}>
                <ScaleCard
                  onPress={() => go('PackingJobCardStatus')}
                  style={{width: '48%'}}
                >
                  <Block
                    flex={0}
                    marginBottom={sizes.sm}
                    padding={sizes.sm}
                    style={wipStyles.glassCard}
                  >
                    <View
                      style={[
                        wipStyles.iconContainer,
                        {backgroundColor: '#8B5CF6'},
                      ]}
                    >
                      <Ionicons
                        name="swap-horizontal-outline"
                        size={24}
                        color="#FFFFFF"
                      />
                    </View>
                    <Text
                      h5
                      semibold
                      marginTop={sizes.xs}
                      style={{color: '#FFFFFF'}}
                    >
                      Packing Status
                    </Text>
                    <Text p size={12} style={{color: 'rgba(255,255,255,0.6)'}}>
                      Process Store Move
                    </Text>
                  </Block>
                </ScaleCard>
              </Block>
            </>
          )}

          {showJobCompletion && (
            <>
              <Block flex={0} marginTop={sizes.sm}>
                <Text
                  h5
                  semibold
                  marginBottom={sizes.s}
                  style={{color: 'rgba(255,255,255,0.7)'}}
                >
                  Job Card Completion
                </Text>
              </Block>
              <Block row wrap="wrap" justify="space-between" flex={0}>
                {permissions.completeProd && (
                  <ScaleCard
                    onPress={() =>
                      (navigation as any).navigate('JobCardCompletion', {
                        type: 'production',
                        lockTab: true,
                      })
                    }
                    style={{width: '48%'}}
                  >
                    <Block
                      flex={0}
                      marginBottom={sizes.sm}
                      padding={sizes.sm}
                      style={wipStyles.glassCard}
                    >
                      <View
                        style={[
                          wipStyles.iconContainer,
                          {backgroundColor: '#D97706'},
                        ]}
                      >
                        <Ionicons
                          name="checkmark-done-circle-outline"
                          size={24}
                          color="#FFFFFF"
                        />
                      </View>
                      <Text
                        h5
                        semibold
                        marginTop={sizes.xs}
                        style={{color: '#FFFFFF'}}
                      >
                        Complete - Prod
                      </Text>
                      <Text
                        p
                        size={12}
                        style={{color: 'rgba(255,255,255,0.6)'}}
                      >
                        Close Production JC
                      </Text>
                    </Block>
                  </ScaleCard>
                )}
                {permissions.completePack && (
                  <ScaleCard
                    onPress={() =>
                      (navigation as any).navigate('JobCardCompletion', {
                        type: 'packing',
                        lockTab: true,
                      })
                    }
                    style={{width: '48%'}}
                  >
                    <Block
                      flex={0}
                      marginBottom={sizes.sm}
                      padding={sizes.sm}
                      style={wipStyles.glassCard}
                    >
                      <View
                        style={[
                          wipStyles.iconContainer,
                          {backgroundColor: '#B45309'},
                        ]}
                      >
                        <Ionicons
                          name="checkmark-done-circle-outline"
                          size={24}
                          color="#FFFFFF"
                        />
                      </View>
                      <Text
                        h5
                        semibold
                        marginTop={sizes.xs}
                        style={{color: '#FFFFFF'}}
                      >
                        Complete - Pack
                      </Text>
                      <Text
                        p
                        size={12}
                        style={{color: 'rgba(255,255,255,0.6)'}}
                      >
                        Close Packing JC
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

const wipStyles = StyleSheet.create({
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
    borderRadius: 12,
    justifyContent: 'center',
    alignItems: 'center',
  },
  statCard: {
    flex: 1,
    marginHorizontal: 4,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 14,
    borderWidth: 1,
    paddingVertical: 12,
    paddingHorizontal: 8,
    alignItems: 'center',
  },
  glassCard: {
    backgroundColor: 'rgba(255,255,255,0.12)',
    borderRadius: 16,
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.2)',
  },
  iconContainer: {
    width: 48,
    height: 48,
    borderRadius: 14,
    justifyContent: 'center',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 2},
    shadowOpacity: 0.3,
    shadowRadius: 4,
    elevation: 4,
  },
});

export default WipManagement;
