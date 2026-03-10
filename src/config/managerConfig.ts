/**
 * Manager Configuration
 * 
 * This file contains the criteria to determine if an employee is a manager/approver.
 * Adjust these values based on your company's organizational structure.
 */

export const ManagerConfig = {
  /**
   * Group IDs that indicate manager/supervisor roles
   * Examples:
   * - 1: Superadmin
   * - 2: Admin
   * - 3: Manager
   * - 4: Team Lead
   */
  managerGroupIds: [1, 2, 3],

  /**
   * Job Title IDs that indicate manager positions
   * Examples:
   * - 19: Manager
   * - 20: Senior Manager
   * - 21: Department Head
   * - 22: Team Lead
   */
  managerJobTitles: [19, 20, 21, 22],

  /**
   * Position IDs that indicate manager positions
   * Examples based on your position_details:
   * - 15: G4 (Grade 4) - Manager level
   * - 31: Higher grade positions
   */
  managerPositions: [15, 31],

  /**
   * Check if employee is a manager based on available data
   * @param userData - Employee data from TokenService
   * @param pendingApprovals - Count of pending approvals from API
   * @returns boolean - true if employee is a manager
   */
  isManager: (userData: any, pendingApprovals: number): boolean => {
    // Method 1: If they have pending approvals, they must be a manager
    if (pendingApprovals > 0) {
      return true;
    }

    // Method 2: Check group_id
    if (userData?.group_id && ManagerConfig.managerGroupIds.includes(userData.group_id)) {
      return true;
    }

    // Method 3: Check job_title
    if (userData?.job_title && ManagerConfig.managerJobTitles.includes(Number(userData.job_title))) {
      return true;
    }

    // Method 4: Check position
    if (userData?.position && ManagerConfig.managerPositions.includes(Number(userData.position))) {
      return true;
    }

    // Method 5: Check if reporting_manager or reporting_manager_1 is null/empty
    // (Top-level managers don't report to anyone)
    if (!userData?.reporting_manager && !userData?.reporting_manager1) {
      return true;
    }

    return false;
  }
};

export default ManagerConfig;
