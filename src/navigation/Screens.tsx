import React from 'react';
import {createStackNavigator} from '@react-navigation/stack';
import {Text} from 'react-native';

import {
  Articles,
  Components,
  Home,
  Profile,
  Register,
  Pro,
  LeaveRequest,
  LeaveApprove,
  LeaveManagement,
  MyLeaveRequests,
  Permission,
  SalesOrder,
  SalesApproval,
  SalesOrderList,
  SalesOrderListNew,
  SalesManagement,
  SampleOrderCreate,
  PurchaseManagement,
  PurchaseQuoteCreate,
  PurchaseQuoteList,
  PurchaseQuoteApproval,
  QuoteDetailView,
  PurchaseOrderCreate,
  PurchaseOrderList,
  PurchaseOrderApproval,
} from '../screens';
import {useScreenOptions, useTranslation, useData} from '../hooks';

const Stack = createStackNavigator();

export default () => {
  const {t} = useTranslation();
  const {user} = useData();
  const screenOptions = useScreenOptions();

  // Get username from user data with proper fallback
  const userName = user?.first_name?.trim() || user?.name?.trim() || 'User';
  const displayName = userName.charAt(0).toUpperCase() + userName.slice(1).toLowerCase();

  return (
    <Stack.Navigator screenOptions={screenOptions.stack}>
      <Stack.Screen
        name="Home"
        component={Home}
        options={{title: t('navigation.home')}}
      />

      <Stack.Screen
        name="Components"
        component={Components}
        options={screenOptions.components}
      />

      <Stack.Screen
        name="Articles"
        component={Articles}
        options={{title: t('navigation.articles')}}
      />

      <Stack.Screen name="Pro" component={Pro} options={screenOptions.pro} />

      <Stack.Screen
        name="Profile"
        component={Profile}
        options={{headerShown: false}}
      />

      <Stack.Screen
        name="Register"
        component={Register}
        options={{headerShown: false}}
      />

      {/* Leave Management */}
      <Stack.Screen
        name="LeaveManagement"
        component={LeaveManagement}
        options={screenOptions.stack}
      />

      {/* Leave Request */}
      <Stack.Screen
        name="LeaveRequest"
        component={LeaveRequest}
        options={screenOptions.stack}
      />

      {/* Leave Approval */}
      <Stack.Screen
        name="LeaveApprove"
        component={LeaveApprove}
        options={screenOptions.stack}
      />

      {/* My Leave Requests */}
      <Stack.Screen
        name="MyLeaveRequests"
        component={MyLeaveRequests}
        options={screenOptions.stack}
      />

      {/* Permission */}
      <Stack.Screen
        name="Permission"
        component={Permission}
        options={screenOptions.stack}
      />

      {/* Sales Management */}
      <Stack.Screen
        name="SalesManagement"
        component={SalesManagement}
        options={screenOptions.stack}
      />

      {/* Purchase Management */}
      <Stack.Screen
        name="PurchaseManagement"
        component={PurchaseManagement}
        options={screenOptions.stack}
      />

      {/* Create Sales Order */}
      <Stack.Screen
        name="SalesOrder"
        component={SalesOrder}
        options={screenOptions.stack}
      />

      {/* Sales Approval */}
      <Stack.Screen
        name="SalesApproval"
        component={SalesApproval}
        options={screenOptions.stack}
      />

      {/* Sales Order List */}
      <Stack.Screen
        name="SalesOrderList"
        component={SalesOrderList}
        options={screenOptions.stack}
      />

      {/* Sales Order List New (With Search & Filters) */}
      <Stack.Screen
        name="SalesOrderListNew"
        component={SalesOrderListNew}
        options={screenOptions.stack}
      />

      {/* Create Sample Order */}
      <Stack.Screen
        name="SampleOrderCreate"
        component={SampleOrderCreate}
        options={screenOptions.stack}
      />

      {/* Create Purchase Quote */}
      <Stack.Screen
        name="PurchaseQuoteCreate"
        component={PurchaseQuoteCreate}
        options={screenOptions.stack}
      />

      {/* Purchase Quote List */}
      <Stack.Screen
        name="PurchaseQuoteList"
        component={PurchaseQuoteList}
        options={screenOptions.stack}
      />

      {/* Purchase Quote Approval */}
      <Stack.Screen
        name="PurchaseQuoteApproval"
        component={PurchaseQuoteApproval}
        options={screenOptions.stack}
      />

      {/* Quote Detail View (for approval workflow) */}
      <Stack.Screen
        name="QuoteDetailView"
        component={QuoteDetailView}
        options={screenOptions.stack}
      />

      {/* Create Purchase Order */}
      <Stack.Screen
        name="PurchaseOrderCreate"
        component={PurchaseOrderCreate}
        options={screenOptions.stack}
      />

      {/* Purchase Order List */}
      <Stack.Screen
        name="PurchaseOrderList"
        component={PurchaseOrderList}
        options={screenOptions.stack}
      />

      {/* Purchase Order Approval */}
      <Stack.Screen
        name="PurchaseOrderApproval"
        component={PurchaseOrderApproval}
        options={screenOptions.stack}
      />
    </Stack.Navigator>
  );
};