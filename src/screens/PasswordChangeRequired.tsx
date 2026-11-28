import React, {useState} from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import {LinearGradient} from 'expo-linear-gradient';
import {Ionicons} from '@expo/vector-icons';
import ApiService from '../services/api';

type PasswordChangeRequiredProps = {
  passwordChangeToken: string;
  onComplete: () => void;
  onBackToLogin: () => void;
};

export default function PasswordChangeRequired({
  passwordChangeToken,
  onComplete,
  onBackToLogin,
}: PasswordChangeRequiredProps) {
  const [password, setPassword] = useState('');
  const [passwordConfirmation, setPasswordConfirmation] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmation, setShowConfirmation] = useState(false);
  const [message, setMessage] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const submit = async () => {
    if (password.length < 6) {
      setMessage('Password must contain at least 6 characters.');
      return;
    }

    if (password !== passwordConfirmation) {
      setMessage('New password and confirmation do not match.');
      return;
    }

    setIsSaving(true);
    setMessage('');

    try {
      const response = await ApiService.changeRequiredPassword(
        passwordChangeToken,
        password,
        passwordConfirmation
      );

      if (response.success && response.data?.status) {
        onComplete();
        return;
      }

      setMessage(response.error || response.data?.message || 'Unable to update password.');
    } catch (error: any) {
      setMessage(error?.message || 'Unable to update password.');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <LinearGradient colors={['#4c4492', '#37318a', '#3529db']} style={styles.container}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.keyboardAvoid}>
        <ScrollView contentContainerStyle={styles.scrollContent} keyboardShouldPersistTaps="handled">
          <View style={styles.card}>
            <View style={styles.iconWrap}>
              <Ionicons name="shield-checkmark-outline" size={34} color="#FFFFFF" />
            </View>
            <Text style={styles.title}>Update Password</Text>
            <Text style={styles.subtitle}>
              Your password has expired. Create a new password to continue.
            </Text>

            <Text style={styles.label}>New Password</Text>
            <View style={styles.inputWrap}>
              <TextInput
                value={password}
                onChangeText={setPassword}
                secureTextEntry={!showPassword}
                placeholder="Enter new password"
                placeholderTextColor="#8C90A8"
                style={styles.input}
                editable={!isSaving}
              />
              <Pressable onPress={() => setShowPassword((value) => !value)} hitSlop={12}>
                <Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={21} color="#686D88" />
              </Pressable>
            </View>

            <Text style={styles.label}>Confirm New Password</Text>
            <View style={styles.inputWrap}>
              <TextInput
                value={passwordConfirmation}
                onChangeText={setPasswordConfirmation}
                secureTextEntry={!showConfirmation}
                placeholder="Re-enter new password"
                placeholderTextColor="#8C90A8"
                style={styles.input}
                editable={!isSaving}
                onSubmitEditing={submit}
              />
              <Pressable onPress={() => setShowConfirmation((value) => !value)} hitSlop={12}>
                <Ionicons name={showConfirmation ? 'eye-off-outline' : 'eye-outline'} size={21} color="#686D88" />
              </Pressable>
            </View>

            {!!message && <Text style={styles.error}>{message}</Text>}

            <Pressable style={[styles.primaryButton, isSaving && styles.disabled]} onPress={submit} disabled={isSaving}>
              {isSaving ? <ActivityIndicator color="#FFFFFF" /> : <Text style={styles.primaryText}>Update Password</Text>}
            </Pressable>

            <Pressable onPress={onBackToLogin} disabled={isSaving} style={styles.backButton}>
              <Text style={styles.backText}>Back to Sign In</Text>
            </Pressable>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </LinearGradient>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1},
  keyboardAvoid: {flex: 1},
  scrollContent: {flexGrow: 1, justifyContent: 'center', padding: 24},
  card: {
    backgroundColor: 'rgba(255,255,255,0.97)',
    borderRadius: 24,
    padding: 24,
    shadowColor: '#111343',
    shadowOpacity: 0.28,
    shadowOffset: {width: 0, height: 12},
    shadowRadius: 28,
    elevation: 12,
  },
  iconWrap: {
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: '#4C4492',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 18,
  },
  title: {fontSize: 25, fontWeight: '700', color: '#242645'},
  subtitle: {fontSize: 14, lineHeight: 21, color: '#656A86', marginTop: 8, marginBottom: 26},
  label: {fontSize: 13, fontWeight: '700', color: '#343755', marginBottom: 8},
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#D8DAE8',
    borderRadius: 12,
    paddingHorizontal: 14,
    marginBottom: 18,
    backgroundColor: '#FFFFFF',
  },
  input: {flex: 1, minHeight: 50, color: '#252744', fontSize: 15},
  error: {color: '#B42318', fontSize: 13, lineHeight: 19, marginBottom: 14},
  primaryButton: {
    minHeight: 52,
    borderRadius: 12,
    backgroundColor: '#3D34A2',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  disabled: {opacity: 0.65},
  primaryText: {color: '#FFFFFF', fontSize: 15, fontWeight: '700'},
  backButton: {alignSelf: 'center', paddingVertical: 18},
  backText: {color: '#4C4492', fontSize: 14, fontWeight: '700'},
});
