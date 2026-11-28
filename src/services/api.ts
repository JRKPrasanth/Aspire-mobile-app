// API Service - handles all API calls with JWT authentication
import {API_CONFIG, API_ENDPOINTS} from '../config/api';
import TokenService from './tokenService';
import fileUploadService from './FileUploadService';
import SessionGuardService from './SessionGuardService';
import CrashBreadcrumbService from './CrashBreadcrumbService';

interface LoginCredentials {
  employee_number: string;
  password: string;
  company_id: string;
  fcm_token?: string;
  latitude?: number;
  longitude?: number;
}

interface ApiResponse {
  success: boolean;
  data?: any;
  message?: string;
  error?: string;
}

class ApiService {
  private baseURL: string;
  private timeout: number;
  private isRefreshing: boolean = false;
  private failedQueue: Array<{
    resolve: (value?: any) => void;
    reject: (reason?: any) => void;
  }> = [];

  private async buildRefreshFailureResult(): Promise<{
    token: string | null;
    shouldLogout: boolean;
  }> {
    const refreshToken = await TokenService.getRefreshToken();
    if (!refreshToken) {
      return {token: null, shouldLogout: true};
    }

    return {token: null, shouldLogout: false};
  }

  private buildSessionExpiredResponse(): ApiResponse {
    return {
      success: false,
      error: 'Session expired. Please login again.',
      data: {
        sessionExpired: true,
      },
    };
  }

  constructor() {
    this.baseURL = API_CONFIG.baseURL;
    this.timeout = API_CONFIG.timeout;
  }

  private shouldTrackApiEndpoint(endpoint: string): boolean {
    const skipPatterns = [
      API_ENDPOINTS.login,
      API_ENDPOINTS.logout,
      API_ENDPOINTS.refresh,
      '/analytics/batch',
      '/user/activity/log',
      '/user/session/',
      '/devices/register',
      '/devices/check-duplicate',
    ];

    return !skipPatterns.some((pattern) => endpoint.includes(pattern));
  }

  private async trackApiCall(
    endpoint: string,
    method: string,
    statusCode: number,
    durationMs: number,
    success: boolean,
    requiresAuth: boolean,
  ): Promise<void> {
    try {
      if (!requiresAuth || !this.shouldTrackApiEndpoint(endpoint)) {
        return;
      }

      const user = await TokenService.getUser();
      if (!user?.id) {
        return;
      }

      const UserAnalyticsService = (await import('./UserAnalyticsService'))
        .default;
      await UserAnalyticsService.trackApiHit(
        String(user.id),
        endpoint,
        method,
        statusCode,
        durationMs,
        success,
      );
    } catch (error) {
      console.warn('API activity tracking failed:', error);
    }
  }

  // Process queue of failed requests after token refresh
  private processQueue(error: any = null, token: string | null = null) {
    this.failedQueue.forEach((prom) => {
      if (error) {
        prom.reject(error);
      } else {
        prom.resolve(token);
      }
    });
    this.failedQueue = [];
  }

  // Refresh JWT token (private method for auto-refresh)
  private async refreshToken(): Promise<{
    token: string | null;
    shouldLogout: boolean;
  }> {
    try {
      const refreshToken = await TokenService.getRefreshToken();
      if (!refreshToken) {
        return {token: null, shouldLogout: true};
      }

      const response = await fetch(`${this.baseURL}${API_ENDPOINTS.refresh}`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({refresh_token: refreshToken}),
      });

      const data = await response.json();

      if (response.ok && data.access_token) {
        await TokenService.saveToken(data.access_token);
        fileUploadService.setAuthToken(data.access_token);
        if (data.refresh_token) {
          await TokenService.saveRefreshToken(data.refresh_token);
        }
        if (data.expires_in) {
          await TokenService.saveTokenExpiry(data.expires_in);
        }
        return {token: data.access_token, shouldLogout: false};
      }

      if (response.status === 401 || response.status === 403) {
        return {token: null, shouldLogout: true};
      }

      return {token: null, shouldLogout: false};
    } catch (error) {
      console.error('Token refresh error:', error);
      return this.buildRefreshFailureResult();
    }
  }

  // Public method to manually refresh token (for app startup)
  async refreshTokenPublic(): Promise<boolean> {
    const result = await this.refreshToken();
    return result.token !== null;
  }

  // Generic fetch wrapper with automatic token refresh
  private async request(
    endpoint: string,
    options: RequestInit = {},
    requiresAuth: boolean = false,
  ): Promise<ApiResponse> {
    const url = `${this.baseURL}${endpoint}`;
    console.log(`[API] Calling endpoint: ${url}`);
    void CrashBreadcrumbService.add('API', 'request_start', {
      endpoint,
      method: (options.method || 'GET').toUpperCase(),
      requiresAuth,
    });
    const startedAt = Date.now();
    const defaultHeaders: any = {Accept: 'application/json'};
    // Native fetch must set the multipart boundary itself for FormData uploads.
    if (!(options.body instanceof FormData)) {
      defaultHeaders['Content-Type'] = 'application/json';
    }

    // Add authorization header if required
    if (requiresAuth) {
      const token = await TokenService.getToken();
      if (token) {
        defaultHeaders['Authorization'] = `Bearer ${token}`;
      }
      SessionGuardService.markActivity(
        `api_prepare_${(options.method || 'GET').toUpperCase()}`,
      );
    }

    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), this.timeout);

      const response = await fetch(url, {
        ...options,
        headers: {
          ...defaultHeaders,
          ...options.headers,
        },
        signal: controller.signal,
      });

      clearTimeout(timeoutId);

      if (requiresAuth) {
        SessionGuardService.markActivity(
          `api_${(options.method || 'GET').toUpperCase()}`,
        );
      }

      // Handle 401 Unauthorized - token expired
      if (response.status === 401 && requiresAuth) {
        if (this.isRefreshing) {
          // Wait for token refresh to complete
          return new Promise((resolve, reject) => {
            this.failedQueue.push({resolve, reject});
          })
            .then(async () => {
              // Retry the original request with new token
              const newToken = await TokenService.getToken();
              if (newToken) {
                const retryHeaders = {
                  ...defaultHeaders,
                  ...options.headers,
                  Authorization: `Bearer ${newToken}`,
                };
                const retryResponse = await fetch(url, {
                  ...options,
                  headers: retryHeaders,
                });
                const retryData = await retryResponse.json();
                return {
                  success: retryResponse.ok,
                  data: retryData,
                  message: retryData.message,
                };
              }
              return {
                success: false,
                error: 'Authentication failed',
              };
            })
            .catch((error) => ({
              success: false,
              error: error.message,
            }));
        }

        this.isRefreshing = true;

        try {
          const refreshResult = await this.refreshToken();
          if (refreshResult.token) {
            this.processQueue(null, refreshResult.token);
            this.isRefreshing = false;

            // Retry the original request with new token
            const retryHeaders = {
              ...defaultHeaders,
              ...options.headers,
              Authorization: `Bearer ${refreshResult.token}`,
            };
            const retryResponse = await fetch(url, {
              ...options,
              headers: retryHeaders,
            });
            const retryData = await retryResponse.json();
            return {
              success: retryResponse.ok,
              data: retryData,
              message: retryData.message,
            };
          } else {
            this.processQueue(new Error('Token refresh failed'), null);
            this.isRefreshing = false;
            if (refreshResult.shouldLogout) {
              console.warn(
                `[API] Session expired while calling ${endpoint}. Triggering logout.`,
              );
              await SessionGuardService.handleSessionExpired();
              return this.buildSessionExpiredResponse();
            }
            return {
              success: false,
              error: 'Unable to refresh session right now. Please try again.',
            };
          }
        } catch (refreshError) {
          this.processQueue(refreshError, null);
          this.isRefreshing = false;
          const refreshFailure = await this.buildRefreshFailureResult();
          if (refreshFailure.shouldLogout) {
            console.warn(
              `[API] Session refresh failed while calling ${endpoint}. Triggering logout.`,
            );
            await SessionGuardService.handleSessionExpired();
            return this.buildSessionExpiredResponse();
          }
          return {
            success: false,
            error: 'Unable to refresh session right now. Please try again.',
          };
        }
      }

      let data;
      let responseText: string = '';
      try {
        responseText = await response.text();
        data = JSON.parse(responseText);
      } catch (parseError: any) {
        console.error('[API] JSON Parse Error:', parseError.message);
        console.error('[API] Response status:', response.status);
        console.error('[API] Endpoint:', url);
        console.error(
          '[API] Raw response text:',
          responseText.substring(0, 500),
        );

        // Check for 404 error
        if (response.status === 404) {
          return {
            success: false,
            error: `Endpoint not found (404): ${url}. Check if the backend API is running and the endpoint exists.`,
          };
        }

        return {
          success: false,
          error: `Invalid JSON response: ${parseError.message}`,
        };
      }

      if (!response.ok) {
        void CrashBreadcrumbService.add('API', 'request_http_error', {
          endpoint,
          status: response.status,
          durationMs: Date.now() - startedAt,
        });
        void this.trackApiCall(
          endpoint,
          (options.method || 'GET').toUpperCase(),
          response.status,
          Date.now() - startedAt,
          false,
          requiresAuth,
        );
        return {
          success: false,
          error: data.message || 'Request failed',
          data,
        };
      }

      void this.trackApiCall(
        endpoint,
        (options.method || 'GET').toUpperCase(),
        response.status,
        Date.now() - startedAt,
        true,
        requiresAuth,
      );

      void CrashBreadcrumbService.add('API', 'request_success', {
        endpoint,
        status: response.status,
        durationMs: Date.now() - startedAt,
      });

      return {
        success: true,
        data,
        message: data.message,
      };
    } catch (error: any) {
      console.error('API Error:', error);
      console.error('API Error Message:', error.message);
      void CrashBreadcrumbService.add('API', 'request_exception', {
        endpoint,
        method: (options.method || 'GET').toUpperCase(),
        error: error?.message || 'Unknown API error',
      });

      // Handle SSL/TLS errors on Android 7
      if (
        error.message &&
        (error.message.includes('Network request failed') ||
          error.message.includes('SSL') ||
          error.message.includes('Certificate') ||
          error.message.includes('CERTIFICATE_VERIFY_FAILED'))
      ) {
        console.error('[Android 7] SSL/TLS Certificate Error detected');
        console.error('[Android 7] Trying with alternative connection...');
        return {
          success: false,
          error:
            'Network connection failed. Please check: 1) Backend server is running, 2) Device has internet connection, 3) Try on a newer Android device if using Android 7',
        };
      }

      return {
        success: false,
        error: error.message || 'Network error occurred',
      };
    }
  }

  // Login API call
  async login(credentials: LoginCredentials): Promise<ApiResponse> {
    console.log('[API] Login Request:', {
      endpoint: API_ENDPOINTS.login,
      fullURL: `${this.baseURL}${API_ENDPOINTS.login}`,
      credentials: {
        employee_number: credentials.employee_number,
        company_id: credentials.company_id,
        hasPassword: !!credentials.password,
        hasLocation: !!(credentials.latitude && credentials.longitude),
      },
    });

    const response = await this.request(API_ENDPOINTS.login, {
      method: 'POST',
      body: JSON.stringify(credentials),
    });

    // Save tokens and user data on successful login
    if (response.success && response.data) {
      if (response.data.access_token) {
        await TokenService.saveToken(response.data.access_token);
        fileUploadService.setAuthToken(response.data.access_token);
      }
      if (response.data.refresh_token) {
        await TokenService.saveRefreshToken(response.data.refresh_token);
      }
      // Save token expiry time
      if (response.data.expires_in) {
        await TokenService.saveTokenExpiry(response.data.expires_in);
      }
      // Save user data (excluding sensitive fields)
      if (response.data.user) {
        await TokenService.saveUser(response.data.user);
      }
    }

    return response;
  }

  async changeRequiredPassword(
    passwordChangeToken: string,
    password: string,
    passwordConfirmation: string,
  ): Promise<ApiResponse> {
    return this.request(API_ENDPOINTS.changeRequiredPassword, {
      method: 'POST',
      body: JSON.stringify({
        password_change_token: passwordChangeToken,
        password,
        password_confirmation: passwordConfirmation,
      }),
    });
  }

  // Logout API call
  async logout(): Promise<ApiResponse> {
    const response = await this.request(
      API_ENDPOINTS.logout,
      {
        method: 'POST',
      },
      true, // requires authentication
    );

    // Clear local storage regardless of API response
    await TokenService.clearAll();
    fileUploadService.setAuthToken('');

    return response;
  }

  // Get user details
  async getUser(): Promise<ApiResponse> {
    return this.request(
      API_ENDPOINTS.user,
      {
        method: 'GET',
      },
      true, // requires authentication
    );
  }

  // Generic authenticated GET request
  async get(
    endpoint: string,
    options?: {headers?: Record<string, string>; params?: Record<string, any>},
  ): Promise<ApiResponse> {
    let url = endpoint;
    if (options?.params && Object.keys(options.params).length > 0) {
      const queryString = Object.entries(options.params)
        .filter(([, v]) => v !== undefined && v !== null)
        .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
        .join('&');
      if (queryString) url = `${endpoint}?${queryString}`;
    }
    return this.request(
      url,
      {
        method: 'GET',
        headers: options?.headers,
      },
      true,
    );
  }

  // Generic authenticated POST request
  async post(
    endpoint: string,
    data: any,
    options?: {headers?: Record<string, string>},
  ): Promise<ApiResponse> {
    return this.request(
      endpoint,
      {
        method: 'POST',
        body: data instanceof FormData ? data : JSON.stringify(data),
        headers: options?.headers,
      },
      true,
    );
  }

  // Generic authenticated PUT request
  async put(endpoint: string, data: any): Promise<ApiResponse> {
    return this.request(
      endpoint,
      {
        method: 'PUT',
        body: JSON.stringify(data),
      },
      true,
    );
  }

  // Generic authenticated PATCH request
  async patch(endpoint: string, data: any): Promise<ApiResponse> {
    return this.request(
      endpoint,
      {
        method: 'PATCH',
        body: JSON.stringify(data),
      },
      true,
    );
  }

  // Generic authenticated DELETE request
  async delete(endpoint: string): Promise<ApiResponse> {
    return this.request(
      endpoint,
      {
        method: 'DELETE',
      },
      true,
    );
  }

  // Fetch employee access level and permissions
  async getEmployeeAccess(groupId?: number): Promise<ApiResponse> {
    const endpoint = groupId
      ? `/department/${groupId}/employees`
      : '/employee/access'; // Fallback endpoint if available

    return this.request(
      endpoint,
      {
        method: 'GET',
      },
      true,
    );
  }

  // Fetch full employee details by ID
  async getEmployeeDetails(employeeId: number): Promise<ApiResponse> {
    return this.request(
      `/employee/${employeeId}`,
      {
        method: 'GET',
      },
      true,
    );
  }
}

export default new ApiService();
