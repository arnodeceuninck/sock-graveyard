import React from 'react';
import { View } from 'react-native';
import { theme } from '../theme';

export default function Rope() {
  return <View style={{ position: 'absolute', top: 8, left: 0, right: 0, height: 2, backgroundColor: theme.colors.rope }} />;
}
