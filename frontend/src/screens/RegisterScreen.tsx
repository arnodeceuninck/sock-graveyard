import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useAuth } from '../contexts/AuthContext';
import AuthLayout, { Divider, Field } from '../components/AuthLayout';
import Checkbox from '../components/Checkbox';
import GoogleButton from '../components/GoogleButton';
import { Body, Button, TextButton } from '../components/ui';
import { theme } from '../theme';
import { Alert } from '../utils/alert';

export default function RegisterScreen({ navigation }: any) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [agreed, setAgreed] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const { register } = useAuth();

  const handleRegister = async () => {
    if (!email.trim() || !password) {
      Alert.alert('Almost there', 'Fill in your email address and a password.');
      return;
    }
    if (password.length < 8) {
      Alert.alert('Password too short', 'Use at least 8 characters.');
      return;
    }
    if (!agreed) {
      Alert.alert('One more thing', 'Agree to the Terms of Service and Privacy Policy to create an account.');
      return;
    }

    setIsLoading(true);
    try {
      await register({ email: email.trim(), password });
    } catch (error: any) {
      const detail = error.response?.data?.detail;
      Alert.alert(
        'Could not create your account',
        error.response?.status === 429
          ? 'Too many attempts. Wait a minute and try again.'
          : typeof detail === 'string' ? detail : 'Check your email address and try again.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthLayout title="Start your graveyard" subtitle="A resting place for your single socks." navigation={navigation}>
      <GoogleButton label="Sign up with Google" />
      <Divider label="or with your email address" />
      <Field label="Email" value={email} onChangeText={setEmail} autoComplete="email" keyboardType="email-address" />
      <Field
        label="Password, at least 8 characters"
        value={password}
        onChangeText={setPassword}
        autoComplete="new-password"
        secureTextEntry
        onSubmitEditing={handleRegister}
      />
      <Checkbox checked={agreed} onChange={setAgreed} label="I agree to the Terms of Service and Privacy Policy">
        I agree to the{' '}
        <Body style={styles.link} onPress={() => navigation.navigate('Terms')}>Terms of Service</Body> and{' '}
        <Body style={styles.link} onPress={() => navigation.navigate('PrivacyPolicy')}>Privacy Policy</Body>
      </Checkbox>
      <Button
        label={isLoading ? 'Creating your account...' : 'Create account'}
        onPress={handleRegister}
        disabled={isLoading}
        style={styles.submit}
      />
      <View style={styles.links}>
        <TextButton label="Already have an account? Log in" onPress={() => navigation.navigate('Login')} />
      </View>
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  submit: {
    alignSelf: 'stretch',
    marginTop: 8,
  },
  link: {
    color: theme.colors.primary,
    textDecorationLine: 'underline',
  },
  links: {
    marginTop: 16,
  },
});
