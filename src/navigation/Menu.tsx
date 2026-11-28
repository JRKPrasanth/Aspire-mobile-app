import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {Animated, Pressable, StyleSheet} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {BlurView} from 'expo-blur';
import {Ionicons} from '@expo/vector-icons';

import {
  createDrawerNavigator,
  DrawerContentComponentProps,
  DrawerContentScrollView,
  useDrawerStatus,
} from '@react-navigation/drawer';

import Screens from './Screens';
import {Block, Text, Button, Image} from '../components';
import {useData, useTheme, useTranslation} from '../hooks';
import PermissionService from '../services/permissionService';

const Drawer = createDrawerNavigator();

type DynamicMenuNode = {
  label: string;
  enabled: boolean;
  [key: string]: any;
};

type DynamicMenuTreeEntry = Record<string, DynamicMenuNode>;

type DrawerSubmenuItem = {
  key: string;
  label: string;
  screen: string;
};

type DrawerMenuItem = {
  key: string;
  name: string;
  to: string;
  icon: any;
  submenu: DrawerSubmenuItem[];
};

const HIDDEN_HEADER_ROUTES = new Set([
  'Profile',
  'Register',
  'LeaveManagement',
  'SalesManagement',
  'SchemeManagement',
  'SalesMisHub',
  'GlobalMisMonthwise',
  'GlobalMisZonewise',
  'GlobalMisRegionwise',
  'GlobalMisProductwise',
  'GlobalMisSalesTrend',
  'GlobalMisDistributorTrend',
  'GlobalMisDistributorWise',
  'BusinessMisZonewise',
  'BusinessMisStatewise',
  'BusinessMisPersonwise',
  'PurchaseManagement',
  'WorkorderCreate',
  'WorkorderList',
  'MrpCreate',
  'MrpList',
  'JobCardList',
  'JobCardCreate',
  'PlanApprovalList',
  'WipManagement',
  'MaterialIssueList',
  'MaterialReceiveList',
  'PackingJobCardStatus',
  'JobCardCompletion',
  'QualityManagement',
  'RdHub',
  'RdEntryList',
  'RdEntryEditList',
  'RdEntryApprovalList',
  'RdEntryEditor',
  'RdEntryDetail',
  'TicketHub',
  'TicketList',
  'TicketEditor',
  'TicketDetail',
  'TicketAction',
  'TicketReport',
]);

const ROOT_MENU_CONFIG: Record<
  string,
  {name: string; to: string; iconKey: string}
> = {
  leave_management: {name: 'Leave', to: 'LeaveManagement', iconKey: 'document'},
  sales_management: {name: 'Sales', to: 'SalesManagement', iconKey: 'rental'},
  scheme_management: {
    name: 'Scheme',
    to: 'SchemeManagement',
    iconKey: 'document',
  },
  purchase_management: {
    name: 'Purchase',
    to: 'PurchaseManagement',
    iconKey: 'document',
  },
  work_in_progress: {
    name: 'Work In Progress',
    to: 'WipManagement',
    iconKey: 'document',
  },
  quality_management: {
    name: 'Quality',
    to: 'QualityManagement',
    iconKey: 'document',
  },
  profile_menu: {name: 'Profile', to: 'Profile', iconKey: 'profile'},
  rd_management: {name: 'R&D', to: 'RdHub', iconKey: 'document'},
  ticket_management: {name: 'Tickets', to: 'TicketHub', iconKey: 'document'},
};

const LEAF_SCREEN_MAP: Record<string, {label: string; screen: string}> = {
  leave_request: {label: 'Leave Request', screen: 'LeaveRequest'},
  leave_approvals: {label: 'Leave Approvals', screen: 'LeaveApprove'},
  my_request: {label: 'My Request', screen: 'MyLeaveRequests'},
  permissions: {label: 'Permissions', screen: 'Permission'},
  create_sales_order: {label: 'Create Sales Order', screen: 'SalesOrder'},
  create_sample_order: {
    label: 'Create Sample Order',
    screen: 'SampleOrderCreate',
  },
  sales_order_list: {label: 'Sales Order List', screen: 'SalesOrderListNew'},
  sales_order_approve: {label: 'Sales Order Approve', screen: 'SalesApproval'},
  sales_mis: {label: 'Sales MIS', screen: 'SalesMisHub'},
  global_mis_monthwise: {
    label: 'Global MIS Month Wise',
    screen: 'GlobalMisMonthwise',
  },
  global_mis_zonewise: {
    label: 'Global MIS Zone Wise',
    screen: 'GlobalMisZonewise',
  },
  global_mis_regionwise: {
    label: 'Global MIS Region Wise',
    screen: 'GlobalMisRegionwise',
  },
  global_mis_sales_trend: {
    label: 'Global MIS Sales Trend',
    screen: 'GlobalMisSalesTrend',
  },
  global_mis_distributorwise: {
    label: 'Global MIS Distributor Wise',
    screen: 'GlobalMisDistributorWise',
  },
  global_mis_distributor_trend: {
    label: 'Global MIS Distributor Trend',
    screen: 'GlobalMisDistributorTrend',
  },
  global_mis_productwise: {
    label: 'Global MIS Product Wise',
    screen: 'GlobalMisProductwise',
  },
  scheme_listing: {label: 'Scheme Listing', screen: 'SchemesList'},
  scheme_creation: {label: 'Scheme Creation', screen: 'SchemeCreate'},
  scheme_approval_l1: {label: 'Scheme Approval L1', screen: 'SchemeApprovalL1'},
  scheme_approval_l2: {label: 'Scheme Approval L2', screen: 'SchemeApprovalL2'},
  create_pq: {label: 'Create PQ', screen: 'PurchaseQuoteCreate'},
  pq_list: {label: 'PQ List', screen: 'PurchaseQuoteList'},
  pq_approval: {label: 'PQ Approval', screen: 'PurchaseQuoteApproval'},
  create_po: {label: 'Create PO', screen: 'PurchaseOrderCreate'},
  po_list: {label: 'PO List', screen: 'PurchaseOrderList'},
  po_approval: {label: 'PO Approval', screen: 'PurchaseOrderApproval'},
  create_wo: {label: 'Create WO', screen: 'WorkorderCreate'},
  wo_list: {label: 'WO List', screen: 'WorkorderList'},
  create_mrp: {label: 'Create MRP', screen: 'MrpCreate'},
  mrp_list: {label: 'MRP List', screen: 'MrpList'},
  approval_queue: {label: 'Approval Queue', screen: 'PlanApprovalList'},
  create_job_card: {label: 'Create Job Card', screen: 'JobCardCreate'},
  job_card_list: {label: 'Job Card List', screen: 'JobCardList'},
  issue_prod: {label: 'Issue - Prod', screen: 'MaterialIssueList'},
  issue_pack: {label: 'Issue - Pack', screen: 'MaterialIssueList'},
  receive_prod: {label: 'Receive - Prod', screen: 'MaterialReceiveList'},
  receive_pack: {label: 'Receive - Pack', screen: 'MaterialReceiveList'},
  packing_status: {label: 'Packing Status', screen: 'PackingJobCardStatus'},
  complete_prod: {label: 'Complete - Prod', screen: 'JobCardCompletion'},
  complete_pack: {label: 'Complete - Pack', screen: 'JobCardCompletion'},
  profile: {label: 'Profile', screen: 'Profile'},
  rd_entry_list: {label: 'R&D Entry List', screen: 'RdEntryList'},
  rd_entry_create: {label: 'Create R&D Entry', screen: 'RdEntryEditor'},
  rd_entry_edit: {label: 'Edit R&D Entry', screen: 'RdEntryEditList'},
  rd_entry_approve: {label: 'Approve R&D Entry', screen: 'RdEntryApprovalList'},
};

const ScreensStack = ({navigation, route}: any) => {
  const {colors} = useTheme();
  const insets = useSafeAreaInsets();
  const isDrawerOpen = useDrawerStatus() === 'open';
  const animation = useRef(new Animated.Value(0)).current;
  const chatScale = useRef(new Animated.Value(1)).current;

  const scale = animation.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 0.88],
  });

  const borderRadius = animation.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 16],
  });

  const animatedStyle = {
    borderRadius,
    transform: [{scale}],
  };

  useEffect(() => {
    Animated.timing(animation, {
      duration: 200,
      useNativeDriver: true,
      toValue: isDrawerOpen ? 1 : 0,
    }).start();
  }, [isDrawerOpen, animation]);

  const currentRouteName =
    route?.state?.routes?.[route.state.index ?? 0]?.name || 'Home';
  const shouldShowChatShortcut =
    !isDrawerOpen &&
    currentRouteName !== 'SupportChat' &&
    HIDDEN_HEADER_ROUTES.has(currentRouteName);

  const handleChatPressIn = () => {
    Animated.spring(chatScale, {
      toValue: 0.94,
      useNativeDriver: true,
      speed: 24,
      bounciness: 4,
    }).start();
  };

  const handleChatPressOut = () => {
    Animated.spring(chatScale, {
      toValue: 1,
      useNativeDriver: true,
      speed: 18,
      bounciness: 10,
    }).start();
  };

  return (
    <Animated.View
      style={StyleSheet.flatten([
        animatedStyle,
        {
          flex: 1,
          overflow: 'hidden',
          borderColor: colors.card,
          borderWidth: isDrawerOpen ? 1 : 0,
        },
      ])}
    >
      <Screens />
      {shouldShowChatShortcut ? (
        <Animated.View
          style={[
            styles.chatShortcutWrap,
            {
              top: Math.max(insets.top + 12, 44),
              right: 18,
              transform: [{scale: chatScale}],
            },
          ]}
        >
          <Pressable
            onPressIn={handleChatPressIn}
            onPressOut={handleChatPressOut}
            onPress={() =>
              navigation.navigate('Screens', {screen: 'SupportChat'})
            }
          >
            <BlurView
              intensity={32}
              tint="dark"
              style={styles.chatShortcutBlur}
            >
              <Ionicons
                name="chatbubble-ellipses-outline"
                size={22}
                color="#FFFFFF"
              />
            </BlurView>
          </Pressable>
        </Animated.View>
      ) : null}
    </Animated.View>
  );
};

const DrawerContent = (props: DrawerContentComponentProps) => {
  const {navigation} = props;
  const {t} = useTranslation();
  const {handleLogout} = useData();
  const [active, setActive] = useState('Home');
  const [expandedMenu, setExpandedMenu] = useState<string | null>(null);
  const [menuTree, setMenuTree] = useState<DynamicMenuTreeEntry[]>([]);
  const {assets, gradients, sizes} = useTheme();
  const labelColor = 'rgba(255,255,255,0.92)';
  const {top: statusBarHeight, bottom: navBarHeight} = useSafeAreaInsets();

  useEffect(() => {
    let mounted = true;

    const loadPermissions = async () => {
      await PermissionService.loadEmployeeAccess();
      if (mounted) {
        setMenuTree(PermissionService.getMobileMenuAccess()?.menu_tree || []);
      }
    };

    loadPermissions();

    return () => {
      mounted = false;
    };
  }, []);

  const handleNavigation = useCallback(
    (to: string) => {
      setActive(to);
      navigation.navigate('Screens', {screen: to});
    },
    [navigation],
  );

  const handleSubmenuNavigation = useCallback(
    (screenName: string) => {
      setActive(screenName);
      navigation.navigate('Screens', {screen: screenName});
    },
    [navigation],
  );

  const toggleSubmenu = useCallback((menuName: string) => {
    setExpandedMenu((current) => (current === menuName ? null : menuName));
  }, []);

  const collectSubmenuItems = useCallback(
    (node: DynamicMenuNode): DrawerSubmenuItem[] => {
      const items: DrawerSubmenuItem[] = [];

      Object.entries(node).forEach(([childKey, childValue]) => {
        if (childKey === 'label' || childKey === 'enabled') {
          return;
        }

        if (
          !childValue ||
          typeof childValue !== 'object' ||
          childValue.enabled !== true
        ) {
          return;
        }

        const mappedScreen = LEAF_SCREEN_MAP[childKey];
        if (mappedScreen) {
          items.push({
            key: childKey,
            label: mappedScreen.label,
            screen: mappedScreen.screen,
          });
        }

        items.push(...collectSubmenuItems(childValue as DynamicMenuNode));
      });

      return items;
    },
    [],
  );

  const screens = useMemo(() => {
    const builtScreens: DrawerMenuItem[] = [
      {
        key: 'dashboard',
        name: 'Dashboard',
        to: 'Home',
        icon: assets.home,
        submenu: [],
      },
    ];

    menuTree.forEach((entry) => {
      const rootKey = Object.keys(entry)[0];
      const rootNode = entry[rootKey];
      const rootConfig = ROOT_MENU_CONFIG[rootKey];

      if (!rootKey || !rootNode || !rootConfig || rootNode.enabled !== true) {
        return;
      }

      if (
        rootKey === 'quality_management' &&
        !PermissionService.canAccessQualityManagement()
      ) {
        return;
      }

      const submenu = collectSubmenuItems(rootNode).filter(
        (item, index, self) =>
          index === self.findIndex((candidate) => candidate.key === item.key),
      );

      builtScreens.push({
        key: rootKey,
        name: rootConfig.name,
        to: rootConfig.to,
        icon: assets[rootConfig.iconKey] || assets.document,
        submenu: rootKey === 'profile_menu' ? [] : submenu,
      });
    });

    return builtScreens;
  }, [assets, collectSubmenuItems, menuTree]);

  return (
    <DrawerContentScrollView
      {...props}
      scrollEnabled
      removeClippedSubviews
      renderToHardwareTextureAndroid
      style={{backgroundColor: 'transparent'}}
      contentContainerStyle={{
        paddingTop: statusBarHeight,
        paddingBottom: Math.max(navBarHeight, sizes.padding),
      }}
    >
      <Block paddingHorizontal={sizes.padding}>
        <Block flex={0} row align="center" marginBottom={sizes.l}>
          <Image
            radius={0}
            width={33}
            height={33}
            source={assets.logo}
            marginRight={sizes.sm}
          />
          <Block>
            <Text size={12} semibold style={{color: '#FFFFFF'}}>
              {t('app.name')}
            </Text>
            <Text size={12} semibold style={{color: 'rgba(255,255,255,0.7)'}}>
              {t('app.native')}
            </Text>
          </Block>
        </Block>

        {screens.map((screen, index) => {
          const isActive = active === screen.to;
          const isExpanded = expandedMenu === screen.name;
          const hasSubmenu = screen.submenu.length > 0;

          return (
            <Block key={`menu-screen-${screen.key}-${index}`}>
              <Button
                row
                justify="flex-start"
                marginBottom={sizes.s}
                onPress={() =>
                  hasSubmenu
                    ? toggleSubmenu(screen.name)
                    : handleNavigation(screen.to)
                }
              >
                <Block
                  flex={0}
                  radius={6}
                  align="center"
                  justify="center"
                  width={sizes.md}
                  height={sizes.md}
                  marginRight={sizes.s}
                  gradient={
                    isActive
                      ? gradients.primary
                      : ['rgba(255,255,255,0.18)', 'rgba(255,255,255,0.08)']
                  }
                >
                  <Image
                    radius={0}
                    width={14}
                    height={14}
                    source={screen.icon}
                    color={'#FFFFFF'}
                  />
                </Block>
                <Text
                  p
                  semibold={isActive}
                  color={labelColor}
                  style={{flex: 1, fontSize: 14}}
                >
                  {screen.name}
                </Text>
                {hasSubmenu && (
                  <Text p color={labelColor}>
                    {isExpanded ? 'v' : '>'}
                  </Text>
                )}
              </Button>

              {hasSubmenu && isExpanded && (
                <Block marginLeft={sizes.l + sizes.s}>
                  {screen.submenu.map((item, idx) => (
                    <Button
                      key={`submenu-${screen.key}-${idx}`}
                      row
                      justify="flex-start"
                      marginBottom={sizes.xs}
                      onPress={() => handleSubmenuNavigation(item.screen)}
                    >
                      <Text p color={labelColor} opacity={0.8} size={12}>
                        {item.label}
                      </Text>
                    </Button>
                  ))}
                </Block>
              )}
            </Block>
          );
        })}

        <Block
          flex={0}
          height={1}
          marginRight={sizes.md}
          marginVertical={sizes.sm}
          gradient={['rgba(255,255,255,0.3)', 'transparent']}
        />

        <Button
          row
          justify="flex-start"
          marginBottom={sizes.s}
          onPress={handleLogout}
        >
          <Block
            flex={0}
            radius={6}
            align="center"
            justify="center"
            width={sizes.md}
            height={sizes.md}
            marginRight={sizes.s}
            gradient={['rgba(239,68,68,0.25)', 'rgba(239,68,68,0.12)']}
          >
            <Image
              radius={0}
              width={14}
              height={14}
              color={'#FF8080'}
              source={assets.settings}
            />
          </Block>
          <Text p style={{color: '#FF8080'}}>
            {t('auth.logout', {defaultValue: 'Logout'})}
          </Text>
        </Button>
      </Block>
    </DrawerContentScrollView>
  );
};

export default () => {
  return (
    <Block gradient={['#1e0a4e', '#0d1b5e', '#0a1040']}>
      <Drawer.Navigator
        screenOptions={{
          drawerStyle: {
            flex: 1,
            width: '60%',
            borderRightWidth: 0,
            backgroundColor: 'transparent',
          },
          drawerType: 'slide',
          overlayColor: 'transparent',
        }}
        drawerContent={(props) => <DrawerContent {...props} />}
      >
        <Drawer.Screen
          name="Screens"
          component={ScreensStack}
          options={{
            headerShown: false,
          }}
        />
      </Drawer.Navigator>
    </Block>
  );
};

const styles = StyleSheet.create({
  chatShortcutWrap: {
    position: 'absolute',
    zIndex: 30,
    borderRadius: 22,
    overflow: 'hidden',
  },
  chatShortcutBlur: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(17, 34, 68, 0.32)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.18)',
  },
});
