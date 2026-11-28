import React, {useEffect, useRef} from 'react';
import {AppState, Platform, StatusBar, View} from 'react-native';
import {SafeAreaProvider} from 'react-native-safe-area-context';
import {useFonts} from 'expo-font';
import {NavigationContainer, DefaultTheme} from '@react-navigation/native';
// import * as SplashScreen from 'expo-splash-screen';
import Menu from './Menu';
import {useData, ThemeProvider, TranslationProvider} from '../hooks';
import UserAnalyticsService from '../services/UserAnalyticsService';
import SessionGuardService from '../services/SessionGuardService';
import AppErrorBoundary from '../components/AppErrorBoundary';

// SplashScreen logic removed to prevent overlay issues
export default () => {
  const {isDark, theme, setTheme, isLoggedIn, user, handleLogout} = useData();
  const logoutOnBackground =
    user?.session_policy?.logout_on_background !== false;
  const idleTimeoutMs =
    user?.session_policy?.idle_timeout_minutes === null
      ? null
      : user?.session_policy?.idle_timeout_minutes
        ? user.session_policy.idle_timeout_minutes * 60 * 1000
        : undefined;
  const navigationRef = useRef<any>(null);
  const routeNameRef = useRef<string | undefined>(undefined);

  /* set the status bar based on isDark constant */
  useEffect(() => {
    if (Platform.OS === 'android') {
      // Edge-to-Edge: transparent status bar so the gradient bleeds behind it.
      // setBackgroundColor('transparent') is required on API 30 (Android 11)
      // to prevent the white/black background-color bug with WindowInsetsCompat.
      StatusBar.setTranslucent(true);
      StatusBar.setBackgroundColor('transparent');
    }
    StatusBar.setBarStyle(isDark ? 'light-content' : 'dark-content');
    return () => {
      StatusBar.setBarStyle('default');
    };
  }, [isDark]);

  useEffect(() => {
    if (!isLoggedIn || !user?.id) {
      SessionGuardService.stop();
      return;
    }

    SessionGuardService.start({
      onIdleTimeout: async () => {
        console.log('Idle timeout reached. Logging out user.');
        await handleLogout();
      },
      onSessionExpired: async () => {
        console.warn('Session expired callback received. Logging out user.');
        await handleLogout();
      },
      idleTimeoutMs,
    });

    void UserAnalyticsService.ensureActiveSession(String(user.id));
    void UserAnalyticsService.flushPendingActivities();

    const subscription = AppState.addEventListener('change', (nextState) => {
      if (nextState === 'active') {
        void SessionGuardService.handleAppBecameActive();
        void UserAnalyticsService.ensureActiveSession(String(user.id));
        void UserAnalyticsService.flushPendingActivities();
      }

      if (
        nextState === 'background' &&
        logoutOnBackground &&
        !SessionGuardService.hasExternalActivity()
      ) {
        console.log('App moved to background. Logging out user immediately.');
        void handleLogout({
          skipApi: true,
          reason: 'app_background',
        });
      }

      if (
        nextState === 'background' &&
        logoutOnBackground &&
        SessionGuardService.hasExternalActivity()
      ) {
        console.log(
          'Background logout skipped during trusted external activity.',
        );
      }
    });

    return () => {
      subscription.remove();
      SessionGuardService.stop();
    };
  }, [handleLogout, idleTimeoutMs, isLoggedIn, logoutOnBackground, user?.id]);

  // load custom fonts
  const [fontsLoaded] = useFonts({
    'OpenSans-Light': theme.assets.OpenSansLight,
    'OpenSans-Regular': theme.assets.OpenSansRegular,
    'OpenSans-SemiBold': theme.assets.OpenSansSemiBold,
    'OpenSans-ExtraBold': theme.assets.OpenSansExtraBold,
    'OpenSans-Bold': theme.assets.OpenSansBold,
  });

  if (!fontsLoaded) {
    return null;
  }

  const navigationTheme = {
    ...DefaultTheme,
    dark: isDark,
    colors: {
      ...DefaultTheme.colors,
      border: 'rgba(0,0,0,0)',
      text: String(theme.colors.text),
      card: String(theme.colors.card),
      primary: String(theme.colors.primary),
      notification: String(theme.colors.primary),
      background: String(theme.colors.background),
    },
  };

  return (
    <AppErrorBoundary>
      <SafeAreaProvider>
        <TranslationProvider>
          <ThemeProvider theme={theme} setTheme={setTheme}>
            <View
              style={{flex: 1}}
              onTouchStart={() => SessionGuardService.markActivity('touch')}
            >
              <NavigationContainer
                ref={navigationRef}
                theme={navigationTheme}
                onReady={() => {
                  routeNameRef.current =
                    navigationRef.current?.getCurrentRoute?.()?.name;
                  if (isLoggedIn && user?.id && routeNameRef.current) {
                    SessionGuardService.markActivity('navigation_ready');
                    void UserAnalyticsService.trackScreenView(
                      String(user.id),
                      routeNameRef.current,
                    );
                  }
                }}
                onStateChange={() => {
                  const currentRouteName =
                    navigationRef.current?.getCurrentRoute?.()?.name;

                  if (
                    isLoggedIn &&
                    user?.id &&
                    currentRouteName &&
                    routeNameRef.current !== currentRouteName
                  ) {
                    routeNameRef.current = currentRouteName;
                    SessionGuardService.markActivity('navigation_change');
                    void UserAnalyticsService.trackScreenView(
                      String(user.id),
                      currentRouteName,
                    );
                  }
                }}
              >
                <Menu />
              </NavigationContainer>
            </View>
          </ThemeProvider>
        </TranslationProvider>
      </SafeAreaProvider>
    </AppErrorBoundary>
  );
};
