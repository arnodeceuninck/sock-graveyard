import React from 'react';
import { Platform, Pressable, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useAuth } from '../contexts/AuthContext';
import { theme } from '../theme';
import { pageEdge } from './ui';

export const TABS = [
  { name: 'Upload', label: 'Bury a sock', path: '/upload' },
  { name: 'Socks', label: 'Graveyard', path: '/singles' },
  { name: 'Matches', label: 'Reunions', path: '/reunions' },
];

/** From this width on, the menu sits in the top bar instead of at the bottom */
export const useWideLayout = () => useWindowDimensions().width >= 720;

interface TopBarProps {
  navigation: any;
  active?: string;
  back?: { label: string; tab: string }; // on pages below a tab
}

export default function TopBar({ navigation, active, back }: TopBarProps) {
  const { logout } = useAuth();
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const wide = useWideLayout();

  const go = (tab: string) => navigation.navigate('MainTabs', { screen: tab });

  // Real links on the web, so that they can be opened in a new tab
  const link = (path: string, action: () => void) => ({
    accessibilityRole: 'link' as const,
    ...(Platform.OS === 'web' && { href: path }),
    onPress: (event: any) => {
      const native = event?.nativeEvent ?? {};
      if (native.metaKey || native.ctrlKey) return;
      event?.preventDefault?.();
      action();
    },
  });

  return (
    <View style={[styles.bar, { paddingTop: insets.top + 14, paddingHorizontal: pageEdge(width) }]}>
      {back && !wide ? (
        <Pressable {...link(TABS.find((tab) => tab.name === back.tab)!.path, () => (navigation.canGoBack() ? navigation.goBack() : go(back.tab)))}>
          <Text style={[styles.item, styles.underlined]}>{back.label}</Text>
        </Pressable>
      ) : (
        <Pressable {...link('/singles', () => go('Socks'))}>
          <Text style={styles.wordmark}>Sock Graveyard</Text>
        </Pressable>
      )}

      <View style={styles.menu}>
        {wide &&
          TABS.map((tab) => (
            <Pressable key={tab.name} {...link(tab.path, () => go(tab.name))} aria-current={active === tab.name ? 'page' : undefined}>
              <Text style={[styles.item, active === tab.name && styles.active]}>{tab.label}</Text>
            </Pressable>
          ))}
        <Pressable accessibilityRole="button" onPress={logout}>
          <Text style={[styles.item, styles.underlined]}>Log out</Text>
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingBottom: 14,
    backgroundColor: theme.colors.background,
  },
  wordmark: {
    fontFamily: theme.fonts.display,
    fontWeight: '600',
    fontSize: 27,
    lineHeight: 32,
    color: theme.colors.text,
  },
  menu: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 28,
  },
  item: {
    fontFamily: theme.fonts.body,
    fontSize: 20,
    lineHeight: 28,
    color: theme.colors.text,
  },
  active: {
    fontWeight: '600',
    color: theme.colors.primary,
  },
  underlined: {
    textDecorationLine: 'underline',
  },
});
