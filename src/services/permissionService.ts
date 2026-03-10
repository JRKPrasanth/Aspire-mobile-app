// Permission Service - manages employee access levels and menu visibility
import AsyncStorage from '@react-native-async-storage/async-storage';

const EMPLOYEE_ACCESS_KEY = 'employee_access_level';
const EMPLOYEE_DETAILS_KEY = 'employee_details';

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
  employee_id: number;
  employee_number: string;
  name: string;
  group: EmployeeGroup;
  position?: EmployeePosition;
  position_details?: EmployeePosition;
  group_type?: number; // 1, 4, 5, 14 etc
}

export interface EmployeeAccessData {
  access_level: AccessLevel;
  current_employee: CurrentEmployee;
}

class PermissionService {
  private accessLevel: AccessLevel | null = null;
  private currentEmployee: CurrentEmployee | null = null;

  // Group 3 (Accounts Team) user-level access definitions
  private readonly GROUP3_PO_LIST_APPROVE_ONLY = [673, 557, 429]; // Only PO List + PO Approve
  private readonly GROUP3_FULL_ACCESS = [159, 157]; // Full Purchase Management access

  // Group 7 (Purchase Team) user-level access definitions
  private readonly GROUP7_QUOTE_ORDER_ACCESS = [63, 146, 169, 498, 589]; // Quote + Order menus (no approval)

  // Save employee access data
  async saveEmployeeAccess(data: EmployeeAccessData): Promise<void> {
    try {
      this.accessLevel = data.access_level;
      this.currentEmployee = data.current_employee;
      
      await AsyncStorage.setItem(EMPLOYEE_ACCESS_KEY, JSON.stringify(data.access_level));
      await AsyncStorage.setItem(EMPLOYEE_DETAILS_KEY, JSON.stringify(data.current_employee));
      
      console.log('✅ Employee access saved:', {
        is_superadmin: data.access_level.is_superadmin,
        is_manager: data.access_level.is_manager,
        group: data.current_employee.group.name,
        group_type: data.current_employee.group_type,
        position: data.current_employee.position_details?.position_name || data.current_employee.position?.position_name
      });
    } catch (error) {
      console.error('Error saving employee access:', error);
    }
  }

  // Load employee access data from storage
  async loadEmployeeAccess(): Promise<void> {
    try {
      const accessStr = await AsyncStorage.getItem(EMPLOYEE_ACCESS_KEY);
      const employeeStr = await AsyncStorage.getItem(EMPLOYEE_DETAILS_KEY);
      
      if (accessStr && employeeStr) {
        this.accessLevel = JSON.parse(accessStr);
        this.currentEmployee = JSON.parse(employeeStr);
        console.log('✅ Employee access loaded from storage');
        console.log('📋 Loaded employee data:', {
          name: this.currentEmployee?.name,
          group_type: this.currentEmployee?.group_type,
          position_details: this.currentEmployee?.position_details,
          position: this.currentEmployee?.position,
          group: this.currentEmployee?.group,
        });
      }
    } catch (error) {
      console.error('Error loading employee access:', error);
    }
  }

  // Get current access level
  getAccessLevel(): AccessLevel | null {
    return this.accessLevel;
  }

  // Get current employee details
  getCurrentEmployee(): CurrentEmployee | null {
    return this.currentEmployee;
  }

  // Check if user is superadmin
  isSuperAdmin(): boolean {
    return this.accessLevel?.is_superadmin || false;
  }

  // Check if user is manager
  isManager(): boolean {
    return this.accessLevel?.is_manager || false;
  }

  // Check if user is in IT group (Group ID = 4)
  isITGroup(): boolean {
    return this.currentEmployee?.group?.id === 4;
  }

  // Get employee group type (maps from group_type field or falls back to group.id)
  getGroupType(): number | null {
    // Primary: use group_type if available
    if (this.currentEmployee?.group_type !== null && this.currentEmployee?.group_type !== undefined) {
      return this.currentEmployee.group_type;
    }
    // Fallback: use group.id as the group type identifier
    if (this.currentEmployee?.group?.id) {
      return this.currentEmployee.group.id;
    }
    return null;
  }

  // Get employee position name
  getPositionName(): string | null {
    // position_details has the actual position name (L1, L2, L3, etc)
    if (this.currentEmployee?.position_details?.position_name) {
      return this.currentEmployee.position_details.position_name;
    }
    // Fallback to position if it's stored as an object with position_name
    if (this.currentEmployee?.position && typeof this.currentEmployee.position === 'object' && 'position_name' in this.currentEmployee.position) {
      return (this.currentEmployee.position as any).position_name;
    }
    return null;
  }

  // Get employee ID
  getEmployeeId(): number | null {
    return this.currentEmployee?.employee_id || null;
  }

  // Clear employee access data
  async clearEmployeeAccess(): Promise<void> {
    try {
      this.accessLevel = null;
      this.currentEmployee = null;
      await AsyncStorage.removeItem(EMPLOYEE_ACCESS_KEY);
      await AsyncStorage.removeItem(EMPLOYEE_DETAILS_KEY);
      console.log('✅ Employee access cleared');
    } catch (error) {
      console.error('Error clearing employee access:', error);
    }
  }

  // ========== MENU ACCESS CONTROL ==========

  // Check if user can access Leave Approval menu
  canAccessLeaveApproval(): boolean {
    // Superadmin: Full access
    if (this.isSuperAdmin()) return true;
    
    // Manager: Full access
    if (this.isManager()) return true;
    
    // Non-manager: No access to Leave Approval
    return false;
  }

  // Check if user can access any Leave Management menu
  // Sales groups (group_id:14) CANNOT access Leave Management unless they are managers
  canAccessLeaveManagement(): boolean {
    // Superadmin: Full access
    if (this.isSuperAdmin()) return true;
    
    // Managers can always access Leave Management (overrides group restrictions)
    // if (this.isManager()) return true;
    
    // ALL Sales group types cannot access Leave Management
    // Sales groups are identified by group.id:14
    const salesGroupTypes = [14];
    const groupType = this.getGroupType();
    
    if (groupType !== null && groupType !== undefined && salesGroupTypes.includes(groupType)) {
      console.log(`[PermissionService] Leave Access Denied - GroupType ${groupType} is sales group, not allowed`);
      return false;
    }
    
    // All non-sales groups can access Leave Management
    console.log(`[PermissionService] Leave Access Allowed - GroupType ${groupType} is non-sales group`);
    return true;
  }

  // Check if user can access Create Sample Order
  canAccessCreateSampleOrder(): boolean {
    const groupType = this.getGroupType();
    const position = this.getPositionName();
    
    console.log('[canAccessCreateSampleOrder] Checking access:', {
      groupType,
      position,
      currentEmployee: this.currentEmployee,
      position_details: this.currentEmployee?.position_details,
      position_field: this.currentEmployee?.position,
    });
    
    // Superadmin: Full access
    if (this.isSuperAdmin()) return true;
    
    // IT Group: Full access (temporary)
    if (this.isITGroup()) return true;
    
    // Marketing personnel and allowed sales groups (1, 4, 5, 14, 15)
    // Allow L1 through L5 to access sample orders (L1 typically creates samples;
    // L2-L5 should also be able to access sample order functionality per new requirement)
    const allowedGroupTypes = [1, 4, 5, 14, 15];
    const allowedPositions = ['L1', 'L2', 'L3', 'L4', 'L5'];

    if (groupType !== null && groupType !== undefined && allowedGroupTypes.includes(groupType)) {
      if (allowedPositions.includes(position || '')) {
        console.log('✅ Access granted: group_type in allowed list AND position in', allowedPositions);
        return true;
      } else {
        console.log('❌ Access denied: group_type allowed but position not in allowed list:', position);
      }
    }

    // Fallback: allow if position is one of allowedPositions
    const fallbackAccess = allowedPositions.includes(position || '');
    console.log(`Fallback check: position in ${JSON.stringify(allowedPositions)} ? ${fallbackAccess}`);
    return fallbackAccess;
  }

  // Check if user can access Create Sales Order
  canAccessCreateSalesOrder(): boolean {
    const groupType = this.getGroupType();
    
    // Superadmin: Full access
    if (this.isSuperAdmin()) return true;
    
    // IT Group: Full access (temporary)
    if (this.isITGroup()) return true;
    
    // Marketing personnel and allowed sales groups (1, 4, 5, 14, 15) with L2, L3 positions
    const allowedGroupTypes = [1, 4, 5, 14, 15];
    const position = this.getPositionName();
    
    if (groupType !== null && groupType !== undefined && allowedGroupTypes.includes(groupType)) {
      // If in allowed group and L2 or L3 position, grant access
      if (position === 'L2' || position === 'L3' || position === 'L4' || position === 'L5') {
        return true;
      }
    }
    
    // Fallback: L2, L3 positions can access
    return position === 'L2' || position === 'L3' || position === 'L4' || position === 'L5';
  }

  // Check if user can access Sales Order List
  canAccessSalesOrderList(): boolean {
    const groupType = this.getGroupType();
    
    // Superadmin: Full access
    if (this.isSuperAdmin()) return true;
    
    // IT Group: Full access (temporary)
    if (this.isITGroup()) return true;
    
    // Marketing personnel and allowed sales groups (1, 4, 5, 14, 15) with L2, L3 positions
    const allowedGroupTypes = [1, 4, 5, 14, 15];
    const position = this.getPositionName();
    
    if (groupType !== null && groupType !== undefined && allowedGroupTypes.includes(groupType)) {
      // If in allowed group and L2 or L3 position, grant access
      if (position === 'L2' || position === 'L3' ||position === 'L4' || position === 'L5') {
        return true;
      }
    }
    
    // Fallback: L2, L3 positions can access
    return position === 'L2' || position === 'L3' || position === 'L4' || position === 'L5';
  }

  // Check if user can access Sales Approval
  canAccessSalesApproval(): boolean {
    const groupType = this.getGroupType();
    
    // Superadmin: Full access
    if (this.isSuperAdmin()) return true;
    
    // IT Group: Full access (temporary)
    if (this.isITGroup()) return true;
    
    // Marketing personnel and allowed sales groups (1, 4, 5, 14, 15) with L4, L5 positions
    const allowedGroupTypes = [1, 4, 5, 14, 15];
    const position = this.getPositionName();
    
    if (groupType !== null && groupType !== undefined && allowedGroupTypes.includes(groupType)) {
      // If in allowed group and L4 or L5 position, grant access
      if (position === 'L4' || position === 'L5' || position === 'L2' || position === 'L3') {
        return true;
      }
    }
    
    // Fallback: L4, L5 positions can access
    return position === 'L4' || position === 'L5' || position === 'L2' || position === 'L3';
  }

  // Check if user can access any Sales Management menu
  // Only group_type = 1, 4, 5, 14, 15 can access Sales Management
  canAccessSalesManagement(): boolean {
    const groupType = this.getGroupType();
    
    // Superadmin: Full access
    if (this.isSuperAdmin()) return true;
    
    // Only allowed group types can access Sales Management
    const allowedGroupTypes = [1, 4, 5, 14, 15];
    if (groupType !== null && groupType !== undefined) {
      const hasAccess = allowedGroupTypes.includes(groupType);
      console.log(`[PermissionService] Sales Access Check - GroupType: ${groupType}, AllowedGroups: [${allowedGroupTypes}], HasAccess: ${hasAccess}`);
      return hasAccess;
    }
    
    console.log(`[PermissionService] Sales Access - GroupType is null/undefined, checking fallback`);
    
    // Fallback to position-based check if group_type not available
    // IT Group: Full access (temporary)
    if (this.isITGroup()) return true;
    
    // Anyone with L1, L2, L3, L4, or L5 position
    const position = this.getPositionName();
    return ['L1', 'L2', 'L3', 'L4', 'L5'].includes(position || '');
  }

  // Check if user can access any Purchase Management menu
  // Only specific groups (1, 3, 4, 7, 15) can access Purchase Management
  canAccessPurchaseManagement(): boolean {
    // Superadmin: Full access
    if (this.isSuperAdmin()) return true;
    
    // Only allowed group types can access Purchase Management
    const allowedGroupTypes = [1, 3, 4, 7, 15];
    const groupType = this.getGroupType();
    
    if (groupType !== null && groupType !== undefined) {
      const hasAccess = allowedGroupTypes.includes(groupType);
      console.log(`[PermissionService] Purchase Access Check - GroupType: ${groupType}, AllowedGroups: [${allowedGroupTypes}], HasAccess: ${hasAccess}`);
      return hasAccess;
    }
    
    // If no group type, deny access
    console.log(`[PermissionService] Purchase Access Denied - GroupType is null/undefined`);
    return false;
  }

  // Get accessible sales menus for current user
  getAccessibleSalesMenus(): string[] {
    const menus: string[] = [];
    
    if (this.canAccessCreateSampleOrder()) {
      menus.push('CreateSampleOrder');
    }
    
    if (this.canAccessCreateSalesOrder()) {
      menus.push('CreateSalesOrder');
    }
    
    if (this.canAccessSalesOrderList()) {
      menus.push('SalesOrderList');
    }
    
    if (this.canAccessSalesApproval()) {
      menus.push('SalesApproval');
    }
    
    return menus;
  }

  // Get accessible leave menus for current user
  getAccessibleLeaveMenus(): string[] {
    const menus: string[] = [
      'LeaveRequest',
      'MyLeaveRequests',
      'LeaveManagement'
    ];
    
    if (this.canAccessLeaveApproval()) {
      menus.push('LeaveApproval');
    }
    
    return menus;
  }

  // Check if user can access Create Purchase Quote
  canAccessCreatePurchaseQuote(): boolean {
    // Superadmin: Full access
    if (this.isSuperAdmin()) return true;
    
    const groupType = this.getGroupType();
    const employeeId = this.getEmployeeId();
    
    // Only specific groups can access Purchase Management
    const allowedGroupTypes = [1, 3, 4, 7, 15];
    if (groupType === null || groupType === undefined || !allowedGroupTypes.includes(groupType)) {
      return false;
    }
    
    // Group 3 (Accounts): Only 159, 157 can create quotes
    if (groupType === 3) {
      return employeeId !== null && this.GROUP3_FULL_ACCESS.includes(employeeId);
    }
    
    // Group 7 (Purchase): All listed users can create quotes
    if (groupType === 7) {
      return employeeId !== null && this.GROUP7_QUOTE_ORDER_ACCESS.includes(employeeId);
    }
    
    // Other allowed groups (1, 4, 15) have full access
    return true;
  }

  // Check if user can access Purchase Quote List
  canAccessPurchaseQuoteList(): boolean {
    // Superadmin: Full access
    if (this.isSuperAdmin()) return true;
    
    const groupType = this.getGroupType();
    const employeeId = this.getEmployeeId();
    
    // Only specific groups can access Purchase Management
    const allowedGroupTypes = [1, 3, 4, 7, 15];
    if (groupType === null || groupType === undefined || !allowedGroupTypes.includes(groupType)) {
      return false;
    }
    
    // Group 3 (Accounts): Only 159, 157 can view quote list
    if (groupType === 3) {
      return employeeId !== null && this.GROUP3_FULL_ACCESS.includes(employeeId);
    }
    
    // Group 7 (Purchase): All listed users can view quote list
    if (groupType === 7) {
      return employeeId !== null && this.GROUP7_QUOTE_ORDER_ACCESS.includes(employeeId);
    }
    
    // Other allowed groups (1, 4, 15) have full access
    return true;
  }

  // Check if user can access Purchase Quote Approval
  canAccessPurchaseQuoteApproval(): boolean {
    // Superadmin: Full access
    if (this.isSuperAdmin()) return true;
    
    const groupType = this.getGroupType();
    const employeeId = this.getEmployeeId();
    
    // Only specific groups can access Purchase Management
    const allowedGroupTypes = [1, 3, 4, 7, 15];
    if (groupType === null || groupType === undefined || !allowedGroupTypes.includes(groupType)) {
      return false;
    }
    
    // Group 3 (Accounts): Only 159, 157 can approve quotes
    if (groupType === 3) {
      return employeeId !== null && this.GROUP3_FULL_ACCESS.includes(employeeId);
    }
    
    // Group 7 (Purchase): NO access to quote approval
    if (groupType === 7) {
      return false;
    }
    
    // Other allowed groups (1, 4, 15) have full access
    return true;
  }

  // Check if user can access Create Purchase Order
  canAccessCreatePurchaseOrder(): boolean {
    // Superadmin: Full access
    if (this.isSuperAdmin()) return true;
    
    const groupType = this.getGroupType();
    const employeeId = this.getEmployeeId();
    
    // Only specific groups can access Purchase Management
    const allowedGroupTypes = [1, 3, 4, 7, 15];
    if (groupType === null || groupType === undefined || !allowedGroupTypes.includes(groupType)) {
      return false;
    }
    
    // Group 3 (Accounts): Only 159, 157 can create orders
    if (groupType === 3) {
      return employeeId !== null && this.GROUP3_FULL_ACCESS.includes(employeeId);
    }
    
    // Group 7 (Purchase): All listed users can create orders
    if (groupType === 7) {
      return employeeId !== null && this.GROUP7_QUOTE_ORDER_ACCESS.includes(employeeId);
    }
    
    // Other allowed groups (1, 4, 15) have full access
    return true;
  }

  // Check if user can access Purchase Order List
  canAccessPurchaseOrderList(): boolean {
    // Superadmin: Full access
    if (this.isSuperAdmin()) return true;
    
    const groupType = this.getGroupType();
    const employeeId = this.getEmployeeId();
    
    console.log(`[canAccessPurchaseOrderList] Checking - GroupType: ${groupType}, EmployeeId: ${employeeId}`);
    
    // Only specific groups can access Purchase Management
    const allowedGroupTypes = [1, 3, 4, 7, 15];
    if (groupType === null || groupType === undefined || !allowedGroupTypes.includes(groupType)) {
      console.log(`[canAccessPurchaseOrderList] ❌ Group ${groupType} not in allowed list`);
      return false;
    }
    
    // Group 3 (Accounts): All listed users can view order list
    if (groupType === 3) {
      const hasAccess = employeeId !== null && (
        this.GROUP3_PO_LIST_APPROVE_ONLY.includes(employeeId) || 
        this.GROUP3_FULL_ACCESS.includes(employeeId)
      );
      console.log(`[canAccessPurchaseOrderList] Group 3 - EmployeeId ${employeeId} in PO_LIST_APPROVE [${this.GROUP3_PO_LIST_APPROVE_ONLY}]? ${this.GROUP3_PO_LIST_APPROVE_ONLY.includes(employeeId || 0)}`);
      console.log(`[canAccessPurchaseOrderList] Group 3 - EmployeeId ${employeeId} in FULL_ACCESS [${this.GROUP3_FULL_ACCESS}]? ${this.GROUP3_FULL_ACCESS.includes(employeeId || 0)}`);
      console.log(`[canAccessPurchaseOrderList] Group 3 result: ${hasAccess}`);
      return hasAccess;
    }
    
    // Group 7 (Purchase): All listed users can view order list
    if (groupType === 7) {
      const hasAccess = employeeId !== null && this.GROUP7_QUOTE_ORDER_ACCESS.includes(employeeId);
      console.log(`[canAccessPurchaseOrderList] Group 7 result: ${hasAccess}`);
      return hasAccess;
    }
    
    // Other allowed groups (1, 4, 15) have full access
    console.log(`[canAccessPurchaseOrderList] ✅ Other allowed group - Full access`);
    return true;
  }

  // Check if user can access Purchase Order Approval
  canAccessPurchaseOrderApproval(): boolean {
    // Superadmin: Full access
    if (this.isSuperAdmin()) return true;
    
    const groupType = this.getGroupType();
    const employeeId = this.getEmployeeId();
    
    console.log(`[canAccessPurchaseOrderApproval] Checking - GroupType: ${groupType}, EmployeeId: ${employeeId}`);
    
    // Only specific groups can access Purchase Management
    const allowedGroupTypes = [1, 3, 4, 7, 15];
    if (groupType === null || groupType === undefined || !allowedGroupTypes.includes(groupType)) {
      console.log(`[canAccessPurchaseOrderApproval] ❌ Group ${groupType} not in allowed list`);
      return false;
    }
    
    // Group 3 (Accounts): Users 673, 557, 429, 159, 157 can approve orders
    if (groupType === 3) {
      const hasAccess = employeeId !== null && (
        this.GROUP3_PO_LIST_APPROVE_ONLY.includes(employeeId) || 
        this.GROUP3_FULL_ACCESS.includes(employeeId)
      );
      console.log(`[canAccessPurchaseOrderApproval] Group 3 - EmployeeId ${employeeId} in PO_LIST_APPROVE [${this.GROUP3_PO_LIST_APPROVE_ONLY}]? ${this.GROUP3_PO_LIST_APPROVE_ONLY.includes(employeeId || 0)}`);
      console.log(`[canAccessPurchaseOrderApproval] Group 3 - EmployeeId ${employeeId} in FULL_ACCESS [${this.GROUP3_FULL_ACCESS}]? ${this.GROUP3_FULL_ACCESS.includes(employeeId || 0)}`);
      console.log(`[canAccessPurchaseOrderApproval] Group 3 result: ${hasAccess}`);
      return hasAccess;
    }
    
    // Group 7 (Purchase): NO access to order approval
    if (groupType === 7) {
      console.log(`[canAccessPurchaseOrderApproval] ❌ Group 7 (Purchase) - No approval access`);
      return false;
    }
    
    // Other allowed groups (1, 4, 15) have full access
    console.log(`[canAccessPurchaseOrderApproval] ✅ Other allowed group - Full access`);
    return true;
  }

  // Debug: Print current permissions
  printPermissions(): void {
    console.log('========== EMPLOYEE PERMISSIONS ==========');
    console.log('Employee:', this.currentEmployee?.name);
    console.log('Employee ID:', this.getEmployeeId());
    console.log('Position:', this.getPositionName());
    console.log('Group:', this.currentEmployee?.group?.name);
    console.log('Group Type:', this.getGroupType());
    console.log('Is Superadmin:', this.isSuperAdmin());
    console.log('Is Manager:', this.isManager());
    console.log('Is IT Group:', this.isITGroup());
    console.log('-------------------------------------------');
    console.log('Leave Management:');
    console.log('  - Can Access:', this.canAccessLeaveManagement() ? '✅' : '❌');
    console.log('  - Leave Approval:', this.canAccessLeaveApproval() ? '✅' : '❌');
    console.log('-------------------------------------------');
    console.log('Sales Management:');
    console.log('  - Can Access:', this.canAccessSalesManagement() ? '✅' : '❌');
    console.log('  - Create Sample Order:', this.canAccessCreateSampleOrder() ? '✅' : '❌');
    console.log('  - Create Sales Order:', this.canAccessCreateSalesOrder() ? '✅' : '❌');
    console.log('  - Sales Order List:', this.canAccessSalesOrderList() ? '✅' : '❌');
    console.log('  - Sales Approval:', this.canAccessSalesApproval() ? '✅' : '❌');
    console.log('-------------------------------------------');
    console.log('Purchase Management:');
    console.log('  - Can Access:', this.canAccessPurchaseManagement() ? '✅' : '❌');
    console.log('  - Create Purchase Quote:', this.canAccessCreatePurchaseQuote() ? '✅' : '❌');
    console.log('  - Purchase Quote List:', this.canAccessPurchaseQuoteList() ? '✅' : '❌');
    console.log('  - Purchase Quote Approval:', this.canAccessPurchaseQuoteApproval() ? '✅' : '❌');
    console.log('  - Create Purchase Order:', this.canAccessCreatePurchaseOrder() ? '✅' : '❌');
    console.log('  - Purchase Order List:', this.canAccessPurchaseOrderList() ? '✅' : '❌');
    console.log('  - Purchase Order Approval:', this.canAccessPurchaseOrderApproval() ? '✅' : '❌');
    console.log('==========================================');
  }
}

export default new PermissionService();
