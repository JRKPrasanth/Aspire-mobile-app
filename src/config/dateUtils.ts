import dayjs from 'dayjs';

/**
 * Format date as dd/mm/yyyy for consistent display across all devices
 * Uses local date without timezone conversion
 * @param date - Date object or string
 * @returns Formatted date string in dd/mm/yyyy format
 */
export const formatDateDisplay = (date: Date | string | null | undefined): string => {
  // Handle null/undefined/empty early
  if (!date) return '';

  const dateObj = typeof date === 'string' ? new Date(date) : date;

  // If the parsed date is invalid return empty
  if (!(dateObj instanceof Date) || isNaN(dateObj.getTime())) return '';

  // Get local date components without timezone conversion
  const year = dateObj.getFullYear();
  
  // Reject invalid years (0, negative, or unreasonable dates like year 1)
  if (year <= 1900 || year > 2100) return '';

  const month = String(dateObj.getMonth() + 1).padStart(2, '0');
  const day = String(dateObj.getDate()).padStart(2, '0');

  // Validate month and day are reasonable
  if (parseInt(month) < 1 || parseInt(month) > 12) return '';
  if (parseInt(day) < 1 || parseInt(day) > 31) return '';

  return `${day}/${month}/${year}`;
};

/**
 * Format date as YYYY-MM-DD for API requests (ISO format)
 * Uses local date without timezone conversion
 * @param date - Date object or string
 * @returns Formatted date string in YYYY-MM-DD format
 */
export const formatDateAPI = (date: Date | string | null | undefined): string => {
  // Handle null/undefined/empty early
  if (!date) return '';

  const dateObj = typeof date === 'string' ? new Date(date) : date;

  // If the parsed date is invalid return empty
  if (!(dateObj instanceof Date) || isNaN(dateObj.getTime())) return '';

  // Get local date components without timezone conversion
  const year = dateObj.getFullYear();
  const month = String(dateObj.getMonth() + 1).padStart(2, '0');
  const day = String(dateObj.getDate()).padStart(2, '0');

  return `${year}-${month}-${day}`;
};

/**
 * Get today's date at start of day
 * @returns Date object
 */
export const getTodayDate = (): Date => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return today;
};

/**
 * Get a date N days from today
 * @param days - Number of days to add
 * @returns Date object
 */
export const getDateFromToday = (days: number): Date => {
  const date = new Date();
  date.setDate(date.getDate() + days);
  date.setHours(0, 0, 0, 0);
  return date;
};

/**
 * Convert Date object to display format and API format
 * @param date - Date object
 * @returns Object with both display and API formats
 */
export const formatDate = (date: Date) => {
  return {
    display: formatDateDisplay(date),
    api: formatDateAPI(date),
  };
};
