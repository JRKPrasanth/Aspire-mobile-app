import AsyncStorage from '@react-native-async-storage/async-storage';
import ApiService from './api';

const EMPLOYEE_ACCESS_KEY = 'employee_access_level';
const EMPLOYEE_DETAILS_KEY = 'employee_details';
const MOBILE_MENU_ACCESS_KEY = 'mobile_menu_access_data';
const PRODUCT_ACCESS_KEY = 'product_access_data';
const USER_ACCESS_KEY = 'user_access_data';

type DynamicMenuNode = {
  label: string;
  enabled: boolean;
  [key: string]: any;
};

export interface AccessLevel {
  is_superadmin: boolean;
  is_manager: boolean;
  subordinate_count: number;
}

export interface EmployeeGroup {
  id: number;
  name: string;
  description: string | null;
}

export interface EmployeePosition {
  position_id?: number;
  position_name: string;
  position_description?: string;
}

export interface CurrentEmployee {
  id?: number;
  employee_id: number;
  employee_number: string;
  name: string;
  group: EmployeeGroup;
  position?: EmployeePosition | string | null;
  position_details?: EmployeePosition | null;
  group_type?: number;
  group_details?: any;
  job_title_details?: any;
  department_details?: any;
}

export interface EmployeeAccessData {
  access_level: AccessLevel;
  current_employee: CurrentEmployee;
}

export interface MobileMenuAccessData {
  a_mobile_menu_access_id?: number;
  user_id?: number;
  menu_tree: Array<Record<string, DynamicMenuNode>>;
}

export interface ProductAccessData {
  product_ids: number[];
  products: Array<{
    product_id: number;
    product_name: string;
    product_code: string;
    active: string;
  }>;
}

export interface UserAccessData {
  user_ids: number[];
  users: Array<{
    id: number;
    username: string;
    first_name: string;
    email: string;
    active: string;
  }>;
}

class PermissionService {
  private accessLevel: AccessLevel | null = null;
  private currentEmployee: CurrentEmployee | null = null;
  private mobileMenuAccess: MobileMenuAccessData | null = null;
  private productAccess: ProductAccessData | null = null;
  private userAccess: UserAccessData | null = null;
  private enabledMenuKeys = new Set<string>();

  async saveEmployeeAccess(data: EmployeeAccessData): Promise<void> {
    try {
      this.accessLevel = data.access_level;
      this.currentEmployee = data.current_employee;

      await AsyncStorage.setItem(
        EMPLOYEE_ACCESS_KEY,
        JSON.stringify(data.access_level),
      );
      await AsyncStorage.setItem(
        EMPLOYEE_DETAILS_KEY,
        JSON.stringify(data.current_employee),
      );

      console.log('[PermissionService] Employee access saved', {
        is_superadmin: data.access_level.is_superadmin,
        is_manager: data.access_level.is_manager,
        group: data.current_employee.group?.name,
        group_type: data.current_employee.group_type,
        position: this.getPositionName(),
      });
    } catch (error) {
      console.error('[PermissionService] Error saving employee access:', error);
    }
  }

  async loadEmployeeAccess(): Promise<void> {
    try {
      const accessStr = await AsyncStorage.getItem(EMPLOYEE_ACCESS_KEY);
      const employeeStr = await AsyncStorage.getItem(EMPLOYEE_DETAILS_KEY);

      if (accessStr && employeeStr) {
        this.accessLevel = JSON.parse(accessStr);
        this.currentEmployee = JSON.parse(employeeStr);
      }

      await Promise.all([
        this.loadMobileMenuAccessFromStorage(),
        this.loadProductAccessFromStorage(),
        this.loadUserAccessFromStorage(),
      ]);

      console.log('[PermissionService] Employee access loaded', {
        employee: this.currentEmployee?.name,
        group_type: this.getGroupType(),
        position: this.getPositionName(),
        menu_keys: Array.from(this.enabledMenuKeys),
      });
    } catch (error) {
      console.error(
        '[PermissionService] Error loading employee access:',
        error,
      );
    }
  }

  async fetchMobileMenuAccessFromAPI(
    _apiBaseUrl?: string,
    _token?: string,
  ): Promise<boolean> {
    try {
      console.log(
        '[PermissionService] Fetching mobile menu access from API...',
      );

      const response = await ApiService.get('/mobile/menus');
      if (!response.success || !response.data) {
        console.warn(
          '[PermissionService] Mobile menu API failed:',
          response.error || response.message,
        );
        return false;
      }

      const normalized = this.normalizeMobileMenuResponse(response.data);
      if (!normalized) {
        console.warn(
          '[PermissionService] Mobile menu API payload not usable',
          response.data,
        );
        return false;
      }

      this.mobileMenuAccess = normalized;
      this.rebuildEnabledMenuKeys();
      await AsyncStorage.setItem(
        MOBILE_MENU_ACCESS_KEY,
        JSON.stringify(normalized),
      );

      console.log('[PermissionService] Mobile menu access cached', {
        user_id: normalized.user_id,
        menu_count: this.enabledMenuKeys.size,
        menu_keys: Array.from(this.enabledMenuKeys),
      });
      return true;
    } catch (error) {
      console.warn(
        '[PermissionService] Error fetching mobile menu access:',
        error,
      );
      return false;
    }
  }

  async loadMobileMenuAccessFromStorage(): Promise<void> {
    try {
      const data = await AsyncStorage.getItem(MOBILE_MENU_ACCESS_KEY);
      if (data) {
        this.mobileMenuAccess = JSON.parse(data);
        this.rebuildEnabledMenuKeys();
      }
    } catch (error) {
      console.warn(
        '[PermissionService] Error loading mobile menu access from storage:',
        error,
      );
    }
  }

  async fetchProductAccessFromAPI(
    _apiBaseUrl?: string,
    _token?: string,
  ): Promise<boolean> {
    return false;
  }

  async loadProductAccessFromStorage(): Promise<void> {
    try {
      const data = await AsyncStorage.getItem(PRODUCT_ACCESS_KEY);
      if (data) {
        this.productAccess = JSON.parse(data);
      }
    } catch (error) {
      console.warn(
        '[PermissionService] Error loading product access from storage:',
        error,
      );
    }
  }

  canAccessProduct(productId: number): boolean {
    return this.productAccess?.product_ids?.includes(productId) || false;
  }

  getAccessibleProductIds(): number[] {
    return this.productAccess?.product_ids || [];
  }

  getAccessibleProducts(): ProductAccessData['products'] {
    return this.productAccess?.products || [];
  }

  async fetchUserAccessFromAPI(
    _apiBaseUrl?: string,
    _token?: string,
  ): Promise<boolean> {
    return false;
  }

  async loadUserAccessFromStorage(): Promise<void> {
    try {
      const data = await AsyncStorage.getItem(USER_ACCESS_KEY);
      if (data) {
        this.userAccess = JSON.parse(data);
      }
    } catch (error) {
      console.warn(
        '[PermissionService] Error loading user access from storage:',
        error,
      );
    }
  }

  canAccessUser(userId: number): boolean {
    return this.userAccess?.user_ids?.includes(userId) || false;
  }

  getAccessibleUserIds(): number[] {
    return this.userAccess?.user_ids || [];
  }

  getAccessibleUsers(): UserAccessData['users'] {
    return this.userAccess?.users || [];
  }

  getAccessLevel(): AccessLevel | null {
    return this.accessLevel;
  }

  getCurrentEmployee(): CurrentEmployee | null {
    return this.currentEmployee;
  }

  getMobileMenuAccess(): MobileMenuAccessData | null {
    return this.mobileMenuAccess;
  }

  isSuperAdmin(): boolean {
    return this.accessLevel?.is_superadmin || false;
  }

  isManager(): boolean {
    return this.accessLevel?.is_manager || false;
  }

  isITGroup(): boolean {
    return this.currentEmployee?.group?.id === 4;
  }

  getGroupType(): number | null {
    if (
      this.currentEmployee?.group_type !== null &&
      this.currentEmployee?.group_type !== undefined
    ) {
      return this.currentEmployee.group_type;
    }
    if (this.currentEmployee?.group?.id) {
      return this.currentEmployee.group.id;
    }
    return null;
  }

  getPositionName(): string | null {
    const positionDetails = this.currentEmployee?.position_details;
    if (
      positionDetails &&
      typeof positionDetails === 'object' &&
      'position_name' in positionDetails
    ) {
      return positionDetails.position_name || null;
    }

    const position = this.currentEmployee?.position;
    if (
      position &&
      typeof position === 'object' &&
      'position_name' in position
    ) {
      return position.position_name || null;
    }

    if (typeof position === 'string') {
      return position;
    }

    return null;
  }

  getEmployeeId(): number | null {
    return this.currentEmployee?.employee_id || null;
  }

  async clearMobileMenuAccess(): Promise<void> {
    try {
      this.mobileMenuAccess = null;
      this.enabledMenuKeys.clear();
      await AsyncStorage.removeItem(MOBILE_MENU_ACCESS_KEY);
    } catch (error) {
      console.warn(
        '[PermissionService] Error clearing mobile menu access:',
        error,
      );
    }
  }

  async clearProductUserAccess(): Promise<void> {
    try {
      this.productAccess = null;
      this.userAccess = null;
      await AsyncStorage.removeItem(PRODUCT_ACCESS_KEY);
      await AsyncStorage.removeItem(USER_ACCESS_KEY);
    } catch (error) {
      console.warn(
        '[PermissionService] Error clearing product/user access:',
        error,
      );
    }
  }

  async clearEmployeeAccess(): Promise<void> {
    try {
      this.accessLevel = null;
      this.currentEmployee = null;
      await AsyncStorage.removeItem(EMPLOYEE_ACCESS_KEY);
      await AsyncStorage.removeItem(EMPLOYEE_DETAILS_KEY);
      await this.clearMobileMenuAccess();
      await this.clearProductUserAccess();
    } catch (error) {
      console.error(
        '[PermissionService] Error clearing employee access:',
        error,
      );
    }
  }

  canAccessLeaveManagement(): boolean {
    return this.hasMenuAccess('leave_management');
  }
  canAccessLeaveRequest(): boolean {
    return this.hasMenuAccess('leave_request');
  }
  canAccessLeaveApproval(): boolean {
    return this.hasMenuAccess('leave_approvals');
  }
  canAccessMyRequest(): boolean {
    return this.hasMenuAccess('my_request');
  }
  canAccessPermissionsMenu(): boolean {
    return this.hasMenuAccess('permissions');
  }
  canAccessCreateSampleOrder(): boolean {
    return this.hasMenuAccess('create_sample_order');
  }
  canAccessCreateSalesOrder(): boolean {
    return this.hasMenuAccess('create_sales_order');
  }
  canAccessSalesOrderList(): boolean {
    return this.hasMenuAccess('sales_order_list');
  }
  canAccessSalesApproval(): boolean {
    return this.hasMenuAccess('sales_order_approve');
  }
  canAccessSalesMis(): boolean {
    return this.hasMenuAccess('sales_mis');
  }
  canAccessSchemeManagement(): boolean {
    return this.hasMenuAccess('scheme_management');
  }
  canAccessSchemeListing(): boolean {
    return this.hasMenuAccess('scheme_listing');
  }
  canAccessSchemeCreation(): boolean {
    return this.hasMenuAccess('scheme_creation');
  }
  canAccessSchemeApprovalL1(): boolean {
    return this.hasMenuAccess('scheme_approval_l1');
  }
  canAccessSchemeApprovalL2(): boolean {
    return this.hasMenuAccess('scheme_approval_l2');
  }
  canAccessGlobalMisMonthwise(): boolean {
    return this.hasMenuAccess('global_mis_monthwise');
  }
  canAccessGlobalMisZonewise(): boolean {
    return this.hasMenuAccess('global_mis_zonewise');
  }
  canAccessGlobalMisRegionwise(): boolean {
    return this.hasMenuAccess('global_mis_regionwise');
  }
  canAccessGlobalMisProductwise(): boolean {
    return this.hasMenuAccess('global_mis_productwise');
  }
  canAccessGlobalMisSalesTrend(): boolean {
    return this.hasMenuAccess('global_mis_sales_trend');
  }
  canAccessGlobalMisDistributorTrend(): boolean {
    return this.hasMenuAccess('global_mis_distributor_trend');
  }
  canAccessGlobalMisDistributorWise(): boolean {
    return this.hasMenuAccess('global_mis_distributorwise');
  }
  canAccessBusinessMisZonewise(): boolean {
    return this.hasMenuAccess('business_mis_zonewise');
  }
  canAccessBusinessMisStatewise(): boolean {
    return this.hasMenuAccess('business_mis_statewise');
  }
  canAccessBusinessMisPersonwise(): boolean {
    return this.hasMenuAccess('business_mis_personwise');
  }
  canAccessRdHub(): boolean {
    return (
      this.hasMenuAccess('rd_management') || this.hasMenuAccess('rd_entry_list')
    );
  }
  canAccessRdList(): boolean {
    return this.hasMenuAccess('rd_entry_list');
  }
  canAccessRdCreate(): boolean {
    return this.hasMenuAccess('rd_entry_create');
  }
  canAccessRdEdit(): boolean {
    return this.hasMenuAccess('rd_entry_edit');
  }
  canAccessRdApprove(): boolean {
    return this.hasMenuAccess('rd_entry_approve');
  }
  canAccessTicketManagement(): boolean {
    return (
      this.hasMenuAccess('ticket_management') ||
      [
        'ticket_dashboard',
        'ticket_list',
        'ticket_create',
        'ticket_assign',
        'ticket_update',
        'ticket_close',
        'ticket_verify',
        'ticket_report',
      ].some((key) => this.hasMenuAccess(key))
    );
  }
  canAccessTicketDashboard(): boolean {
    return this.hasMenuAccess('ticket_dashboard');
  }
  canAccessTicketList(): boolean {
    return this.hasMenuAccess('ticket_list');
  }
  canAccessTicketCreate(): boolean {
    return this.hasMenuAccess('ticket_create');
  }
  canAccessTicketAssign(): boolean {
    return this.hasMenuAccess('ticket_assign');
  }
  canAccessTicketUpdate(): boolean {
    return this.hasMenuAccess('ticket_update');
  }
  canAccessTicketClose(): boolean {
    return this.hasMenuAccess('ticket_close');
  }
  canAccessTicketVerify(): boolean {
    return this.hasMenuAccess('ticket_verify');
  }
  canAccessTicketReport(): boolean {
    return this.hasMenuAccess('ticket_report');
  }
  canAccessSalesManagement(): boolean {
    return this.hasMenuAccess('sales_management');
  }
  canAccessPurchaseManagement(): boolean {
    return this.hasMenuAccess('purchase_management');
  }
  canAccessCreatePurchaseQuote(): boolean {
    return this.hasMenuAccess('create_pq');
  }
  canAccessPurchaseQuoteList(): boolean {
    return this.hasMenuAccess('pq_list');
  }
  canAccessPurchaseQuoteApproval(): boolean {
    return this.hasMenuAccess('pq_approval');
  }
  canAccessCreatePurchaseOrder(): boolean {
    return this.hasMenuAccess('create_po');
  }
  canAccessPurchaseOrderList(): boolean {
    return this.hasMenuAccess('po_list');
  }
  canAccessPurchaseOrderApproval(): boolean {
    return this.hasMenuAccess('po_approval');
  }
  canAccessMaintenanceManagement(): boolean {
    return this.hasMenuAccess('maintenance_management');
  }
  canAccessQualityManagement(): boolean {
    return (
      this.canAccessPurchaseQc() ||
      this.canAccessProductionQc() ||
      this.canAccessQaApproval() ||
      this.canAccessProductionQcView()
    );
  }
  canAccessPurchaseQc(): boolean {
    return (
      this.hasMenuAccess('purchase_qc') ||
      this.canAccessCreatePurchaseQc() ||
      this.canAccessPurchaseQcList() ||
      this.canEditPurchaseQc() ||
      this.canApprovePurchaseQc() ||
      this.hasMenuAccess('purchase_quality_check') ||
      this.hasMenuAccess('quality_check_purchase')
    );
  }
  canAccessCreatePurchaseQc(): boolean {
    return (
      this.hasMenuAccess('create_purchase_qc') ||
      this.hasLegacyPurchaseQcAccess()
    );
  }
  canAccessPurchaseQcList(): boolean {
    return (
      this.hasMenuAccess('purchase_qc_list') || this.hasLegacyPurchaseQcAccess()
    );
  }
  canEditPurchaseQc(): boolean {
    return (
      this.hasMenuAccess('edit_purchase_qc') || this.hasLegacyPurchaseQcAccess()
    );
  }
  canApprovePurchaseQc(): boolean {
    return (
      this.hasMenuAccess('approve_purchase_qc') ||
      this.hasLegacyPurchaseQcAccess()
    );
  }
  canAccessProductionQc(): boolean {
    return (
      this.hasMenuAccess('production_qc') ||
      this.hasMenuAccess('production_quality_check') ||
      this.hasMenuAccess('quality_check_production')
    );
  }
  canAccessQaApproval(): boolean {
    return this.hasMenuAccess('qa_approval');
  }
  canAccessProductionQcView(): boolean {
    return this.hasMenuAccess('production_qc_view');
  }
  canAccessQualityIndent(): boolean {
    return this.hasMenuAccess('quality_indent');
  }
  canAccessPurchaseMove(): boolean {
    return (
      this.hasMenuAccess('purchase_move') ||
      this.hasMenuAccess('purchase_move_inventory') ||
      this.hasMenuAccess('move_inventory_purchase')
    );
  }
  canAccessProductionMove(): boolean {
    return (
      this.hasMenuAccess('production_move') ||
      this.hasMenuAccess('production_move_inventory') ||
      this.hasMenuAccess('move_inventory_production')
    );
  }
  canAccessManualActivity(): boolean {
    return (
      this.hasMenuAccess('manual_activity') ||
      this.hasMenuAccess('create_ma') ||
      this.hasMenuAccess('activity_list') ||
      this.hasMenuAccess('manual_activity_create') ||
      this.hasMenuAccess('manual_activity_list')
    );
  }
  canAccessManualActivityCreate(): boolean {
    return (
      this.hasMenuAccess('create_ma') ||
      this.hasMenuAccess('manual_activity_create')
    );
  }
  canAccessManualActivityList(): boolean {
    return (
      this.hasMenuAccess('activity_list') ||
      this.hasMenuAccess('manual_activity_list')
    );
  }
  canAccessDashboardStats(): boolean {
    return this.currentEmployee !== null;
  }
  canAccessAttendance(): boolean {
    return this.currentEmployee !== null;
  }
  canAccessWorkInProgress(): boolean {
    return this.hasMenuAccess('work_in_progress');
  }
  canAccessCreateWorkOrder(): boolean {
    return this.hasMenuAccess('create_wo');
  }
  canAccessWorkOrderList(): boolean {
    return this.hasMenuAccess('wo_list');
  }
  canAccessCreateMrp(): boolean {
    return this.hasMenuAccess('create_mrp');
  }
  canAccessMrpList(): boolean {
    return this.hasMenuAccess('mrp_list');
  }
  canAccessPlanApprovalQueue(): boolean {
    return this.hasMenuAccess('approval_queue');
  }
  canAccessCreateJobCard(): boolean {
    return this.hasMenuAccess('create_job_card');
  }
  canAccessJobCardList(): boolean {
    return this.hasMenuAccess('job_card_list');
  }
  canAccessIssueProd(): boolean {
    return this.hasMenuAccess('issue_prod');
  }
  canAccessIssuePack(): boolean {
    return this.hasMenuAccess('issue_pack');
  }
  canAccessReceiveProd(): boolean {
    return this.hasMenuAccess('receive_prod');
  }
  canAccessReceivePack(): boolean {
    return this.hasMenuAccess('receive_pack');
  }
  canAccessPackingStatus(): boolean {
    return this.hasMenuAccess('packing_status');
  }
  canAccessCompleteProd(): boolean {
    return this.hasMenuAccess('complete_prod');
  }
  canAccessCompletePack(): boolean {
    return this.hasMenuAccess('complete_pack');
  }
  canAccessEmployeeWorkTracking(): boolean {
    return (
      this.hasMenuAccess('employee_work_tracking') ||
      this.canAccessEmployeeMyWork() ||
      this.canAccessEmployeeTeamBoard() ||
      this.canAccessEmployeeWorkAddEmployee() ||
      this.canAccessEmployeeWorkRecord() ||
      this.canAccessEmployeeWorkEditTime() ||
      this.canAccessEmployeeWorkCreate() ||
      this.canAccessEmployeeProductionWorkCreate() ||
      this.canAccessEmployeeWorkValidate() ||
      this.canAccessEmployeeWorkReports() ||
      this.canAccessMyWorkReport()
    );
  }
  canAccessEmployeeMyWork(): boolean {
    return this.hasMenuAccess('employee_my_work');
  }
  canAccessEmployeeTeamBoard(): boolean {
    return this.hasMenuAccess('employee_team_board');
  }
  canAccessEmployeeWorkAddEmployee(): boolean {
    return this.hasMenuAccess('employee_work_add_employee');
  }
  canAccessEmployeeWorkRecord(): boolean {
    return this.hasMenuAccess('employee_work_record');
  }
  canAccessEmployeeWorkEditTime(): boolean {
    return this.hasMenuAccess('employee_work_edit_time');
  }
  canAccessEmployeeWorkCreate(): boolean {
    return this.hasMenuAccess('employee_work_create');
  }
  canAccessEmployeeProductionWorkCreate(): boolean {
    return this.hasMenuAccess('employee_production_work_create');
  }
  canAccessEmployeeWorkValidate(): boolean {
    return this.hasMenuAccess('employee_work_validate');
  }
  canAccessEmployeeWorkReports(): boolean {
    return this.hasMenuAccess('employee_work_reports');
  }
  canAccessEmployeeTeamActivityRecord(): boolean {
    return this.hasMenuAccess('employee_team_activity_record');
  }
  canAccessMyWorkReport(): boolean {
    return this.hasMenuAccess('employee_my_work_report');
  }
  canAccessProfileMenu(): boolean {
    return this.hasMenuAccess('profile_menu');
  }
  canAccessProfile(): boolean {
    return this.hasMenuAccess('profile');
  }

  getAccessibleSalesMenus(): string[] {
    const menus: string[] = [];
    if (this.canAccessCreateSampleOrder()) menus.push('CreateSampleOrder');
    if (this.canAccessCreateSalesOrder()) menus.push('CreateSalesOrder');
    if (this.canAccessSalesOrderList()) menus.push('SalesOrderList');
    if (this.canAccessSalesApproval()) menus.push('SalesApproval');
    if (this.canAccessSalesMis()) menus.push('SalesMisHub');
    if (this.canAccessSchemeManagement()) menus.push('SchemeManagement');
    if (this.canAccessSchemeListing()) menus.push('SchemesList');
    if (this.canAccessSchemeCreation()) menus.push('SchemeCreate');
    if (this.canAccessSchemeApprovalL1()) menus.push('SchemeApprovalL1');
    if (this.canAccessSchemeApprovalL2()) menus.push('SchemeApprovalL2');
    if (this.canAccessBusinessMisZonewise()) menus.push('BusinessMisZonewise');
    if (this.canAccessBusinessMisStatewise())
      menus.push('BusinessMisStatewise');
    if (this.canAccessBusinessMisPersonwise())
      menus.push('BusinessMisPersonwise');
    return menus;
  }

  getAccessibleLeaveMenus(): string[] {
    const menus: string[] = [];
    if (this.canAccessLeaveManagement()) menus.push('LeaveManagement');
    if (this.canAccessLeaveRequest()) menus.push('LeaveRequest');
    if (this.canAccessMyRequest()) menus.push('MyLeaveRequests');
    if (this.canAccessPermissionsMenu()) menus.push('Permissions');
    if (this.canAccessLeaveApproval()) menus.push('LeaveApproval');
    return menus;
  }

  getAccessiblePurchaseMenus(): string[] {
    const menus: string[] = [];
    if (this.canAccessCreatePurchaseQuote()) menus.push('CreatePurchaseQuote');
    if (this.canAccessPurchaseQuoteList()) menus.push('PurchaseQuoteList');
    if (this.canAccessPurchaseQuoteApproval())
      menus.push('PurchaseQuoteApproval');
    if (this.canAccessCreatePurchaseOrder()) menus.push('CreatePurchaseOrder');
    if (this.canAccessPurchaseOrderList()) menus.push('PurchaseOrderList');
    if (this.canAccessPurchaseOrderApproval())
      menus.push('PurchaseOrderApproval');
    return menus;
  }

  getAccessibleWipMenus(): string[] {
    const menus: string[] = [];
    if (this.canAccessCreateWorkOrder()) menus.push('CreateWorkOrder');
    if (this.canAccessWorkOrderList()) menus.push('WorkOrderList');
    if (this.canAccessCreateMrp()) menus.push('CreateMrp');
    if (this.canAccessMrpList()) menus.push('MrpList');
    if (this.canAccessPlanApprovalQueue()) menus.push('PlanApprovalQueue');
    if (this.canAccessCreateJobCard()) menus.push('CreateJobCard');
    if (this.canAccessJobCardList()) menus.push('JobCardList');
    if (this.canAccessIssueProd()) menus.push('IssueProd');
    if (this.canAccessIssuePack()) menus.push('IssuePack');
    if (this.canAccessReceiveProd()) menus.push('ReceiveProd');
    if (this.canAccessReceivePack()) menus.push('ReceivePack');
    if (this.canAccessPackingStatus()) menus.push('PackingStatus');
    if (this.canAccessCompleteProd()) menus.push('CompleteProd');
    if (this.canAccessCompletePack()) menus.push('CompletePack');
    if (this.canAccessEmployeeMyWork()) menus.push('EmployeeMyWork');
    if (this.canAccessEmployeeTeamBoard()) menus.push('EmployeeWorkTeamBoard');
    if (this.canAccessEmployeeWorkCreate())
      menus.push('EmployeeWorkTaskCreate');
    if (this.canAccessEmployeeWorkValidate())
      menus.push('EmployeeWorkValidationQueue');
    if (this.canAccessEmployeeWorkReports()) menus.push('EmployeeWorkReports');
    if (this.canAccessMyWorkReport()) menus.push('EmployeeMyWorkReport');
    return menus;
  }

  getAccessibleMaintenanceMenus(): string[] {
    const menus: string[] = [];
    if (this.canAccessManualActivity()) menus.push('ManualActivity');
    if (this.canAccessManualActivityCreate()) menus.push('ManualActivityForm');
    if (this.canAccessManualActivityList()) menus.push('ManualActivityList');
    return menus;
  }

  getAccessibleQualityMenus(): string[] {
    const menus: string[] = [];
    if (this.canAccessCreatePurchaseQc()) menus.push('QcWorkflowSourceList');
    if (this.canAccessPurchaseQcList()) menus.push('PurchaseQcWorkflow');
    if (this.canAccessProductionQc()) menus.push('ProductionQcWorkflow');
    if (this.canAccessQaApproval()) menus.push('ProductionQcApprovalQueue');
    if (this.canAccessProductionQcView())
      menus.push('ProductionQcViewWorkflow');
    return menus;
  }

  printPermissions(): void {
    console.log('========== MOBILE MENU PERMISSIONS ==========');
    console.log('Employee:', this.currentEmployee?.name);
    console.log('Employee ID:', this.getEmployeeId());
    console.log('Position:', this.getPositionName());
    console.log('Group:', this.currentEmployee?.group?.name);
    console.log('Group Type:', this.getGroupType());
    console.log('Is Superadmin:', this.isSuperAdmin());
    console.log('Enabled Menu Keys:', Array.from(this.enabledMenuKeys));
    console.log('---------------------------------------------');
    console.log('Leave Management:', this.canAccessLeaveManagement());
    console.log('Leave Approval:', this.canAccessLeaveApproval());
    console.log('Sales Management:', this.canAccessSalesManagement());
    console.log('Create Sample Order:', this.canAccessCreateSampleOrder());
    console.log('Create Sales Order:', this.canAccessCreateSalesOrder());
    console.log('Sales Order List:', this.canAccessSalesOrderList());
    console.log('Sales Approval:', this.canAccessSalesApproval());
    console.log('Sales MIS:', this.canAccessSalesMis());
    console.log('Scheme Management:', this.canAccessSchemeManagement());
    console.log('Scheme Listing:', this.canAccessSchemeListing());
    console.log('Scheme Creation:', this.canAccessSchemeCreation());
    console.log('Scheme Approval L1:', this.canAccessSchemeApprovalL1());
    console.log('Scheme Approval L2:', this.canAccessSchemeApprovalL2());
    console.log('Business MIS Zone Wise:', this.canAccessBusinessMisZonewise());
    console.log(
      'Business MIS State Wise:',
      this.canAccessBusinessMisStatewise(),
    );
    console.log(
      'Business MIS Person Wise:',
      this.canAccessBusinessMisPersonwise(),
    );
    console.log('Purchase Management:', this.canAccessPurchaseManagement());
    console.log('Create Purchase Quote:', this.canAccessCreatePurchaseQuote());
    console.log('Purchase Quote List:', this.canAccessPurchaseQuoteList());
    console.log(
      'Purchase Quote Approval:',
      this.canAccessPurchaseQuoteApproval(),
    );
    console.log('Create Purchase Order:', this.canAccessCreatePurchaseOrder());
    console.log('Purchase Order List:', this.canAccessPurchaseOrderList());
    console.log(
      'Purchase Order Approval:',
      this.canAccessPurchaseOrderApproval(),
    );
    console.log(
      'Maintenance Management:',
      this.canAccessMaintenanceManagement(),
    );
    console.log('Quality Management:', this.canAccessQualityManagement());
    console.log('Purchase QC:', this.canAccessPurchaseQc());
    console.log('Production QC:', this.canAccessProductionQc());
    console.log('QA Approval:', this.canAccessQaApproval());
    console.log('Production QC View:', this.canAccessProductionQcView());
    console.log('Quality Indent:', this.canAccessQualityIndent());
    console.log('Purchase Move:', this.canAccessPurchaseMove());
    console.log('Production Move:', this.canAccessProductionMove());
    console.log('Manual Activity:', this.canAccessManualActivity());
    console.log(
      'Manual Activity Create:',
      this.canAccessManualActivityCreate(),
    );
    console.log('Manual Activity List:', this.canAccessManualActivityList());
    console.log('Work In Progress:', this.canAccessWorkInProgress());
    console.log('Accessible Sales Menus:', this.getAccessibleSalesMenus());
    console.log('Accessible Leave Menus:', this.getAccessibleLeaveMenus());
    console.log(
      'Accessible Purchase Menus:',
      this.getAccessiblePurchaseMenus(),
    );
    console.log(
      'Accessible Maintenance Menus:',
      this.getAccessibleMaintenanceMenus(),
    );
    console.log('Accessible Quality Menus:', this.getAccessibleQualityMenus());
    console.log('Accessible WIP Menus:', this.getAccessibleWipMenus());
    console.log('=============================================');
  }

  private normalizeMobileMenuResponse(
    payload: any,
  ): MobileMenuAccessData | null {
    const source = payload?.data?.menu_tree
      ? payload.data
      : payload?.menu_tree
        ? payload
        : null;
    if (!source || !Array.isArray(source.menu_tree)) {
      return null;
    }

    return {
      a_mobile_menu_access_id: source.a_mobile_menu_access_id,
      user_id: source.user_id,
      menu_tree: source.menu_tree,
    };
  }

  private rebuildEnabledMenuKeys(): void {
    this.enabledMenuKeys.clear();
    if (!this.mobileMenuAccess?.menu_tree) {
      return;
    }

    const walkNode = (menuKey: string, node: DynamicMenuNode) => {
      if (node?.enabled) {
        this.enabledMenuKeys.add(menuKey);
      }

      Object.entries(node).forEach(([childKey, childValue]) => {
        if (childKey === 'label' || childKey === 'enabled') {
          return;
        }

        if (childValue && typeof childValue === 'object') {
          walkNode(childKey, childValue as DynamicMenuNode);
        }
      });
    };

    this.mobileMenuAccess.menu_tree.forEach((entry) => {
      Object.entries(entry).forEach(([rootKey, rootNode]) => {
        if (rootNode && typeof rootNode === 'object') {
          walkNode(rootKey, rootNode as DynamicMenuNode);
        }
      });
    });
  }

  private hasMenuAccess(key: string): boolean {
    return this.enabledMenuKeys.has(key);
  }

  private hasLegacyPurchaseQcAccess(): boolean {
    const granularKeys = [
      'create_purchase_qc',
      'purchase_qc_list',
      'edit_purchase_qc',
      'approve_purchase_qc',
    ];
    const hasGranularAccess = granularKeys.some((key) =>
      this.hasMenuAccess(key),
    );

    return (
      !hasGranularAccess &&
      (this.hasMenuAccess('purchase_qc') ||
        this.hasMenuAccess('purchase_quality_check') ||
        this.hasMenuAccess('quality_check_purchase'))
    );
  }
}

export default new PermissionService();
