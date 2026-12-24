import React, { useEffect, useState } from 'react';
import { Image, Pressable, StyleSheet, Text } from 'react-native';
import * as Google from 'expo-auth-session/providers/google';
import * as WebBrowser from 'expo-web-browser';
import { makeRedirectUri } from 'expo-auth-session';
import { useAuth } from '../contexts/AuthContext';
import { theme } from '../theme';
import { Alert } from '../utils/alert';

// Finishes the sign-in when this page is the pop-up that Google sends back
WebBrowser.maybeCompleteAuthSession();

/**
 * Logs in with Google, and creates the account if there isn't one yet.
 * New accounts are asked to accept the terms right after (see AuthContext).
 */
export default function GoogleButton({ label }: { label: string }) {
  const [isLoading, setIsLoading] = useState(false);
  const { googleLogin } = useAuth();

  const [request, response, promptAsync] = Google.useIdTokenAuthRequest({
    androidClientId: '458929815388-ar26q0t2mmqi5r70g8scikncrjri4mei.apps.googleusercontent.com',
    webClientId: '458929815388-10a0rbli2n82gr61elor6eg3m83ncs23.apps.googleusercontent.com',
    redirectUri: makeRedirectUri({ scheme: undefined, useProxy: true } as any),
  });

  useEffect(() => {
    if (response?.type === 'success') {
      finish(response.params.id_token);
    } else if (response?.type === 'error') {
      Alert.alert('Google sign-in failed', 'Google did not complete the sign-in. Try again.');
    }
  }, [response]);

  const finish = async (idToken: string) => {
    setIsLoading(true);
    try {
      await googleLogin(idToken);
    } catch (error: any) {
      setIsLoading(false);
      Alert.alert('Google sign-in failed', error.response?.data?.detail || 'Try again in a moment.');
    }
  };

  return (
    <Pressable
      accessibilityRole="button"
      onPress={() => promptAsync()}
      disabled={!request || isLoading}
      style={({ hovered, pressed }: any) => [styles.button, (hovered || pressed) && styles.active, isLoading && styles.loading]}
    >
      <Image source={require('../../assets/google.png')} style={styles.logo} />
      <Text style={styles.label}>{isLoading ? 'One moment...' : label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 12,
    borderRadius: 4,
    backgroundColor: '#ffffff',
  },
  active: {
    backgroundColor: '#ececf1',
  },
  loading: {
    opacity: 0.6,
  },
  logo: {
    width: 20,
    height: 20,
    marginRight: 10,
  },
  label: {
    fontFamily: theme.fonts.body,
    fontWeight: '600',
    fontSize: 20,
    lineHeight: 24,
    color: '#1f1f1f',
  },
});
