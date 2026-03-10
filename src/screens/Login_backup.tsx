import React, { useState, useRef } from 'react';
import { Text, TextInput, TouchableOpacity, Image, KeyboardAvoidingView, Platform, StyleSheet, ActivityIndicator, View, ScrollView, Animated, Modal } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Ionicons } from '@expo/vector-icons';
import ApiService from '../services/api';
import TokenService from '../services/tokenService';

type LoginProps = {
  onLoginSuccess: () => void;
};
export default function Login({ onLoginSuccess }: LoginProps) {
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

		animateButton();
		setIsLoading(true);
		setMessage('');

		try {
			const response = await ApiService.login({
				employee_number: employeeNumber,
				password: password,
				company_id: companyId,
			});

			if (response.success && response.data && response.data.status) {
				// Save Remember Me preference
				await TokenService.saveRememberMe(rememberMe);
				
				showToast(response.data.message || 'Login successful!', 'success');
				// Tokens are automatically saved by ApiService
				console.log('Login successful, user data:', response.data.user);
				setTimeout(() => {
					onLoginSuccess(); // This will show AppNavigation
				}, 1500);
			} else {
				showToast(response.data?.message || response.error || 'Invalid credentials', 'error');
			}
		} catch (error: any) {
			showToast('Network error. Please check your connection.', 'error');
			console.error('Login error:', error);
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

				<TouchableOpacity 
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
				</TouchableOpacity>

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
		fontSize: 16,
		color: '#D32F2F',
		marginBottom: 30,
		textAlign: 'center',
		fontWeight: '600',
	},
	inputContainer: {
		marginBottom: 16,
		width: '85%',
		position: 'relative',
		flexDirection: 'row',
		alignItems: 'center',
	},
	inputIcon: {
		position: 'absolute',
		left: 14,
		zIndex: 1,
	},
	input: {
		flex: 1,
		height: 46,
		borderColor: '#ddd',
		borderWidth: 1.5,
		borderRadius: 12,
		paddingLeft: 44,
		paddingRight: 50,
		fontSize: 16,
		backgroundColor: '#fafafa',
		color: '#333',
	},
	eyeIcon: {
		position: 'absolute',
		right: 14,
		padding: 5,
	},
	pickerContainer: {
		flex: 1,
		height: 46,
		flexDirection: 'row',
		alignItems: 'center',
		justifyContent: 'space-between',
		borderColor: '#ddd',
		borderWidth: 1.5,
		borderRadius: 12,
		backgroundColor: '#fafafa',
		paddingLeft: 34,
	},
	pickerText: {
		fontSize: 12,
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