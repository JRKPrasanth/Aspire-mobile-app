import React, {useCallback, useEffect, useRef, useState} from 'react';
import {Alert, Animated, Linking, StyleSheet} from 'react-native';

import {
  createDrawerNavigator,
  DrawerContentComponentProps,
  DrawerContentScrollView,
  useDrawerStatus,
} from '@react-navigation/drawer';

import Screens from './Screens';
import {Block, Text, Switch, Button, Image} from '../components';
import {useData, useTheme, useTranslation} from '../hooks';
import PermissionService from '../services/permissionService';

const Drawer = createDrawerNavigator();

/* drawer menu screens navigation */
const ScreensStack = () => {
  const {colors} = useTheme();
  const isDrawerOpen = useDrawerStatus() === 'open';
  const animation = useRef(new Animated.Value(0)).current;

  const scale = animation.interpolate({
    inputRange: [0, 1],
    outputRange: [1, 0.88],
  });

  const borderRadius = animation.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 16],
  });

  const animatedStyle = {
    borderRadius: borderRadius,
    transform: [{scale: scale}],
  };

  useEffect(() => {
    Animated.timing(animation, {
      duration: 200,
      useNativeDriver: true,
      toValue: isDrawerOpen ? 1 : 0,
    }).start();
  }, [isDrawerOpen, animation]);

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
      ])}>
      {/*  */}
      <Screens />
    </Animated.View>
  );
};

/* custom drawer menu */
const DrawerContent = (
  props: DrawerContentComponentProps,
) => {
  const {navigation} = props;
  const {t} = useTranslation();
  const {isDark, handleIsDark, handleLogout} = useData();
  const [active, setActive] = useState('Home');
  const [expandedMenu, setExpandedMenu] = useState<string | null>(null);
  const {assets, colors, gradients, sizes} = useTheme();
  const labelColor = colors.text;

  // Load permissions on mount
  useEffect(() => {
    PermissionService.loadEmployeeAccess();
  }, []);

  const handleNavigation = useCallback(
    (to: string) => {
      setActive(to);
      // Properly navigate to screens in the stack
      navigation.navigate('Screens', { screen: to });
    },
    [navigation, setActive],
  );

  const handleSubmenuNavigation = useCallback(
    (screenName: string) => {
      setActive(screenName);
      navigation.navigate('Screens', { screen: screenName });
    },
    [navigation, setActive],
  );

  const toggleSubmenu = useCallback(
    (menuName: string) => {
      setExpandedMenu(expandedMenu === menuName ? null : menuName);
    },
    [expandedMenu],
  );

  const handleWebLink = useCallback((url: string) => Linking.openURL(url), []);

  // screen list for Drawer menu
  const screens = [
    {name: 'Dashboard', to: 'Home', icon: assets.home},
    {
      name: 'Leave', 
      to: 'Leave', 
      icon: assets.document, 
      submenu: [
        {label: 'Leave Request', screen: 'LeaveRequest'},
        ...(PermissionService.canAccessLeaveApproval() 
          ? [{label: 'Approve', screen: 'LeaveApprove'}]
          : []
        ),
        // {label: 'My Requests', screen: 'MyLeaveRequests'},
      ]
    },
    {
      name: 'Sales', 
      to: 'Sales', 
      icon: assets.rental,
      submenu: [
        ...(PermissionService.canAccessCreateSampleOrder() 
          ? [{label: 'Create Sample Order', screen: 'SampleOrderCreate'}]
          : []
        ),
        ...(PermissionService.canAccessCreateSalesOrder() 
          ? [{label: 'Create Sales Order', screen: 'SalesOrder'}]
          : []
        ),
        ...(PermissionService.canAccessSalesOrderList() 
          ? [{label: 'Sale Order List', screen: 'SalesOrderListNew'}]
          : []
        ),
        ...(PermissionService.canAccessSalesApproval() 
          ? [{label: 'Sale Order Approve', screen: 'SalesApproval'}]
          : []
        ),
      ].filter(item => item) // Remove undefined items
    },
    // {name: 'Permission', to: 'Permission', icon: assets.settings},
    {name: 'Profile', to: 'Profile', icon: assets.profile},
  ].filter(screen => {
    // Hide Sales menu if user has no sales access at all
    if (screen.name === 'Sales' && !PermissionService.canAccessSalesManagement()) {
      return false;
    }
    // Hide Leave menu if user has no leave access (though currently everyone has access)
    if (screen.name === 'Leave' && !PermissionService.canAccessLeaveManagement()) {
      return false;
    }
    return true;
  });

  return (
    <DrawerContentScrollView
      {...props}
      scrollEnabled
      removeClippedSubviews
      renderToHardwareTextureAndroid
      contentContainerStyle={{paddingBottom: sizes.padding}}>
      <Block paddingHorizontal={sizes.padding}>
        <Block flex={0} row align="center" marginBottom={sizes.l}>
          <Image
            radius={0}
            width={33}
            height={33}
            /* don't tint the company logo */
            source={assets.logo}
            marginRight={sizes.sm}
          />
          <Block>
            <Text size={12} semibold>
              {t('app.name')}
            </Text>
            <Text size={12} semibold>
              {t('app.native')}
            </Text>
          </Block>
        </Block>

        {screens?.map((screen, index) => {
          const isActive = active === screen.to;
          const isExpanded = expandedMenu === screen.name;
          const hasSubmenu = screen.submenu && screen.submenu.length > 0;
          
          return (
            <Block key={`menu-screen-${screen.name}-${index}`}>
              <Button
                row
                justify="flex-start"
                marginBottom={sizes.s}
                onPress={() => hasSubmenu ? toggleSubmenu(screen.name) : handleNavigation(screen.to)}>
                <Block
                  flex={0}
                  radius={6}
                  align="center"
                  justify="center"
                  width={sizes.md}
                  height={sizes.md}
                  marginRight={sizes.s}
                  gradient={gradients[isActive ? 'primary' : 'white']}>
                  <Image
                    radius={0}
                    width={14}
                    height={14}
                    source={screen.icon}
                    color={colors[isActive ? 'white' : 'black']}
                  />
                </Block>
                <Text p semibold={isActive} color={labelColor} style={{flex: 1, fontSize: 14}}>
                  {screen.name}
                </Text>
                {hasSubmenu && (
                  <Text p color={labelColor}>
                    {isExpanded ? '▼' : '▶'}
                  </Text>
                )}
              </Button>
              
              {hasSubmenu && isExpanded && (
                <Block marginLeft={sizes.l + sizes.s}>
                  {screen.submenu.map((item, idx) => (
                    <Button
                      key={`submenu-${index}-${idx}`}
                      row
                      justify="flex-start"
                      marginBottom={sizes.xs}
                      onPress={() => handleSubmenuNavigation(item.screen)}>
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
          gradient={gradients.menu}
        />

        {/* <Block row justify="space-between" marginBottom={sizes.sm}>
          <Text color={labelColor}>{t('darkMode')}</Text>
          <Switch
            checked={isDark}
            onPress={(checked) => {
              handleIsDark(checked);
            }}
          />
        </Block> */}

        {/* Logout Button */}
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
            gradient={gradients.white}
          >
            <Image
              radius={0}
              width={14}
              height={14}
              color={colors.black}
              source={assets.settings}
            />
          </Block>
          <Text p color={labelColor}>
            {t('auth.logout', {defaultValue: 'Logout'})}
          </Text>
        </Button>
      </Block>
    </DrawerContentScrollView>
  );
};

/* drawer menu navigation */
export default () => {
  const {gradients} = useTheme();

  return (
    <Block gradient={gradients.light}>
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
        drawerContent={(props) => <DrawerContent {...props} />}>
        <Drawer.Screen 
          name="Screens" 
          component={ScreensStack}
          options={{
            headerShown: false
          }} 
        />
      </Drawer.Navigator>
    </Block>
  );
};
