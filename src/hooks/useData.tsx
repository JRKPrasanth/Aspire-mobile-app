import React, {useCallback, useContext, useEffect, useState} from 'react';
import Storage from '@react-native-async-storage/async-storage';
import TokenService from '../services/tokenService';

import {
  IArticle,
  ICategory,
  IProduct,
  IUser,
  IUseData,
  ITheme,
} from '../constants/types';

import {
  USERS,
  FOLLOWING,
  TRENDING,
  CATEGORIES,
  ARTICLES,
} from '../constants/mocks';
import {light} from '../constants';

export const DataContext = React.createContext({});

export const DataProvider = ({children}: {children: React.ReactNode}) => {
  const [isDark, setIsDark] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState(false);
  const [isLoading, setIsLoading] = useState(true);
  const [theme, setTheme] = useState<ITheme>(light);
  const [user, setUser] = useState<IUser>(USERS[0]);
  const [users, setUsers] = useState<IUser[]>(USERS);
  const [following, setFollowing] = useState<IProduct[]>(FOLLOWING);
  const [trending, setTrending] = useState<IProduct[]>(TRENDING);
  const [categories, setCategories] = useState<ICategory[]>(CATEGORIES);
  const [articles, setArticles] = useState<IArticle[]>(ARTICLES);
  const [article, setArticle] = useState<IArticle>({});

  // get isDark mode from storage
  const getIsDark = useCallback(async () => {
    // get preferance gtom storage
    const isDarkJSON = await Storage.getItem('isDark');

    if (isDarkJSON !== null) {
      // set isDark / compare if has updated
      setIsDark(JSON.parse(isDarkJSON));
    }
  }, [setIsDark]);

  // get isLoggedIn from storage - Check for valid token and Remember Me
  const getIsLoggedIn = useCallback(async () => {
    try {
      // Remove old AsyncStorage login state (migration)
      await Storage.removeItem('isLoggedIn');
      
      // Check if user enabled Remember Me
      const rememberMe = await TokenService.getRememberMe();
      console.log('Remember Me:', rememberMe);
      
      if (!rememberMe) {
        // User didn't enable Remember Me, clear tokens and logout
        console.log('Remember Me disabled, clearing tokens');
        await TokenService.clearAll();
        setIsLoggedIn(false);
        return;
      }

      // Check if we have a valid token
      const token = await TokenService.getToken();
      const user = await TokenService.getUser();
      
      if (!token || !user) {
        console.log('No token or user found');
        setIsLoggedIn(false);
        return;
      }

      // Check if token is expired
      const isExpired = await TokenService.isTokenExpired();
      console.log('Token expired:', isExpired);
      
      if (isExpired) {
        // Try to refresh the token
        const ApiService = (await import('../services/api')).default;
        const refreshed = await ApiService.refreshTokenPublic();
        
        if (!refreshed) {
          // Refresh failed - if no refresh token available, continue anyway
          const refreshToken = await TokenService.getRefreshToken();
          if (!refreshToken) {
            console.log('No refresh token available, continuing with existing token');
            // Continue with existing token - will fail on API call if truly expired
          } else {
            console.log('Token refresh failed, logging out');
            await TokenService.clearAll();
            setIsLoggedIn(false);
            return;
          }
        }
      }

      // Token is valid, auto-login
      console.log('Auto-login: Token is valid, user:', user);
      
      // Load employee access data from storage
      try {
        const PermissionService = (await import('../services/permissionService')).default;
        await PermissionService.loadEmployeeAccess();
        console.log('✅ Employee access data loaded during auto-login');
      } catch (permError) {
        console.warn('Error loading employee permissions during auto-login:', permError);
      }
      
      setIsLoggedIn(true);
    } catch (error) {
      console.error('Error checking login state:', error);
      setIsLoggedIn(false);
    }
  }, [setIsLoggedIn]);

  // handle isDark mode
  const handleIsDark = useCallback(
    (payload: boolean) => {
      // set isDark / compare if has updated
      setIsDark(payload);
      // save preferance to storage
      Storage.setItem('isDark', JSON.stringify(payload));
    },
    [setIsDark],
  );

  // handle Login
  const handleLogin = useCallback(
    (payload: boolean) => {
      console.log('handleLogin called with:', payload);
      setIsLoggedIn(payload);
      // Don't save to old AsyncStorage anymore
    },
    [setIsLoggedIn],
  );

  // handle Logout
  const handleLogout = useCallback(async () => {
    console.log('handleLogout called');
    try {
      // Import ApiService dynamically to avoid circular dependencies
      const ApiService = (await import('../services/api')).default;
      await ApiService.logout();
    } catch (error) {
      console.error('Logout API error:', error);
    }
    
    // Clear all tokens and user data
    await TokenService.clearAll();
    
    // Clear employee permissions
    const PermissionService = (await import('../services/permissionService')).default;
    await PermissionService.clearEmployeeAccess();
    
    setIsLoggedIn(false);
  }, [setIsLoggedIn]);

  // handle users / profiles
  const handleUsers = useCallback(
    (payload: IUser[]) => {
      // set users / compare if has updated
      if (JSON.stringify(payload) !== JSON.stringify(users)) {
        setUsers({...users, ...payload});
      }
    },
    [users, setUsers],
  );

  // handle user
  const handleUser = useCallback(
    (payload: IUser) => {
      // set user / compare if has updated
      if (JSON.stringify(payload) !== JSON.stringify(user)) {
        setUser(payload);
      }
    },
    [user, setUser],
  );

  // handle Article
  const handleArticle = useCallback(
    (payload: IArticle) => {
      // set article / compare if has updated
      if (JSON.stringify(payload) !== JSON.stringify(article)) {
        setArticle(payload);
      }
    },
    [article, setArticle],
  );

  // get initial data for: isDark & language
  useEffect(() => {
    const initializeData = async () => {
      try {
        await getIsDark();
        await getIsLoggedIn();
      } catch (error) {
        console.error('Error initializing data:', error);
      } finally {
        setIsLoading(false);
      }
    };

    initializeData();
  }, [getIsDark, getIsLoggedIn]);

  // change theme based on isDark updates
  useEffect(() => {
    setTheme(isDark ? light : light);
  }, [isDark]);

  const contextValue = {
    isDark,
    isLoggedIn,
    isLoading,
    handleIsDark,
    handleLogin,
    handleLogout,
    theme,
    setTheme,
    user,
    users,
    handleUsers,
    handleUser,
    following,
    setFollowing,
    trending,
    setTrending,
    categories,
    setCategories,
    articles,
    setArticles,
    article,
    handleArticle,
  };

  return (
    <DataContext.Provider value={contextValue}>{children}</DataContext.Provider>
  );
};

export const useData = () => useContext(DataContext) as IUseData;
