import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { Body } from './ui';
import { theme } from '../theme';

interface CheckboxProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  label: string;
  children: React.ReactNode;
}

export default function Checkbox({ checked, onChange, label, children }: CheckboxProps) {
  return (
    <View style={styles.row}>
      <Pressable
        accessibilityRole="checkbox"
        accessibilityState={{ checked }}
        aria-checked={checked}
        accessibilityLabel={label}
        hitSlop={10}
        onPress={() => onChange(!checked)}
        style={[styles.box, checked && styles.checked]}
      >
        {checked && <Text style={styles.mark}>✓</Text>}
      </Pressable>
      <Body style={styles.text} onPress={() => onChange(!checked)}>{children}</Body>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: 12,
    marginVertical: 12,
  },
  box: {
    width: 24,
    height: 24,
    marginTop: 3,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: '#7378a3',
    borderRadius: 4,
    backgroundColor: theme.colors.surface,
  },
  checked: {
    borderColor: theme.colors.primary,
    backgroundColor: theme.colors.primary,
  },
  mark: {
    fontSize: 16,
    lineHeight: 20,
    fontWeight: '700',
    color: theme.colors.ink,
  },
  text: {
    flex: 1,
  },
});
