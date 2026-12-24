import React, { useState } from 'react';
import { Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, TextInput, TextInputProps, View } from 'react-native';
import { Body, Title } from './ui';
import { theme } from '../theme';

interface AuthLayoutProps {
  title: string;
  subtitle: string;
  navigation: any;
  children: React.ReactNode;
}

export default function AuthLayout({ title, subtitle, navigation, children }: AuthLayoutProps) {
  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={styles.page}>
      <ScrollView contentContainerStyle={styles.scroll}>
        <View style={styles.content}>
          <Pressable
            onPress={() => navigation.navigate('Landing')}
            disabled={Platform.OS !== 'web'}
            accessibilityRole="link"
            accessibilityLabel="Sock Graveyard front page"
            style={styles.ghost}
          >
            <Image source={require('../../assets/landing/ghost.webp')} style={styles.ghostImage} resizeMode="contain" />
          </Pressable>
          <Title>{title}</Title>
          <Body style={styles.subtitle}>{subtitle}</Body>
          {children}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

export function Field({ label, ...props }: TextInputProps & { label: string }) {
  const [focused, setFocused] = useState(false);
  return (
    <View style={styles.field}>
      <Body style={styles.label}>{label}</Body>
      <TextInput
        accessibilityLabel={label}
        autoCapitalize="none"
        autoCorrect={false}
        {...props}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={[styles.input, focused && styles.inputFocused]}
      />
    </View>
  );
}

export function Divider({ label }: { label: string }) {
  return (
    <View style={styles.divider}>
      <View style={styles.rule} />
      <Body>{label}</Body>
      <View style={styles.rule} />
    </View>
  );
}

const styles = StyleSheet.create({
  page: {
    flex: 1,
    backgroundColor: theme.colors.background,
  },
  scroll: {
    flexGrow: 1,
    justifyContent: 'center',
  },
  content: {
    width: '100%',
    maxWidth: 440,
    alignSelf: 'center',
    padding: 24,
  },
  ghost: {
    alignSelf: 'flex-start',
    marginBottom: 16,
  },
  ghostImage: {
    width: 64,
    height: 84,
  },
  subtitle: {
    marginTop: 6,
    marginBottom: 28,
  },
  field: {
    marginBottom: 16,
  },
  label: {
    marginBottom: 4,
    color: theme.colors.text,
  },
  input: {
    paddingVertical: 11,
    paddingHorizontal: 14,
    borderRadius: 4,
    borderWidth: 1,
    borderColor: '#7378a3',
    backgroundColor: theme.colors.surface,
    fontFamily: theme.fonts.body,
    fontSize: 19,
    color: theme.colors.text,
  },
  inputFocused: {
    borderColor: theme.colors.primary,
  },
  divider: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 14,
    marginVertical: 20,
  },
  rule: {
    flex: 1,
    height: 1,
    backgroundColor: theme.colors.tombstone,
  },
});
