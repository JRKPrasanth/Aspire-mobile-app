// Token Service - manages JWT tokens in AsyncStorage
import AsyncStorage from '@react-native-async-storage/async-storage';

const TOKEN_KEY = 'auth_token';
const REFRESH_TOKEN_KEY = 'refresh_token';
const USER_KEY = 'user_data';
const REMEMBER_ME_KEY = 'remember_me';
const TOKEN_EXPIRY_KEY = 'token_expiry';

class TokenService {
  // Save access token
  async saveToken(token: string): Promise<void> {
    try {
      await AsyncStorage.setItem(TOKEN_KEY, token);
    } catch (error) {
      console.error('Error saving token:', error);
    }
  }

  // Get access token
  async getToken(): Promise<string | null> {
    try {
      return await AsyncStorage.getItem(TOKEN_KEY);
    } catch (error) {
      console.error('Error getting token:', error);
      return null;
    }
  }

  // Save refresh token
  async saveRefreshToken(refreshToken: string): Promise<void> {
    try {
      await AsyncStorage.setItem(REFRESH_TOKEN_KEY, refreshToken);
    } catch (error) {
      console.error('Error saving refresh token:', error);
    }
  }

  // Get refresh token
  async getRefreshToken(): Promise<string | null> {
    try {
      return await AsyncStorage.getItem(REFRESH_TOKEN_KEY);
    } catch (error) {
      console.error('Error getting refresh token:', error);
      return null;
    }
  }

  // Save user data
  async saveUser(user: any): Promise<void> {
    try {
      console.log('Saving user data:', user);
      await AsyncStorage.setItem(USER_KEY, JSON.stringify(user));
    } catch (error) {
      console.error('Error saving user:', error);
    }
  }

  // Get user data
  async getUser(): Promise<any | null> {
    try {
      const user = await AsyncStorage.getItem(USER_KEY);
      return user ? JSON.parse(user) : null;
    } catch (error) {
      console.error('Error getting user:', error);
      return null;
    }
  }

  // Save Remember Me preference
  async saveRememberMe(remember: boolean): Promise<void> {
    try {
      await AsyncStorage.setItem(REMEMBER_ME_KEY, JSON.stringify(remember));
    } catch (error) {
      console.error('Error saving remember me:', error);
    }
  }

  // Get Remember Me preference
  async getRememberMe(): Promise<boolean> {
    try {
      const remember = await AsyncStorage.getItem(REMEMBER_ME_KEY);
      return remember ? JSON.parse(remember) : false;
    } catch (error) {
      console.error('Error getting remember me:', error);
      return false;
    }
  }

  // Save token expiry time
  async saveTokenExpiry(expiresIn: number): Promise<void> {
    try {
      const expiryTime = Date.now() + expiresIn * 1000; // Convert seconds to milliseconds
      await AsyncStorage.setItem(TOKEN_EXPIRY_KEY, expiryTime.toString());
    } catch (error) {
      console.error('Error saving token expiry:', error);
    }
  }

  // Check if token is expired or about to expire (within 5 minutes)
  async isTokenExpired(): Promise<boolean> {
    try {
      const expiryTime = await AsyncStorage.getItem(TOKEN_EXPIRY_KEY);
      if (!expiryTime) return true;
      
      const now = Date.now();
      const expiry = parseInt(expiryTime, 10);
      const fiveMinutes = 5 * 60 * 1000; // 5 minutes in milliseconds
      
      // Return true if expired or will expire within 5 minutes
      return now >= (expiry - fiveMinutes);
    } catch (error) {
      console.error('Error checking token expiry:', error);
      return true;
    }
  }

  // Clear all auth data
  async clearAll(): Promise<void> {
    try {
      await AsyncStorage.multiRemove([TOKEN_KEY, REFRESH_TOKEN_KEY, USER_KEY, TOKEN_EXPIRY_KEY]);
      // Keep remember me preference
    } catch (error) {
      console.error('Error clearing auth data:', error);
    }
  }

  // Clear all including remember me
  async clearAllIncludingRememberMe(): Promise<void> {
    try {
      await AsyncStorage.multiRemove([TOKEN_KEY, REFRESH_TOKEN_KEY, USER_KEY, REMEMBER_ME_KEY, TOKEN_EXPIRY_KEY]);
    } catch (error) {
      console.error('Error clearing all auth data:', error);
    }
  }
}

export default new TokenService();
