// API Configuration
// Update this when your Laravel backend goes live

const isDevelopment = __DEV__;

// Replace with your computer's local IP for development testing
// Find your IP: Run 'ipconfig' in Windows or 'ifconfig' in Mac/Linux
const DEV_API_URL   = 'https://jrkerpaspire.in/api'; // Your local IP
const PROD_API_URL  = 'https://jrkerpaspire.in/api'; // Update when going live

export const API_CONFIG = {
  baseURL: isDevelopment ? DEV_API_URL : PROD_API_URL,
  timeout: 60000, // 60 seconds - increased for write operations with complex backend logic
};

// API Endpoints
export const API_ENDPOINTS = {
  login: '/authlogin',  // Changed from /authlogin to /login (standard Laravel endpoint)
  changeRequiredPassword: '/auth/password/change-required',
  logout: '/logout',
  refresh: '/refresh-token',
  user: '/me',
  // Add more endpoints as needed
};

export default API_CONFIG;
