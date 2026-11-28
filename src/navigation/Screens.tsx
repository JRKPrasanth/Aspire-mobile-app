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
  SupportChat,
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
  SalesMisHub,
  GlobalMisMonthwise,
  GlobalMisRegionwise,
  GlobalMisZonewise,
  GlobalMisProductwise,
  GlobalMisSalesTrend,
  GlobalMisDistributorTrend,
  GlobalMisDistributorWise,
  BusinessMisZonewise,
  BusinessMisStatewise,
  BusinessMisPersonwise,
  SampleOrderCreate,
  PurchaseManagement,
  MaintenanceManagement,
  QualityManagement,
  PurchaseQuoteCreate,
  PurchaseQuoteList,
  PurchaseQuoteApproval,
  ManualActivityForm,
  ManualActivityList,
  QcWorkflowList,
  QcWorkflowSourceList,
  PurchaseQcActionScreen,
  ProductionQcActionScreen,
  QuoteDetailView,
  PurchaseOrderCreate,
  PurchaseOrderList,
  PurchaseOrderApproval,
  SchemeManagement,
  SchemeCreate,
  SchemesList,
  SchemeDetail,
  WorkorderCreate,
  WorkorderList,
  MrpCreate,
  MrpList,
  JobCardList,
  JobCardCreate,
  PlanApprovalList,
  WipManagement,
  MaterialIssueList,
  MaterialReceiveList,
  PackingJobCardStatus,
  JobCardCompletion,
  EmployeeMyWork,
  EmployeeMyWorkReport,
  EmployeeWorkTeamBoard,
  EmployeeWorkTaskCreate,
  EmployeeProductionTaskCreate,
  EmployeeWorkTaskDetail,
  EmployeeWorkJobApproval,
  EmployeeWorkReports,
  RdHub,
  RdEntryList,
  RdEntryEditor,
  RdEntryDetail,
  TicketHub,
  TicketList,
  TicketEditor,
  TicketDetail,
  TicketAction,
  TicketReport,
} from '../screens';
import {useScreenOptions, useTranslation, useData} from '../hooks';
import Button from '../components/Button';
import Image from '../components/Image';
import useTheme from '../hooks/useTheme';

const Stack = createStackNavigator();
const heavyReportScreenOptions = {
  headerShown: false,
  detachPreviousScreen: true,
  freezeOnBlur: true,
};

export default () => {
  const {t} = useTranslation();
  const {user} = useData();
  const screenOptions = useScreenOptions();
  const {colors, icons} = useTheme();

  // Get username from user data with proper fallback
  const userName = user?.first_name?.trim() || user?.name?.trim() || 'User';
  const displayName =
    userName.charAt(0).toUpperCase() + userName.slice(1).toLowerCase();

  return (
    <Stack.Navigator screenOptions={screenOptions.stack}>
      <Stack.Screen
        name="Home"
        component={Home}
        options={{headerShown: false}}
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
        name="SupportChat"
        component={SupportChat}
        options={({navigation}) => ({
          ...screenOptions.support,
          headerLeft: () => (
            <Button
              onPress={() => {
                if (navigation.canGoBack()) {
                  navigation.goBack();
                  return;
                }

                navigation.navigate('Home');
              }}
            >
              <Image
                radius={0}
                width={10}
                height={18}
                color={colors.icon}
                source={icons.arrow}
                transform={[{rotate: '180deg'}]}
              />
            </Button>
          ),
        })}
      />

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
        options={{headerShown: false}}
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
        options={{headerShown: false}}
      />

      <Stack.Screen
        name="SalesMisHub"
        component={SalesMisHub}
        options={heavyReportScreenOptions}
      />

      <Stack.Screen
        name="GlobalMisMonthwise"
        component={GlobalMisMonthwise}
        options={heavyReportScreenOptions}
      />

      <Stack.Screen
        name="GlobalMisRegionwise"
        component={GlobalMisRegionwise}
        options={heavyReportScreenOptions}
      />

      <Stack.Screen
        name="GlobalMisZonewise"
        component={GlobalMisZonewise}
        options={heavyReportScreenOptions}
      />

      <Stack.Screen
        name="GlobalMisProductwise"
        component={GlobalMisProductwise}
        options={heavyReportScreenOptions}
      />

      <Stack.Screen
        name="GlobalMisSalesTrend"
        component={GlobalMisSalesTrend}
        options={heavyReportScreenOptions}
      />

      <Stack.Screen
        name="GlobalMisDistributorTrend"
        component={GlobalMisDistributorTrend}
        options={heavyReportScreenOptions}
      />

      <Stack.Screen
        name="GlobalMisDistributorWise"
        component={GlobalMisDistributorWise}
        options={heavyReportScreenOptions}
      />

      <Stack.Screen
        name="BusinessMisZonewise"
        component={BusinessMisZonewise}
        options={heavyReportScreenOptions}
      />

      <Stack.Screen
        name="BusinessMisStatewise"
        component={BusinessMisStatewise}
        options={heavyReportScreenOptions}
      />

      <Stack.Screen
        name="BusinessMisPersonwise"
        component={BusinessMisPersonwise}
        options={heavyReportScreenOptions}
      />

      <Stack.Screen
        name="RdHub"
        component={RdHub}
        options={{headerShown: false}}
      />
      <Stack.Screen
        name="RdEntryList"
        component={RdEntryList}
        options={{headerShown: false}}
      />
      <Stack.Screen
        name="RdEntryEditList"
        component={RdEntryList}
        initialParams={{mode: 'edit'}}
        options={{headerShown: false}}
      />
      <Stack.Screen
        name="RdEntryApprovalList"
        component={RdEntryList}
        initialParams={{mode: 'approve'}}
        options={{headerShown: false}}
      />
      <Stack.Screen
        name="RdEntryEditor"
        component={RdEntryEditor}
        options={{headerShown: false}}
      />
      <Stack.Screen
        name="RdEntryDetail"
        component={RdEntryDetail}
        options={{headerShown: false}}
      />
      <Stack.Screen
        name="TicketHub"
        component={TicketHub}
        options={{headerShown: false}}
      />
      <Stack.Screen
        name="TicketList"
        component={TicketList}
        options={{headerShown: false}}
      />
      <Stack.Screen
        name="TicketEditor"
        component={TicketEditor}
        options={{headerShown: false}}
      />
      <Stack.Screen
        name="TicketDetail"
        component={TicketDetail}
        options={{headerShown: false}}
      />
      <Stack.Screen
        name="TicketAction"
        component={TicketAction}
        options={{headerShown: false}}
      />
      <Stack.Screen
        name="TicketReport"
        component={TicketReport}
        options={{headerShown: false}}
      />

      {/* Purchase Management */}
      <Stack.Screen
        name="PurchaseManagement"
        component={PurchaseManagement}
        options={{headerShown: false}}
      />

      <Stack.Screen
        name="MaintenanceManagement"
        component={MaintenanceManagement}
        options={{headerShown: false}}
      />

      <Stack.Screen
        name="QualityManagement"
        component={QualityManagement}
        options={{headerShown: false}}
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

      <Stack.Screen
        name="ManualActivityForm"
        component={ManualActivityForm}
        options={{headerShown: false}}
      />

      <Stack.Screen
        name="ManualActivityList"
        component={ManualActivityList}
        options={{headerShown: false}}
      />

      <Stack.Screen
        name="PurchaseQcWorkflow"
        component={QcWorkflowList}
        initialParams={{
          workflow: 'purchaseQc',
          title: 'Purchase QC List',
          subtitle: 'Draft, initiated and pending purchase quality checks',
          showCreateButton: false,
        }}
        options={{headerShown: false}}
      />

      <Stack.Screen
        name="ProductionQcWorkflow"
        component={QcWorkflowSourceList}
        initialParams={{
          workflow: 'productionQc',
          title: 'Production QC',
          subtitle: 'Pending production quality check queue',
          headerTitle: 'Production QC',
          sourceParams: {
            page_method: 'qualitycheck',
          },
          actionMode: 'create',
        }}
        options={{headerShown: false}}
      />

      <Stack.Screen
        name="ProductionQcViewWorkflow"
        component={QcWorkflowList}
        initialParams={{
          workflow: 'productionQc',
          title: 'Production QC View',
          subtitle: 'Saved production quality check records',
          showCreateButton: false,
          productionActionMode: 'view',
        }}
        options={{headerShown: false}}
      />

      <Stack.Screen
        name="ProductionQcApprovalQueue"
        component={QcWorkflowSourceList}
        initialParams={{
          workflow: 'productionQc',
          title: 'QA Approval',
          subtitle: 'Completed QC approval queue',
          headerTitle: 'QA Approval',
          sourceParams: {
            page_method: 'qaapproval',
            status: 'INITIATED',
          },
          actionMode: 'approval',
        }}
        options={{headerShown: false}}
      />

      <Stack.Screen
        name="QualityIndentWorkflow"
        component={QcWorkflowList}
        initialParams={{
          workflow: 'qualityIndent',
          title: 'Quality Indent',
          subtitle: 'Indent creation and issue workflow',
        }}
        options={{headerShown: false}}
      />

      <Stack.Screen
        name="PurchaseMoveWorkflow"
        component={QcWorkflowList}
        initialParams={{
          workflow: 'purchaseMove',
          title: 'Purchase Move',
          subtitle: 'Purchase move to inventory workflow',
        }}
        options={{headerShown: false}}
      />

      <Stack.Screen
        name="ProductionMoveWorkflow"
        component={QcWorkflowList}
        initialParams={{
          workflow: 'productionMove',
          title: 'Production Move',
          subtitle: 'Production move to inventory workflow',
        }}
        options={{headerShown: false}}
      />

      <Stack.Screen
        name="QcWorkflowSourceList"
        component={QcWorkflowSourceList}
        options={{headerShown: false}}
      />

      <Stack.Screen
        name="PurchaseQcAction"
        component={PurchaseQcActionScreen}
        options={{headerShown: false}}
      />

      <Stack.Screen
        name="ProductionQcAction"
        component={ProductionQcActionScreen}
        options={{headerShown: false}}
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

      <Stack.Screen
        name="SchemeManagement"
        component={SchemeManagement}
        options={{headerShown: false}}
      />

      <Stack.Screen
        name="SchemeCreate"
        component={SchemeCreate}
        options={{headerShown: false}}
      />

      <Stack.Screen
        name="SchemesList"
        component={SchemesList}
        options={{headerShown: false}}
      />

      <Stack.Screen
        name="SchemeApprovalL1"
        component={SchemesList}
        initialParams={{
          initialViewType: 'schemesapproval',
          hideViewOptions: true,
          screenTitle: 'Scheme Approval L1',
        }}
        options={{headerShown: false}}
      />

      <Stack.Screen
        name="SchemeApprovalL2"
        component={SchemesList}
        initialParams={{
          initialViewType: 'schemeslevel2approval',
          hideViewOptions: true,
          screenTitle: 'Scheme Approval L2',
        }}
        options={{headerShown: false}}
      />

      <Stack.Screen
        name="SchemeDetail"
        component={SchemeDetail}
        options={{headerShown: false}}
      />

      {/* Create Work Order */}
      <Stack.Screen
        name="WorkorderCreate"
        component={WorkorderCreate}
        options={{headerShown: false}}
      />

      {/* Work Order List */}
      <Stack.Screen
        name="WorkorderList"
        component={WorkorderList}
        options={{headerShown: false}}
      />

      {/* MRP Create */}
      <Stack.Screen
        name="MrpCreate"
        component={MrpCreate}
        options={{headerShown: false}}
      />

      {/* MRP List */}
      <Stack.Screen
        name="MrpList"
        component={MrpList}
        options={{headerShown: false}}
      />

      {/* Job Card List */}
      <Stack.Screen
        name="JobCardList"
        component={JobCardList}
        options={{headerShown: false}}
      />

      {/* Job Card Create */}
      <Stack.Screen
        name="JobCardCreate"
        component={JobCardCreate}
        options={{headerShown: false}}
      />

      {/* Plan Approval List */}
      <Stack.Screen
        name="PlanApprovalList"
        component={PlanApprovalList}
        options={{headerShown: false}}
      />
      {/* Work In Progress hub */}
      <Stack.Screen
        name="WipManagement"
        component={WipManagement}
        options={{headerShown: false}}
      />
      {/* WIP Workflow screens */}
      <Stack.Screen
        name="MaterialIssueList"
        component={MaterialIssueList}
        options={{headerShown: false}}
      />
      <Stack.Screen
        name="MaterialReceiveList"
        component={MaterialReceiveList}
        options={{headerShown: false}}
      />
      <Stack.Screen
        name="PackingJobCardStatus"
        component={PackingJobCardStatus}
        options={{headerShown: false}}
      />
      <Stack.Screen
        name="JobCardCompletion"
        component={JobCardCompletion}
        options={{headerShown: false}}
      />
      <Stack.Screen
        name="EmployeeMyWork"
        component={EmployeeMyWork}
        options={{headerShown: false}}
      />
      <Stack.Screen
        name="EmployeeMyWorkReport"
        component={EmployeeMyWorkReport}
        options={{headerShown: false}}
      />
      <Stack.Screen
        name="EmployeeWorkTeamBoard"
        component={EmployeeWorkTeamBoard}
        options={{headerShown: false}}
      />
      <Stack.Screen
        name="EmployeeWorkValidationQueue"
        component={EmployeeWorkTeamBoard}
        initialParams={{mode: 'validation'}}
        options={{headerShown: false}}
      />
      <Stack.Screen
        name="EmployeeWorkTaskCreate"
        component={EmployeeWorkTaskCreate}
        options={{headerShown: false}}
      />
      <Stack.Screen
        name="EmployeeProductionTaskCreate"
        component={EmployeeProductionTaskCreate}
        options={{headerShown: false}}
      />
      <Stack.Screen
        name="EmployeeWorkTaskDetail"
        component={EmployeeWorkTaskDetail}
        options={{headerShown: false}}
      />
      <Stack.Screen
        name="EmployeeWorkJobApproval"
        component={EmployeeWorkJobApproval}
        options={{headerShown: false}}
      />
      <Stack.Screen
        name="EmployeeWorkReports"
        component={EmployeeWorkReports}
        options={{headerShown: false}}
      />
    </Stack.Navigator>
  );
};
