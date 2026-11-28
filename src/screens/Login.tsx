import React, {useState, useRef, useEffect} from 'react';
import {
  Text,
  TextInput,
  TouchableOpacity,
  Image,
  KeyboardAvoidingView,
  Platform,
  StyleSheet,
  ActivityIndicator,
  View,
  ScrollView,
  Modal,
  Alert,
} from 'react-native';
import {LinearGradient} from 'expo-linear-gradient';
import {BlurView} from 'expo-blur';
import Constants from 'expo-constants';
import {Ionicons} from '@expo/vector-icons';
import * as Location from 'expo-location';
import Animated, {
  useSharedValue,
  useAnimatedStyle,
  withTiming,
  withSpring,
  withRepeat,
  Easing,
  FadeIn,
  FadeOut,
  SlideInDown,
  SlideOutDown,
  interpolate,
  Extrapolate,
  useAnimatedReaction,
} from 'react-native-reanimated';
import ApiService from '../services/api';
import TokenService from '../services/tokenService';
import PermissionService from '../services/permissionService';
import {useData} from '../hooks';
import useTheme from '../hooks/useTheme';
import {TawkChatView} from '../components';
import {
  initializeDeviceTracking,
  setupPeriodicSync,
} from '../services/trackingAPI';
import PasswordChangeRequired from './PasswordChangeRequired';

type LoginProps = {
  onLoginSuccess: () => void;
};

export default function Login({onLoginSuccess}: LoginProps) {
  const {handleUser} = useData();
  const {colors} = useTheme();
  const appVersion = Constants.expoConfig?.version ?? '1.0.0';
  const [employeeNumber, setEmployeeNumber] = useState('');
  const [password, setPassword] = useState('');
  const [companyId, setCompanyId] = useState('1');
  const [companyName, setCompanyName] = useState(
    "Dr.JRK's Research and Pharma",
  );
  const [showCompanyPicker, setShowCompanyPicker] = useState(false);
  const [rememberMe, setRememberMe] = useState(false);
  const [message, setMessage] = useState('');
  const [messageType, setMessageType] = useState<'error' | 'success'>('error');
  const [isLoading, setIsLoading] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [employeeNumberFocused, setEmployeeNumberFocused] = useState(false);
  const [passwordFocused, setPasswordFocused] = useState(false);
  const [showSupportChat, setShowSupportChat] = useState(false);
  const [passwordChangeToken, setPasswordChangeToken] = useState<string | null>(
    null,
  );

  // Animation shared values for Reanimated
  const logoScale = useSharedValue(0);
  const logoOpacity = useSharedValue(0);
  const titleOpacity = useSharedValue(0);
  const subtitleOpacity = useSharedValue(0);
  const employeeFieldTranslateX = useSharedValue(50);
  const employeeFieldOpacity = useSharedValue(0);
  const passwordFieldTranslateX = useSharedValue(50);
  const passwordFieldOpacity = useSharedValue(0);
  const companyFieldTranslateX = useSharedValue(50);
  const companyFieldOpacity = useSharedValue(0);
  const buttonTranslateY = useSharedValue(50);
  const buttonOpacity = useSharedValue(0);
  const buttonScale = useSharedValue(1);
  const toastOpacity = useSharedValue(0);
  const toastTranslateY = useSharedValue(-30);
  const shakeX = useSharedValue(0);
  const blobTopPulse = useSharedValue(1);
  const blobBottomPulse = useSharedValue(1);
  const passwordEyeRotation = useSharedValue(0);
  const employeeFieldScale = useSharedValue(1);
  const passwordFieldScale = useSharedValue(1);
  const companyFieldScale = useSharedValue(1);

  // Initialize entrance animations on mount
  useEffect(() => {
    // Logo animation
    logoScale.value = withTiming(1, {
      duration: 600,
      easing: Easing.out(Easing.cubic),
    });
    logoOpacity.value = withTiming(1, {duration: 600});

    // Staggered text animations
    setTimeout(() => {
      titleOpacity.value = withTiming(1, {duration: 500});
    }, 200);

    setTimeout(() => {
      subtitleOpacity.value = withTiming(1, {duration: 500});
    }, 350);

    // Staggered form field animations
    setTimeout(() => {
      employeeFieldTranslateX.value = withTiming(0, {
        duration: 500,
        easing: Easing.out(Easing.cubic),
      });
      employeeFieldOpacity.value = withTiming(1, {duration: 500});
    }, 500);

    setTimeout(() => {
      passwordFieldTranslateX.value = withTiming(0, {
        duration: 500,
        easing: Easing.out(Easing.cubic),
      });
      passwordFieldOpacity.value = withTiming(1, {duration: 500});
    }, 700);

    setTimeout(() => {
      companyFieldTranslateX.value = withTiming(0, {
        duration: 500,
        easing: Easing.out(Easing.cubic),
      });
      companyFieldOpacity.value = withTiming(1, {duration: 500});
    }, 900);

    // Button entrance animation
    setTimeout(() => {
      buttonTranslateY.value = withTiming(0, {
        duration: 500,
        easing: Easing.out(Easing.cubic),
      });
      buttonOpacity.value = withTiming(1, {duration: 500});
    }, 1100);

    // Floating blob pulse animations
    blobTopPulse.value = withRepeat(
      withTiming(1.1, {duration: 3000, easing: Easing.inOut(Easing.sin)}),
      -1,
      true,
    );

    blobBottomPulse.value = withRepeat(
      withTiming(0.9, {duration: 4000, easing: Easing.inOut(Easing.sin)}),
      -1,
      true,
    );
  }, []);

  const companies = [
    {id: '1', name: "Dr.JRK's Research and Pharma"},
    {id: '2', name: 'Company 2'},
    {id: '3', name: 'Company 3'},
  ];

  // Animated styles
  const logoAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{scale: logoScale.value}],
    opacity: logoOpacity.value,
  }));

  const titleAnimatedStyle = useAnimatedStyle(() => ({
    opacity: titleOpacity.value,
  }));

  const subtitleAnimatedStyle = useAnimatedStyle(() => ({
    opacity: subtitleOpacity.value,
  }));

  const employeeFieldAnimatedStyle = useAnimatedStyle(() => ({
    transform: [
      {translateX: employeeFieldTranslateX.value},
      {scale: employeeFieldScale.value},
    ],
    opacity: employeeFieldOpacity.value,
  }));

  const passwordFieldAnimatedStyle = useAnimatedStyle(() => ({
    transform: [
      {translateX: passwordFieldTranslateX.value},
      {scale: passwordFieldScale.value},
    ],
    opacity: passwordFieldOpacity.value,
  }));

  const companyFieldAnimatedStyle = useAnimatedStyle(() => ({
    transform: [
      {translateX: companyFieldTranslateX.value},
      {scale: companyFieldScale.value},
    ],
    opacity: companyFieldOpacity.value,
  }));

  const buttonAnimatedStyle = useAnimatedStyle(() => ({
    transform: [
      {scale: buttonScale.value},
      {translateY: buttonTranslateY.value},
    ],
    opacity: buttonOpacity.value,
  }));

  const toastAnimatedStyle = useAnimatedStyle(() => ({
    opacity: toastOpacity.value,
    transform: [{translateY: toastTranslateY.value}],
  }));

  const shakeAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{translateX: shakeX.value}],
  }));

  const blobTopAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{scale: blobTopPulse.value}],
  }));

  const blobBottomAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{scale: blobBottomPulse.value}],
  }));

  const passwordEyeAnimatedStyle = useAnimatedStyle(() => ({
    transform: [{rotate: `${passwordEyeRotation.value * 180}deg`}],
  }));

  const handleEmployeeFieldFocus = () => {
    setEmployeeNumberFocused(true);
    employeeFieldScale.value = withTiming(1.02, {duration: 200});
  };

  const handleEmployeeFieldBlur = () => {
    setEmployeeNumberFocused(false);
    employeeFieldScale.value = withTiming(1, {duration: 200});
  };

  const handlePasswordFieldFocus = () => {
    setPasswordFocused(true);
    passwordFieldScale.value = withTiming(1.02, {duration: 200});
  };

  const handlePasswordFieldBlur = () => {
    setPasswordFocused(false);
    passwordFieldScale.value = withTiming(1, {duration: 200});
  };

  const handleCompanyFieldPress = () => {
    companyFieldScale.value = withTiming(1.02, {duration: 150});
    setTimeout(() => {
      companyFieldScale.value = withTiming(1, {duration: 150});
    }, 150);
    setShowCompanyPicker(true);
  };

  const handleShowPassword = () => {
    passwordEyeRotation.value = showPassword ? 0 : 1;
    setShowPassword(!showPassword);
  };

  const showToast = (msg: string, type: 'error' | 'success') => {
    setMessage(msg);
    setMessageType(type);

    toastOpacity.value = withTiming(1, {duration: 500});
    toastTranslateY.value = withTiming(0, {duration: 500});

    setTimeout(() => {
      toastOpacity.value = withTiming(0, {duration: 500});
      toastTranslateY.value = withTiming(-30, {duration: 500});
      setTimeout(() => setMessage(''), 500);
    }, 4000);
  };

  const animateButton = () => {
    buttonScale.value = withTiming(0.95, {duration: 100});
    setTimeout(() => {
      buttonScale.value = withTiming(1, {duration: 100});
    }, 100);
  };

  const shakeAnimation = () => {
    shakeX.value = withTiming(10, {duration: 50});
    setTimeout(() => {
      shakeX.value = withTiming(-10, {duration: 50});
      setTimeout(() => {
        shakeX.value = withTiming(10, {duration: 50});
        setTimeout(() => {
          shakeX.value = withTiming(0, {duration: 50});
        }, 50);
      }, 50);
    }, 50);
  };

  const handleLoginPress = async () => {
    if (!employeeNumber || !password) {
      shakeAnimation();
      showToast('Please enter employee number and password', 'error');
      return;
    }

    // Check and request location
    await checkAndRequestLocation();
  };

  const checkAndRequestLocation = async () => {
    try {
      setIsLoading(true);

      const currentPermission = await Location.getForegroundPermissionsAsync();
      if (currentPermission.status !== 'granted') {
        const accepted = await new Promise<boolean>((resolve) => {
          Alert.alert(
            'Login Location',
            "Aspire ERP JRK collects your current location when you sign in and sends it to Dr.JRK's company server to record the location associated with your login. Location is not collected in the background.",
            [
              {text: 'Cancel', style: 'cancel', onPress: () => resolve(false)},
              {text: 'Continue', onPress: () => resolve(true)},
            ],
            {cancelable: false},
          );
        });

        if (!accepted) {
          setIsLoading(false);
          return;
        }
      }

      // Check if location services are enabled on the device
      const isLocationEnabled = await Location.hasServicesEnabledAsync();

      if (!isLocationEnabled) {
        setIsLoading(false);
        Alert.alert(
          'Location Services Disabled',
          'Please enable location services in your device settings to continue with login.',
          [
            {
              text: 'Cancel',
              style: 'cancel',
            },
            {
              text: 'Open Settings',
              onPress: () => {
                // On Android, we can try to open location settings
                if (Platform.OS === 'android') {
                  // This requires expo-intent-launcher or linking
                  showToast(
                    'Please enable location in your device settings',
                    'error',
                  );
                } else {
                  showToast(
                    'Please enable location in your device settings',
                    'error',
                  );
                }
              },
            },
          ],
        );
        return;
      }

      // Request location permissions
      const {status} = await Location.requestForegroundPermissionsAsync();

      if (status !== 'granted') {
        setIsLoading(false);
        Alert.alert(
          'Permission Denied',
          'Location permission is required for login. Please grant permission in app settings.',
          [{text: 'OK'}],
        );
        return;
      }

      // Get current location
      showToast('Getting your location...', 'success');
      const location = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      });

      const {latitude, longitude} = location.coords;

      // Reverse geocoding to get address
      let addressData = null;
      try {
        const address = await Location.reverseGeocodeAsync({
          latitude,
          longitude,
        });

        if (address.length > 0) {
          const place = address[0];

          addressData = {
            street: place.street || '',
            area: place.subregion || '',
            city: place.city || '',
            district: place.region || '',
            postalCode: place.postalCode || '',
            country: place.country || '',
          };
        }
      } catch (geocodeError) {
        console.warn('Reverse geocoding failed:', geocodeError);
        // Continue with login even if geocoding fails
      }

      // Proceed with login with location data
      await proceedWithLogin(location, addressData);
    } catch (error: any) {
      setIsLoading(false);
      console.error('Location error:', error);
      Alert.alert(
        'Location Error',
        'Unable to get your location. Please ensure location services are enabled and try again.',
        [
          {
            text: 'Cancel',
            style: 'cancel',
          },
          {
            text: 'Retry',
            onPress: () => checkAndRequestLocation(),
          },
        ],
      );
    }
  };

  const proceedWithLogin = async (
    location?: Location.LocationObject,
    addressData?: any,
  ) => {
    animateButton();
    setIsLoading(true);
    setMessage('');

    try {
      // Prepare login data with location
      const loginData: any = {
        employee_number: employeeNumber,
        password: password,
        company_id: companyId,
      };

      // Add location data if available
      if (location) {
        loginData.latitude = location.coords.latitude;
        loginData.longitude = location.coords.longitude;
        loginData.location_accuracy = location.coords.accuracy;

        // Add address data if available
        if (addressData) {
          loginData.street = addressData.street;
          loginData.area = addressData.area;
          loginData.city = addressData.city;
          loginData.district = addressData.district;
          loginData.postal_code = addressData.postalCode;
          loginData.country = addressData.country;
        }
      }

      const response = await ApiService.login(loginData);

      if (
        response.data?.code === 'PASSWORD_CHANGE_REQUIRED' &&
        response.data?.password_change_token
      ) {
        setPassword('');
        setPasswordChangeToken(response.data.password_change_token);
        return;
      }

      if (response.success && response.data) {
        // Check if login was successful
        if (response.data.status === true || response.data.access_token) {
          // Save Remember Me preference
          await TokenService.saveRememberMe(rememberMe);

          // Fetch employee access level and permissions
          try {
            const userGroupId =
              response.data.user?.group_id || response.data.user?.user_group_id;
            const userGroupType = response.data.user?.group_type; // Get group_type from login response
            const userId = response.data.user?.id;

            console.log('User ID:', userId);
            console.log('User group_id:', userGroupId);
            console.log('User group_type from login:', userGroupType);

            // Menu access is independent of employee directory and group lookup.
            try {
              const mobileMenuFetched =
                await PermissionService.fetchMobileMenuAccessFromAPI();
              if (mobileMenuFetched) {
                console.log('Mobile menu access fetched and cached');
              }
            } catch (mobileMenuError) {
              console.warn('Failed to fetch mobile menu access:', mobileMenuError);
            }

            if (userGroupId && userId) {
              // Fetch full employee details first to get position_details, group_type, and group_details
              let employeeDetails = null;
              try {
                console.log('Fetching full employee details for user:', userId);
                const employeeResponse =
                  await ApiService.getEmployeeDetails(userId);
                console.log(
                  'Employee details response:',
                  JSON.stringify(employeeResponse, null, 2),
                );

                if (employeeResponse.success && employeeResponse.data) {
                  employeeDetails = employeeResponse.data;
                  console.log('✅ Employee details fetched successfully');
                  console.log(
                    '  - group_type:',
                    employeeDetails.employee?.group_type,
                  );
                  console.log(
                    '  - position_details:',
                    employeeDetails.position_details,
                  );
                  console.log(
                    '  - group_details:',
                    employeeDetails.group_details,
                  );
                }
              } catch (empError) {
                console.warn('Error fetching employee details:', empError);
              }

              // Then fetch access level info
              const accessResponse =
                await ApiService.getEmployeeAccess(userGroupId);
              console.log(
                'Employee access response:',
                JSON.stringify(accessResponse, null, 2),
              );

              if (accessResponse.success && accessResponse.data) {
                // Build current_employee with full details from employee API
                // The employee API response has all the details we need
                const currentEmployee = {
                  ...accessResponse.data.current_employee,
                  // Use employee details as primary source
                  id:
                    employeeDetails?.employee?.employee_id ||
                    accessResponse.data.current_employee?.id,
                  name:
                    employeeDetails?.employee?.first_name ||
                    accessResponse.data.current_employee?.name,
                  email:
                    employeeDetails?.employee?.email ||
                    accessResponse.data.current_employee?.email,
                  // Map group_type: prefer group_type field, fallback to group.id from API response
                  group_type:
                    employeeDetails?.employee?.group_type ||
                    accessResponse.data.current_employee?.group_type ||
                    accessResponse.data.current_employee?.group?.id || // Use group.id from API if available
                    userGroupType,
                  position:
                    employeeDetails?.employee?.position ||
                    accessResponse.data.current_employee?.position,
                  position_details:
                    employeeDetails?.position_details ||
                    accessResponse.data.current_employee?.position_details,
                  group: accessResponse.data.current_employee?.group, // Preserve group object
                  group_details:
                    employeeDetails?.group_details ||
                    accessResponse.data.current_employee?.group_details,
                  job_title_details: employeeDetails?.job_title_details,
                  department_details: employeeDetails?.department_details,
                };

                console.log('💾 Saving employee access with:', {
                  id: currentEmployee.id,
                  name: currentEmployee.name,
                  group_type: currentEmployee.group_type,
                  group_id: currentEmployee.group?.id,
                  position: currentEmployee.position,
                  position_details: currentEmployee.position_details,
                  group:
                    currentEmployee.group_details?.group_name ||
                    currentEmployee.group?.name,
                });

                // Save employee access data
                await PermissionService.saveEmployeeAccess({
                  access_level: accessResponse.data.access_level,
                  current_employee: currentEmployee,
                });

                // Fetch product access from API
                try {
                  const apiBaseUrl =
                    process.env.REACT_APP_API_BASE_URL ||
                    'http://your-api-url.com';
                  const productAccessFetched =
                    await PermissionService.fetchProductAccessFromAPI(
                      apiBaseUrl,
                      response.data.access_token,
                    );
                  if (productAccessFetched) {
                    console.log('Product access fetched and cached');
                  }
                } catch (productError) {
                  console.warn(
                    '⚠️ Failed to fetch product access:',
                    productError,
                  );
                }

                // Fetch user access from API
                try {
                  const apiBaseUrl =
                    process.env.REACT_APP_API_BASE_URL ||
                    'http://your-api-url.com';
                  const userAccessFetched =
                    await PermissionService.fetchUserAccessFromAPI(
                      apiBaseUrl,
                      response.data.access_token,
                    );
                  if (userAccessFetched) {
                    console.log('User access fetched and cached');
                  }
                } catch (userAccessError) {
                  console.warn(
                    '⚠️ Failed to fetch user access:',
                    userAccessError,
                  );
                }

                // Print permissions for debugging
                PermissionService.printPermissions();
              } else {
                console.warn(
                  'Failed to fetch employee access, using default permissions',
                );
              }
            }
          } catch (error) {
            console.error('Error fetching employee access:', error);
            // Continue login even if permission fetch fails
          }

          showToast(response.data.message || 'Login successful!', 'success');
          console.log('Login successful, user data:', response.data.user);

          // Save user data to context
          if (response.data.user) {
            handleUser({
              id: response.data.user.id,
              email: response.data.user.email,
              name: response.data.user.name,
              first_name: response.data.user.first_name,
              last_name: response.data.user.last_name,
              avatar: response.data.user.avatar || '',
              group_type: response.data.user.group_id, // Map group_id as group_type
              session_policy: response.data.user.session_policy,
            });
            console.log(
              'User saved to context with group_type:',
              response.data.user.group_id,
            );

            // 📊 Initialize device tracking after successful login
            // Add small delay to ensure token is fully saved before device tracking
            setTimeout(() => {
              initializeDeviceTracking(response.data.user.id.toString())
                .then(() => {
                  console.log('✅ Device tracking initialized successfully');
                  // Setup periodic sync every 1 minute
                  setupPeriodicSync();
                })
                .catch((err) => {
                  console.warn(
                    '⚠️ Device tracking initialization failed:',
                    err,
                  );
                  // Retry once after 3 seconds
                  setTimeout(() => {
                    initializeDeviceTracking(response.data.user.id.toString())
                      .then(() =>
                        console.log('✅ Device tracking initialized on retry'),
                      )
                      .catch((retryErr) =>
                        console.warn(
                          '⚠️ Device tracking still failed after retry:',
                          retryErr,
                        ),
                      );
                  }, 3000);
                });
            }, 500);
          }

          setTimeout(() => {
            onLoginSuccess();
          }, 1500);
        } else {
          shakeAnimation();
          showToast(response.data?.message || 'Invalid credentials', 'error');
        }
      } else {
        shakeAnimation();
        showToast(
          response.error || response.data?.message || 'Invalid credentials',
          'error',
        );
      }
    } catch (error: any) {
      shakeAnimation();
      console.error('Login error:', error);
      const errorMsg =
        error?.message || 'Network error. Please check your connection.';
      showToast(errorMsg, 'error');
    } finally {
      setIsLoading(false);
    }
  };

  if (passwordChangeToken) {
    return (
      <PasswordChangeRequired
        passwordChangeToken={passwordChangeToken}
        onComplete={() => {
          setPasswordChangeToken(null);
          setPassword('');
          showToast(
            'Password updated. Please sign in with your new password.',
            'success',
          );
        }}
        onBackToLogin={() => {
          setPasswordChangeToken(null);
          setPassword('');
        }}
      />
    );
  }

  return (
    <LinearGradient
      colors={['#4c4492', '#37318af5', '#3529db']}
      start={{x: 0, y: 0}}
      end={{x: 1, y: 1}}
      style={styles.container}
    >
      {/* Decorative elements */}
      <Animated.View
        style={[styles.decorativeBlob, styles.blobTop, blobTopAnimatedStyle]}
      />
      <Animated.View
        style={[
          styles.decorativeBlob,
          styles.blobBottom,
          blobBottomAnimatedStyle,
        ]}
      />

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
        style={styles.keyboardAvoid}
        keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 20}
      >
        <TouchableOpacity
          style={styles.supportButton}
          activeOpacity={0.85}
          onPress={() => setShowSupportChat(true)}
        >
          <Ionicons
            name="chatbubble-ellipses-outline"
            size={22}
            color={colors.white}
          />
        </TouchableOpacity>
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <Animated.View style={[styles.glassContainer, shakeAnimatedStyle]}>
            <Animated.Image
              source={require('../../assets/logo.png')}
              style={[styles.logo, logoAnimatedStyle]}
            />
            <Animated.Text style={[styles.title, titleAnimatedStyle]}>
              Welcome Back
            </Animated.Text>
            <Animated.Text style={[styles.subtitle, subtitleAnimatedStyle]}>
              JRK Aspire
            </Animated.Text>
            <Animated.Text style={[styles.appVersion, subtitleAnimatedStyle]}>
              Version {appVersion}
            </Animated.Text>

            <Animated.View
              style={[styles.inputContainer, employeeFieldAnimatedStyle]}
            >
              <Ionicons
                name="person-outline"
                size={20}
                color="rgba(255, 255, 255, 0.32)"
                style={styles.inputIcon}
              />
              <TextInput
                style={[
                  styles.input,
                  employeeNumberFocused && styles.inputFocused,
                ]}
                placeholder="Employee Number"
                value={employeeNumber}
                onChangeText={setEmployeeNumber}
                onFocus={handleEmployeeFieldFocus}
                onBlur={handleEmployeeFieldBlur}
                autoCapitalize="characters"
                placeholderTextColor="rgba(255, 255, 255, 0.5)"
              />
            </Animated.View>

            <Animated.View
              style={[styles.inputContainer, passwordFieldAnimatedStyle]}
            >
              <Ionicons
                name="lock-closed-outline"
                size={20}
                color="rgba(255, 255, 255, 0.6)"
                style={styles.inputIcon}
              />
              <TextInput
                style={[styles.input, passwordFocused && styles.inputFocused]}
                placeholder="Password"
                value={password}
                onChangeText={setPassword}
                onFocus={handlePasswordFieldFocus}
                onBlur={handlePasswordFieldBlur}
                secureTextEntry={!showPassword}
                placeholderTextColor="rgba(255, 255, 255, 0.5)"
              />
              <TouchableOpacity
                style={styles.eyeIcon}
                onPress={handleShowPassword}
                activeOpacity={0.7}
              >
                <Animated.View style={passwordEyeAnimatedStyle}>
                  <Ionicons
                    name={showPassword ? 'eye-off-outline' : 'eye-outline'}
                    size={20}
                    color="rgba(255, 255, 255, 0.6)"
                  />
                </Animated.View>
              </TouchableOpacity>
            </Animated.View>

            <Animated.View
              style={[styles.inputContainer, companyFieldAnimatedStyle]}
            >
              <TouchableOpacity
                style={styles.fullInputContainer}
                onPress={handleCompanyFieldPress}
                activeOpacity={0.7}
              >
                <Ionicons
                  name="business-outline"
                  size={20}
                  color="rgba(255, 255, 255, 0.6)"
                  style={styles.inputIcon}
                />
                <View style={styles.pickerContainer}>
                  <Text style={styles.pickerText}>{companyName}</Text>
                  <Ionicons
                    name="chevron-down"
                    size={20}
                    color="rgba(255, 255, 255, 0.6)"
                    style={{marginRight: 10}}
                  />
                </View>
              </TouchableOpacity>
            </Animated.View>

            <Modal
              visible={showCompanyPicker}
              transparent={true}
              animationType="fade"
              onRequestClose={() => setShowCompanyPicker(false)}
            >
              <TouchableOpacity
                style={styles.modalOverlay}
                activeOpacity={1}
                onPress={() => setShowCompanyPicker(false)}
              >
                <Animated.View
                  style={[
                    styles.modalContent,
                    {
                      opacity: showCompanyPicker ? 1 : 0,
                      transform: [{translateY: showCompanyPicker ? 0 : 50}],
                    },
                  ]}
                  entering={SlideInDown.springify()}
                  exiting={SlideOutDown}
                >
                  <Text style={styles.modalTitle}>Select Company</Text>
                  {companies.map((company) => (
                    <TouchableOpacity
                      key={company.id}
                      style={[
                        styles.companyOption,
                        companyId === company.id &&
                          styles.companyOptionSelected,
                      ]}
                      onPress={() => {
                        setCompanyId(company.id);
                        setCompanyName(company.name);
                        setShowCompanyPicker(false);
                      }}
                      activeOpacity={0.7}
                    >
                      <Text
                        style={[
                          styles.companyOptionText,
                          companyId === company.id &&
                            styles.companyOptionTextSelected,
                        ]}
                      >
                        {company.name}
                      </Text>
                      {companyId === company.id && (
                        <Animated.View
                          entering={FadeIn.springify()}
                          exiting={FadeOut}
                        >
                          <Ionicons
                            name="checkmark-circle"
                            size={20}
                            color="#D32F2F"
                          />
                        </Animated.View>
                      )}
                    </TouchableOpacity>
                  ))}
                </Animated.View>
              </TouchableOpacity>
            </Modal>

            <Animated.View
              style={[styles.buttonContainer, buttonAnimatedStyle]}
            >
              <TouchableOpacity
                onPress={handleLoginPress}
                disabled={isLoading}
                activeOpacity={0.9}
                style={{width: '100%'}}
              >
                <Animated.View
                  style={[
                    styles.buttonInner,
                    {transform: [{scale: buttonScale}]},
                  ]}
                >
                  <LinearGradient
                    colors={
                      isLoading
                        ? ['#64748b', '#475569']
                        : ['#abf2f76e', '#206891']
                    }
                    start={{x: 0, y: 0}}
                    end={{x: 1, y: 0}}
                    style={styles.button}
                  >
                    {isLoading ? (
                      <ActivityIndicator color="#fff" size="small" />
                    ) : (
                      <Animated.Text style={styles.buttonText}>
                        Sign In
                      </Animated.Text>
                    )}
                  </LinearGradient>
                </Animated.View>
              </TouchableOpacity>
            </Animated.View>
          </Animated.View>
        </ScrollView>

        {message ? (
          <Animated.View
            style={[
              styles.toast,
              messageType === 'success'
                ? styles.toastSuccess
                : styles.toastError,
              toastAnimatedStyle,
            ]}
            entering={FadeIn}
            exiting={FadeOut}
          >
            <Ionicons
              name={
                messageType === 'success' ? 'checkmark-circle' : 'alert-circle'
              }
              size={24}
              color="#fff"
              style={styles.toastIcon}
            />
            <Text style={styles.toastText}>{message}</Text>
          </Animated.View>
        ) : null}

        <Modal
          visible={showSupportChat}
          animationType="slide"
          onRequestClose={() => setShowSupportChat(false)}
        >
          <View style={styles.supportModalContainer}>
            <View style={styles.supportModalHeader}>
              <Text style={styles.supportModalTitle}>Support Chat</Text>
              <TouchableOpacity
                onPress={() => setShowSupportChat(false)}
                style={styles.supportModalClose}
                activeOpacity={0.7}
              >
                <Ionicons name="close" size={24} color="#1f2937" />
              </TouchableOpacity>
            </View>
            <TawkChatView />
          </View>
        </Modal>
      </KeyboardAvoidingView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
  },
  keyboardAvoid: {
    flex: 1,
  },
  supportButton: {
    position: 'absolute',
    top: 56,
    right: 20,
    zIndex: 20,
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.28)',
  },
  decorativeBlob: {
    position: 'absolute',
    borderRadius: 500,
    opacity: 0.1,
  },
  blobTop: {
    width: 300,
    height: 300,
    backgroundColor: 'rgba(255, 255, 255, 0.5)',
    top: -100,
    right: -50,
  },
  blobBottom: {
    width: 250,
    height: 250,
    backgroundColor: 'rgba(255, 255, 255, 0.5)',
    bottom: -80,
    left: -40,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    alignItems: 'center',
    paddingHorizontal: 20,
    paddingVertical: 40,
  },
  glassContainer: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: 20,
    padding: 30,
    paddingTop: 40,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.2)',
    shadowColor: 'rgba(0, 0, 0, 0.3)',
    shadowOffset: {width: 0, height: 8},
    shadowOpacity: 0.25,
    shadowRadius: 16,
    elevation: 5,
    alignItems: 'center',
  },
  logo: {
    width: 90,
    height: 90,
    marginBottom: 20,
    borderRadius: 45,
    resizeMode: 'contain',
    alignSelf: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.25)',
  },
  title: {
    fontSize: 28,
    fontWeight: '700',
    marginBottom: 4,
    color: '#ffffff',
    textAlign: 'center',
    letterSpacing: 0.3,
  },
  subtitle: {
    fontSize: 13,
    color: 'rgba(255, 255, 255, 0.85)',
    marginBottom: 4,
    textAlign: 'center',
    fontWeight: '600',
    letterSpacing: 0.5,
  },
  appVersion: {
    fontSize: 11,
    color: 'rgba(255, 255, 255, 0.62)',
    marginBottom: 22,
    textAlign: 'center',
    fontWeight: '500',
    letterSpacing: 0.4,
  },
  inputContainer: {
    marginBottom: 12,
    width: '100%',
    position: 'relative',
    flexDirection: 'row',
    alignItems: 'center',
  },
  fullInputContainer: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    height: 45,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    borderWidth: 1.5,
    borderRadius: 12,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    paddingLeft: 45,
    paddingRight: 12,
  },
  inputIcon: {
    position: 'absolute',
    left: 14,
    zIndex: 1,
    color: 'rgba(255, 255, 255, 0.6)',
  },
  input: {
    flex: 1,
    height: 45,
    borderColor: 'rgba(255, 255, 255, 0.3)',
    borderWidth: 1.5,
    borderRadius: 12,
    paddingLeft: 45,
    paddingRight: 44,
    fontSize: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    color: '#ffffff',
    fontWeight: '500',
  },
  inputFocused: {
    borderColor: 'rgba(255, 255, 255, 0.6)',
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    shadowColor: 'rgba(171, 242, 247, 0.4)',
    shadowOffset: {width: 0, height: 4},
    shadowOpacity: 0.3,
    shadowRadius: 8,
    elevation: 3,
  },
  eyeIcon: {
    position: 'absolute',
    right: 12,
    padding: 4,
    color: 'rgba(255, 255, 255, 0.6)',
  },
  pickerContainer: {
    flex: 1,
    height: 45,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  pickerText: {
    fontSize: 14,
    color: '#ffffff',
    fontWeight: '500',
    flex: 1,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  modalContent: {
    backgroundColor: '#ffffff',
    borderRadius: 16,
    padding: 20,
    width: '85%',
    maxHeight: '70%',
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 8},
    shadowOpacity: 0.25,
    shadowRadius: 12,
    elevation: 8,
  },
  modalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#333',
    marginBottom: 16,
    textAlign: 'center',
  },
  companyOption: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 14,
    borderRadius: 10,
    marginBottom: 8,
    backgroundColor: '#f5f5f5',
  },
  companyOptionSelected: {
    backgroundColor: '#FFEBEE',
    borderWidth: 1.5,
    borderColor: '#D32F2F',
  },
  companyOptionText: {
    fontSize: 15,
    color: '#333',
    flex: 1,
    fontWeight: '500',
  },
  companyOptionTextSelected: {
    color: '#D32F2F',
    fontWeight: '700',
  },
  rememberMeContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    width: '100%',
    marginTop: 0,
    marginBottom: 20,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderWidth: 2,
    borderColor: 'rgba(255, 255, 255, 0.4)',
    borderRadius: 4,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 8,
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
  },
  rememberMeText: {
    fontSize: 13,
    color: 'rgba(255, 255, 255, 0.8)',
    fontWeight: '500',
  },
  buttonContainer: {
    width: '100%',
    marginTop: 8,
    shadowColor: '#3b82f6',
    shadowOffset: {width: 0, height: 6},
    shadowOpacity: 0.4,
    shadowRadius: 12,
    elevation: 6,
  },
  buttonInner: {
    width: '100%',
  },
  button: {
    paddingVertical: 12,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.3)',
  },
  buttonText: {
    color: '#fff',
    fontSize: 16,
    fontWeight: '700',
    letterSpacing: 0.5,
  },
  toast: {
    position: 'absolute',
    top: 60,
    left: '5%',
    right: '5%',
    flexDirection: 'row',
    alignItems: 'center',
    padding: 16,
    borderRadius: 14,
    shadowColor: '#000',
    shadowOffset: {width: 0, height: 8},
    shadowOpacity: 0.3,
    shadowRadius: 12,
    elevation: 8,
    zIndex: 1000,
    backgroundColor: 'rgba(255, 255, 255, 0.15)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.25)',
  },
  toastError: {
    backgroundColor: 'rgba(220, 53, 69, 0.25)',
    borderColor: 'rgba(220, 53, 69, 0.4)',
  },
  toastSuccess: {
    backgroundColor: 'rgba(63, 209, 97, 0.57)',
    borderColor: 'rgba(129, 240, 184, 0.41)',
  },
  toastIcon: {
    marginRight: 12,
    color: '#ffffff',
  },
  toastText: {
    color: '#ffffff',
    fontSize: 14,
    fontWeight: '700',
    flex: 1,
    letterSpacing: 0.3,
  },
  messageContainer: {
    marginTop: 20,
    padding: 12,
    borderRadius: 8,
    backgroundColor: '#ffebee',
    borderLeftWidth: 4,
    borderLeftColor: '#f44336',
    width: '85%',
  },
  successContainer: {
    backgroundColor: '#e8f5e900',
    borderLeftColor: '#4caf50',
  },
  message: {
    color: '#c62828',
    fontSize: 14,
    textAlign: 'center',
    fontWeight: '500',
  },
  successMessage: {
    color: '#2e7d32',
  },
  supportModalContainer: {
    flex: 1,
    backgroundColor: '#ffffff',
  },
  supportModalHeader: {
    height: 64,
    paddingHorizontal: 18,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: '#e5e7eb',
    backgroundColor: '#ffffff',
  },
  supportModalTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#111827',
  },
  supportModalClose: {
    width: 36,
    height: 36,
    borderRadius: 18,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#f3f4f6',
  },
});
