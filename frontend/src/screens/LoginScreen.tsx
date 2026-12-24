import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { useAuth } from '../contexts/AuthContext';
import AuthLayout, { Divider, Field } from '../components/AuthLayout';
import GoogleButton from '../components/GoogleButton';
import { Button, TextButton } from '../components/ui';
import { Alert } from '../utils/alert';

export default function LoginScreen({ navigation }: any) {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const { login } = useAuth();

  const handleLogin = async () => {
    if (!email.trim() || !password) {
      Alert.alert('Almost there', 'Fill in your email address and password.');
      return;
    }

    setIsLoading(true);
    try {
      await login({ email: email.trim(), password });
      // The terms are checked in AuthContext
    } catch (error: any) {
      Alert.alert(
        'Could not log in',
        error.response?.status === 429
          ? 'Too many attempts. Wait a minute and try again.'
          : error.response?.status === 401
          ? 'That email address and password do not match. If you signed up with Google, use the Google button.'
          : 'The server did not answer. Try again in a moment.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <AuthLayout title="Visit your socks" subtitle="Log in to your graveyard." navigation={navigation}>
      <GoogleButton label="Log in with Google" />
      <Divider label="or with your email address" />
      <Field label="Email" value={email} onChangeText={setEmail} autoComplete="email" keyboardType="email-address" />
      <Field
        label="Password"
        value={password}
        onChangeText={setPassword}
        autoComplete="current-password"
        secureTextEntry
        onSubmitEditing={handleLogin}
      />
      <Button label={isLoading ? 'Logging in...' : 'Log in'} onPress={handleLogin} disabled={isLoading} style={styles.submit} />
      <View style={styles.links}>
        <TextButton label="No account yet? Start your graveyard" onPress={() => navigation.navigate('Register')} />
      </View>
    </AuthLayout>
  );
}

const styles = StyleSheet.create({
  submit: {
    alignSelf: 'stretch',
    marginTop: 8,
  },
  links: {
    marginTop: 16,
  },
});
