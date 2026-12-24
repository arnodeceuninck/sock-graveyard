import React, { useState } from 'react';
import { Modal, StyleSheet, View } from 'react-native';
import Checkbox from './Checkbox';
import { Body, Button, TextButton, Title } from './ui';
import PrivacyPolicyScreen from '../screens/PrivacyPolicyScreen';
import TermsScreen from '../screens/TermsScreen';
import { authAPI } from '../services/api';
import { theme } from '../theme';
import { Alert } from '../utils/alert';

interface TermsAcceptanceModalProps {
  visible: boolean;
  onAccepted: () => void;
  onLogout: () => void;
}

/** Shown once after signing up with Google, and whenever an account hasn't accepted the terms yet */
export default function TermsAcceptanceModal({ visible, onAccepted, onLogout }: TermsAcceptanceModalProps) {
  const [agreed, setAgreed] = useState(false);
  const [reading, setReading] = useState<'terms' | 'privacy' | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const handleAccept = async () => {
    setIsLoading(true);
    try {
      await authAPI.acceptTermsForCurrentUser();
      setAgreed(false);
      onAccepted();
    } catch (error: any) {
      Alert.alert('Could not save that', 'Check your connection and try again.');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={() => setReading(null)}>
      <View style={styles.overlay}>
        {reading ? (
          <View style={styles.document}>
            <View style={styles.documentBar}>
              <TextButton label="Back" onPress={() => setReading(null)} />
            </View>
            {reading === 'terms' ? <TermsScreen /> : <PrivacyPolicyScreen />}
          </View>
        ) : (
          <View style={styles.panel}>
            <Title small>Before the first burial</Title>
            <Checkbox checked={agreed} onChange={setAgreed} label="I agree to the Terms of Service and Privacy Policy">
              I agree to the{' '}
              <Body style={styles.link} onPress={() => setReading('terms')}>Terms of Service</Body> and{' '}
              <Body style={styles.link} onPress={() => setReading('privacy')}>Privacy Policy</Body>
            </Checkbox>
            <Button
              label={isLoading ? 'Saving...' : 'Open my graveyard'}
              onPress={handleAccept}
              disabled={!agreed || isLoading}
              style={styles.accept}
            />
            <TextButton label="Log out" onPress={onLogout} disabled={isLoading} />
          </View>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 20,
    backgroundColor: 'rgba(14, 16, 30, 0.88)',
  },
  panel: {
    width: '100%',
    maxWidth: 440,
    padding: 28,
    borderRadius: 4,
    backgroundColor: theme.colors.surfaceLight,
  },
  accept: {
    alignSelf: 'stretch',
    marginTop: 8,
    marginBottom: 8,
  },
  document: {
    flex: 1,
    width: '100%',
    maxWidth: 760,
    backgroundColor: theme.colors.background,
  },
  documentBar: {
    paddingHorizontal: 20,
    paddingVertical: 6,
  },
  link: {
    color: theme.colors.primary,
    textDecorationLine: 'underline',
  },
});
