import React, { useState, useRef } from 'react';
import { Text, TextInput, TouchableOpacity, Image, KeyboardAvoidingView, Platform, StyleSheet, ActivityIndicator, View, ScrollView, Animated, Modal, Alert } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import * as Location from 'expo-location';
import ApiService from '../services/api';
import TokenService from '../services/tokenService';
import PermissionService from '../services/permissionService';
import { useData } from '../hooks';

type LoginProps = {
  onLoginSuccess: () => void;
};

export default function Login({ onLoginSuccess }: LoginProps) {
	const { handleUser } = useData();
	const [employeeNumber, setEmployeeNumber] = useState('');
	const [password, setPassword] = useState('');
	const [companyId, setCompanyId] = useState('1');
	const [companyName, setCompanyName] = useState("Dr.JRK's Research and Pharma");
	const [showCompanyPicker, setShowCompanyPicker] = useState(false);
	const [rememberMe, setRememberMe] = useState(false);
	const [message, setMessage] = useState('');
	const [messageType, setMessageType] = useState<'error' | 'success'>('error');
	const [isLoading, setIsLoading] = useState(false);
	const [showPassword, setShowPassword] = useState(false);
	const buttonScale = useRef(new Animated.Value(1)).current;
	const toastOpacity = useRef(new Animated.Value(0)).current;
	const toastTranslateY = useRef(new Animated.Value(-20)).current;

	const companies = [
		{ id: '1', name: "Dr.JRK's Research and Pharma" },
		{ id: '2', name: 'Company 2' },
		{ id: '3', name: 'Company 3' },
	];

	const showToast = (msg: string, type: 'error' | 'success') => {
		setMessage(msg);
		setMessageType(type);
		
		Animated.parallel([
			Animated.timing(toastOpacity, {
				toValue: 1,
				duration: 300,
				useNativeDriver: true,
			}),
			Animated.spring(toastTranslateY, {
				toValue: 0,
				friction: 8,
				tension: 40,
				useNativeDriver: true,
			}),
		]).start();

		setTimeout(() => {
			Animated.parallel([
				Animated.timing(toastOpacity, {
					toValue: 0,
					duration: 300,
					useNativeDriver: true,
				}),
				Animated.timing(toastTranslateY, {
					toValue: -20,
					duration: 300,
					useNativeDriver: true,
				}),
			]).start(() => setMessage(''));
		}, 3000);
	};

	const animateButton = () => {
		Animated.sequence([
			Animated.timing(buttonScale, {
				toValue: 0.95,
				duration: 100,
				useNativeDriver: true,
			}),
			Animated.timing(buttonScale, {
				toValue: 1,
				duration: 100,
				useNativeDriver: true,
			}),
		]).start();
	};

	const handleLoginPress = async () => {
		if (!employeeNumber || !password) {
			showToast('Please enter employee number and password', 'error');
			return;
		}

		// Check and request location
		await checkAndRequestLocation();
	};

	const checkAndRequestLocation = async () => {
		try {
			setIsLoading(true);
			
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
							style: 'cancel'
						},
						{
							text: 'Open Settings',
							onPress: () => {
								// On Android, we can try to open location settings
								if (Platform.OS === 'android') {
									// This requires expo-intent-launcher or linking
									showToast('Please enable location in your device settings', 'error');
								} else {
									showToast('Please enable location in your device settings', 'error');
								}
							}
						}
					]
				);
				return;
			}

			// Request location permissions
			const { status } = await Location.requestForegroundPermissionsAsync();
			
			if (status !== 'granted') {
				setIsLoading(false);
				Alert.alert(
					'Permission Denied',
					'Location permission is required for login. Please grant permission in app settings.',
					[{ text: 'OK' }]
				);
				return;
			}

			// Get current location
			showToast('Getting your location...', 'success');
			const location = await Location.getCurrentPositionAsync({
				accuracy: Location.Accuracy.Balanced,
			});

			const { latitude, longitude } = location.coords;

			console.log('Coordinates:', {
				latitude,
				longitude,
				accuracy: location.coords.accuracy,
			});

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

					console.log('Location Details:', addressData);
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
						style: 'cancel'
					},
					{
						text: 'Retry',
						onPress: () => checkAndRequestLocation()
					}
				]
			);
		}
	};

	const proceedWithLogin = async (location?: Location.LocationObject, addressData?: any) => {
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

			console.log('Login with location data:', loginData);

			const response = await ApiService.login(loginData);

			console.log('Full API Response:', JSON.stringify(response, null, 2));

			if (response.success && response.data) {
				// Check if login was successful
				if (response.data.status === true || response.data.access_token) {
					// Save Remember Me preference
					await TokenService.saveRememberMe(rememberMe);
					
					// Fetch employee access level and permissions
					try {
						const userGroupId = response.data.user?.group_id || response.data.user?.user_group_id;
						const userGroupType = response.data.user?.group_type; // Get group_type from login response
						const userId = response.data.user?.id;
						
						console.log('User ID:', userId);
						console.log('User group_id:', userGroupId);
						console.log('User group_type from login:', userGroupType);
						
						if (userGroupId && userId) {
							// Fetch full employee details first to get position_details, group_type, and group_details
							let employeeDetails = null;
							try {
								console.log('Fetching full employee details for user:', userId);
								const employeeResponse = await ApiService.getEmployeeDetails(userId);
								console.log('Employee details response:', JSON.stringify(employeeResponse, null, 2));
								
								if (employeeResponse.success && employeeResponse.data) {
									employeeDetails = employeeResponse.data;
									console.log('✅ Employee details fetched successfully');
									console.log('  - group_type:', employeeDetails.employee?.group_type);
									console.log('  - position_details:', employeeDetails.position_details);
									console.log('  - group_details:', employeeDetails.group_details);
								}
							} catch (empError) {
								console.warn('Error fetching employee details:', empError);
							}
							
							// Then fetch access level info
							const accessResponse = await ApiService.getEmployeeAccess(userGroupId);
							console.log('Employee access response:', JSON.stringify(accessResponse, null, 2));
							
							if (accessResponse.success && accessResponse.data) {
								// Build current_employee with full details from employee API
								// The employee API response has all the details we need
								const currentEmployee = {
									...accessResponse.data.current_employee,
									// Use employee details as primary source
									id: employeeDetails?.employee?.employee_id || accessResponse.data.current_employee?.id,
									name: employeeDetails?.employee?.first_name || accessResponse.data.current_employee?.name,
									email: employeeDetails?.employee?.email || accessResponse.data.current_employee?.email,
									// Map group_type: prefer group_type field, fallback to group.id from API response
									group_type: employeeDetails?.employee?.group_type || 
									           accessResponse.data.current_employee?.group_type || 
									           accessResponse.data.current_employee?.group?.id || // Use group.id from API if available
									           userGroupType,
									position: employeeDetails?.employee?.position || 
									         accessResponse.data.current_employee?.position,
									position_details: employeeDetails?.position_details || 
									                 accessResponse.data.current_employee?.position_details,
									group: accessResponse.data.current_employee?.group, // Preserve group object
									group_details: employeeDetails?.group_details ||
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
									group: currentEmployee.group_details?.group_name || currentEmployee.group?.name,
								});
								
								// Save employee access data
								await PermissionService.saveEmployeeAccess({
									access_level: accessResponse.data.access_level,
									current_employee: currentEmployee
								});
								
								// Print permissions for debugging
								PermissionService.printPermissions();
							} else {
								console.warn('Failed to fetch employee access, using default permissions');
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
						});
						console.log('User saved to context with group_type:', response.data.user.group_id);
					}
					
					setTimeout(() => {
						onLoginSuccess();
					}, 1500);
				} else {
					showToast(response.data?.message || 'Invalid credentials', 'error');
				}
			} else {
				showToast(response.error || response.data?.message || 'Invalid credentials', 'error');
			}
		} catch (error: any) {
			console.error('Login error:', error);
			const errorMsg = error?.message || 'Network error. Please check your connection.';
			showToast(errorMsg, 'error');
		} finally {
			setIsLoading(false);
		}
	};

	return (
		<KeyboardAvoidingView
			behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
			style={styles.container}
			keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 20}
		>
			<ScrollView 
				contentContainerStyle={styles.scrollContent}
				keyboardShouldPersistTaps="handled"
				showsVerticalScrollIndicator={false}
			>
				<Image
					source={require('../../assets/logo.png')}
					style={styles.logo}
				/>
				<Text style={styles.title}>Welcome</Text>
				<Text style={styles.subtitle}>Aspire</Text>
				
				<View style={styles.inputContainer}>
					<Ionicons 
						name="person-outline" 
						size={20} 
						color="#999" 
						style={styles.inputIcon}
					/>
					<TextInput
						style={styles.input}
						placeholder="Employee Number"
						value={employeeNumber}
						onChangeText={setEmployeeNumber}
						autoCapitalize="characters"
						placeholderTextColor="#999"
					/>
				</View>
				
				<View style={styles.inputContainer}>
					<Ionicons 
						name="lock-closed-outline" 
						size={20} 
						color="#999" 
						style={styles.inputIcon}
					/>
					<TextInput
						style={styles.input}
						placeholder="Password"
						value={password}
						onChangeText={setPassword}
						secureTextEntry={!showPassword}
						placeholderTextColor="#999"
					/>
					<TouchableOpacity 
						style={styles.eyeIcon}
						onPress={() => setShowPassword(!showPassword)}
					>
						<Ionicons 
							name={showPassword ? 'eye-off-outline' : 'eye-outline'} 
							size={20} 
							color="#666" 
						/>
					</TouchableOpacity>
				</View>

				<TouchableOpacity 
					style={styles.inputContainer}
					onPress={() => setShowCompanyPicker(true)}
					activeOpacity={0.7}
				>
					<Ionicons 
						name="business-outline" 
						size={20} 
						color="#999" 
						style={styles.inputIcon}
					/>
					<View style={styles.pickerContainer}>
						<Text style={styles.pickerText}>{companyName}</Text>
						<Ionicons name="chevron-down" size={20} color="#999" style={{ marginRight: 10 }} />
					</View>
				</TouchableOpacity>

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
						<View style={styles.modalContent}>
							<Text style={styles.modalTitle}>Select Company</Text>
							{companies.map((company) => (
								<TouchableOpacity
									key={company.id}
									style={[
										styles.companyOption,
										companyId === company.id && styles.companyOptionSelected
									]}
									onPress={() => {
										setCompanyId(company.id);
										setCompanyName(company.name);
										setShowCompanyPicker(false);
									}}
								>
									<Text style={[
										styles.companyOptionText,
										companyId === company.id && styles.companyOptionTextSelected
									]}>
										{company.name}
									</Text>
									{companyId === company.id && (
										<Ionicons name="checkmark-circle" size={20} color="#D32F2F" />
									)}
								</TouchableOpacity>
							))}
						</View>
					</TouchableOpacity>
				</Modal>

				{/* <TouchableOpacity 
					style={styles.rememberMeContainer}
					onPress={() => setRememberMe(!rememberMe)}
					activeOpacity={0.7}
				>
					<View style={styles.checkbox}>
						{rememberMe && (
							<Ionicons name="checkmark" size={16} color="#D32F2F" />
						)}
					</View>
					<Text style={styles.rememberMeText}>Remember Me</Text>
				</TouchableOpacity> */}

				<TouchableOpacity 
					onPress={handleLoginPress}
					disabled={isLoading}
					activeOpacity={0.9}
					style={{ width: '50%' }}
				>
					<Animated.View style={[styles.buttonContainer, { transform: [{ scale: buttonScale }] }]}>
						<LinearGradient
							colors={isLoading ? ['#999', '#666'] : ['#D32F2F', '#F44336', '#FFCDD2']}
							start={{ x: 0, y: 0 }}
							end={{ x: 1, y: 0 }}
							style={styles.button}
						>
							{isLoading ? (
								<ActivityIndicator color="#fff" size="small" />
							) : (
								<Text style={styles.buttonText}>Sign In</Text>
							)}
						</LinearGradient>
					</Animated.View>
				</TouchableOpacity>
			</ScrollView>

			{message ? (
				<Animated.View 
					style={[
						styles.toast,
						messageType === 'success' ? styles.toastSuccess : styles.toastError,
						{
							opacity: toastOpacity,
							transform: [{ translateY: toastTranslateY }],
						}
					]}
				>
					<Ionicons 
						name={messageType === 'success' ? 'checkmark-circle' : 'alert-circle'} 
						size={24} 
						color="#fff" 
						style={styles.toastIcon}
					/>
					<Text style={styles.toastText}>{message}</Text>
				</Animated.View>
			) : null}
		</KeyboardAvoidingView>
	);
}

const styles = StyleSheet.create({
	container: {
		flex: 1,
		backgroundColor: '#fff',
	},
	scrollContent: {
		flexGrow: 1,
		justifyContent: 'center',
		alignItems: 'center',
		padding: 20,
		paddingBottom: 40,
	},
	logo: {
		width: 100,
		height: 100,
		marginBottom: 20,
		borderRadius: 50,
		resizeMode: 'contain',
		alignSelf: 'center',
		backgroundColor: '#fff',
	},
	title: {
		fontSize: 32,
		fontWeight: 'bold',
		marginBottom: 8,
		color: '#333',
		textAlign: 'center',
	},
	subtitle: {
		fontSize: 14,
		color: '#D32F2F',
		marginBottom: 20,
		textAlign: 'center',
		fontWeight: '600',
	},
	inputContainer: {
		marginBottom: 12,
		width: '85%',
		position: 'relative',
		flexDirection: 'row',
		alignItems: 'center',
	},
	inputIcon: {
		position: 'absolute',
		left: 12,
		zIndex: 1,
	},
	input: {
		flex: 1,
		height: 38,
		borderColor: '#ddd',
		borderWidth: 1,
		borderRadius: 8,
		paddingLeft: 38,
		paddingRight: 44,
		fontSize: 13,
		backgroundColor: '#fafafa',
		color: '#333',
	},
	eyeIcon: {
		position: 'absolute',
		right: 12,
		padding: 4,
	},
	pickerContainer: {
		flex: 1,
		height: 38,
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'space-between',
		borderColor: '#ddd',
		borderWidth: 1,
		borderRadius: 8,
		backgroundColor: '#fafafa',
		paddingLeft: 32,
	},
	pickerText: {
		fontSize: 11,
		color: '#333',
	},
	modalOverlay: {
		flex: 1,
		backgroundColor: 'rgba(0, 0, 0, 0.5)',
		justifyContent: 'center',
		alignItems: 'center',
	},
	modalContent: {
		backgroundColor: '#fff',
		borderRadius: 12,
		padding: 20,
		width: '85%',
		maxHeight: '70%',
	},
	modalTitle: {
		fontSize: 18,
		fontWeight: 'bold',
		color: '#333',
		marginBottom: 16,
		textAlign: 'center',
	},
	companyOption: {
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'space-between',
		padding: 16,
		borderRadius: 8,
		marginBottom: 8,
		backgroundColor: '#fafafa',
	},
	companyOptionSelected: {
		backgroundColor: '#FFEBEE',
		borderWidth: 1,
		borderColor: '#D32F2F',
	},
	companyOptionText: {
		fontSize: 16,
		color: '#333',
		flex: 1,
	},
	companyOptionTextSelected: {
		color: '#D32F2F',
		fontWeight: '600',
	},
	rememberMeContainer: {
		flexDirection: 'row',
		alignItems: 'center',
		width: '85%',
		marginTop: 8,
		marginBottom: 8,
	},
	checkbox: {
		width: 20,
		height: 20,
		borderWidth: 2,
		borderColor: '#ddd',
		borderRadius: 4,
		alignItems: 'center',
		justifyContent: 'center',
		marginRight: 8,
		backgroundColor: '#fafafa',
	},
	rememberMeText: {
		fontSize: 14,
		color: '#666',
		fontWeight: '500',
	},
	buttonContainer: {
		width: '100%',
		marginTop: 10,
		shadowColor: '#D32F2F',
		shadowOffset: { width: 0, height: 4 },
		shadowOpacity: 0.3,
		shadowRadius: 8,
		elevation: 4,
	},
	button: {
		paddingVertical: 9,
		borderRadius: 12,
		alignItems: 'center',
		justifyContent: 'center',
	},
	buttonText: {
		color: '#fff',
		fontSize: 15,
		fontWeight: 'bold',
		letterSpacing: 0.5,
	},
	toast: {
		position: 'absolute',
		top: 50,
		left: '5%',
		right: '5%',
		flexDirection: 'row',
		alignItems: 'center',
		padding: 16,
		borderRadius: 12,
		shadowColor: '#000',
		shadowOffset: { width: 0, height: 2 },
		shadowOpacity: 0.25,
		shadowRadius: 8,
		elevation: 5,
		zIndex: 1000,
	},
	toastError: {
		backgroundColor: '#D32F2F',
	},
	toastSuccess: {
		backgroundColor: '#4caf50',
	},
	toastIcon: {
		marginRight: 12,
	},
	toastText: {
		color: '#fff',
		fontSize: 15,
		fontWeight: '600',
		flex: 1,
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
		backgroundColor: '#e8f5e9',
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
});
