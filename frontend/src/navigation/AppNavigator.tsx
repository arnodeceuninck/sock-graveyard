import React from 'react';
import { NavigationContainer, LinkingOptions, getStateFromPath } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { BottomTabBar, createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Image, Platform } from 'react-native';
import { useAuth } from '../contexts/AuthContext';
import TopBar, { TABS, useWideLayout } from '../components/TopBar';
import { theme } from '../theme';

// Screens
import LandingScreen from '../screens/LandingScreen';
import LoginScreen from '../screens/LoginScreen';
import RegisterScreen from '../screens/RegisterScreen';
import TutorialScreen from '../screens/TutorialScreen';
import UploadScreen from '../screens/UploadScreen';
import SocksScreen from '../screens/SocksScreen';
import SockDetailScreen from '../screens/SockDetailScreen';
import MatchesScreen from '../screens/MatchesScreen';
import MatchDetailScreen from '../screens/MatchDetailScreen';
import TermsScreen from '../screens/TermsScreen';
import PrivacyPolicyScreen from '../screens/PrivacyPolicyScreen';

const Stack = createNativeStackNavigator();
const Tab = createBottomTabNavigator();
const isWeb = Platform.OS === 'web';

// Gives every screen on the web its own address, so that links and the back button work
const linking: LinkingOptions<any> = {
  enabled: isWeb,
  prefixes: ['https://socks.arnodece.com'],
  config: {
    screens: {
      Landing: '',
      Login: 'login',
      Register: 'register',
      Terms: 'terms',
      PrivacyPolicy: 'privacy',
      MainTabs: {
        screens: { Upload: 'upload', Socks: 'singles', Matches: 'reunions' },
      },
      SockDetail: { path: 'sock/:sockId', parse: { sockId: Number } },
      MatchDetail: { path: 'reunion/:matchId', parse: { matchId: Number } },
    },
  },
  // No screen reads anything from the query, so nothing in there gets parsed
  getStateFromPath: (path, options) => getStateFromPath(path.split('?')[0], options),
};

// The tab title follows the screen
const documentTitle = {
  formatter: (options: any, route: any) =>
    !route || route.name === 'Landing'
      ? 'Sock Graveyard: find the other half of your lost socks'
      : `${options?.title ?? route.name} | Sock Graveyard`,
};

const TAB_ICONS: Record<string, any> = {
  Upload: require('../../assets/upload.png'),
  Socks: require('../../assets/single.png'),
  Matches: require('../../assets/matches.png'),
};

const TAB_SCREENS: Record<string, React.ComponentType<any>> = {
  Upload: UploadScreen,
  Socks: SocksScreen,
  Matches: MatchesScreen,
};

function MainTabs() {
  const wide = useWideLayout();

  return (
    <Tab.Navigator
      // On a wide screen the menu is in the top bar
      tabBar={(props) => (wide ? null : <BottomTabBar {...props} />)}
      screenOptions={({ route }) => ({
        header: ({ navigation }) => <TopBar navigation={navigation} active={route.name} />,
        tabBarActiveTintColor: theme.colors.primary,
        tabBarInactiveTintColor: theme.colors.textSecondary,
        tabBarLabelStyle: { fontFamily: theme.fonts.body, fontSize: 15 },
        tabBarStyle: { ...(isWeb && { height: 62, paddingTop: 6, paddingBottom: 6 }), backgroundColor: theme.colors.background, borderTopColor: theme.colors.surfaceLight },
        tabBarIcon: ({ focused }) => (
          <Image source={TAB_ICONS[route.name]} style={{ width: 28, height: 28, opacity: focused ? 1 : 0.6 }} resizeMode="contain" />
        ),
      })}
    >
      {TABS.map((tab) => (
        <Tab.Screen key={tab.name} name={tab.name} component={TAB_SCREENS[tab.name]} options={{ title: tab.label }} />
      ))}
    </Tab.Navigator>
  );
}

const legalHeader = {
  headerShown: true,
  headerStyle: { backgroundColor: theme.colors.background },
  headerTintColor: theme.colors.text,
  headerTitleStyle: { fontFamily: theme.fonts.body },
  headerShadowVisible: false,
};

function AuthStack() {
  return (
    <Stack.Navigator
      screenOptions={{
        headerShown: false,
      }}
    >
      {isWeb && <Stack.Screen name="Landing" component={LandingScreen} />}
      <Stack.Screen name="Login" component={LoginScreen} options={{ title: 'Log in' }} />
      <Stack.Screen name="Register" component={RegisterScreen} options={{ title: 'Create an account' }} />
      <Stack.Screen name="Terms" component={TermsScreen} options={{ ...legalHeader, title: 'Terms of Service' }} />
      <Stack.Screen name="PrivacyPolicy" component={PrivacyPolicyScreen} options={{ ...legalHeader, title: 'Privacy Policy' }} />
    </Stack.Navigator>
  );
}

function MainStack() {
  return (
    <Stack.Navigator>
      <Stack.Screen
        name="MainTabs"
        component={MainTabs}
        options={{ headerShown: false }}
      />
      <Stack.Screen
        name="SockDetail"
        component={SockDetailScreen}
        options={{
          title: 'Sock',
          header: ({ navigation }) => <TopBar navigation={navigation} back={{ label: 'Back', tab: 'Socks' }} />,
        }}
      />
      <Stack.Screen
        name="MatchDetail"
        component={MatchDetailScreen}
        options={{
          title: 'Pair',
          header: ({ navigation }) => <TopBar navigation={navigation} back={{ label: 'Back', tab: 'Matches' }} />,
        }}
      />
      <Stack.Screen name="Terms" component={TermsScreen} options={{ ...legalHeader, title: 'Terms of Service' }} />
      <Stack.Screen name="PrivacyPolicy" component={PrivacyPolicyScreen} options={{ ...legalHeader, title: 'Privacy Policy' }} />
    </Stack.Navigator>
  );
}

export default function AppNavigator() {
  const { user, isLoading, tutorialCompleted, completeTutorial } = useAuth();

  if (isLoading) {
    return null; // Or a loading screen
  }

  // Show tutorial if user is not logged in and hasn't completed tutorial.
  // On the web the front page explains it.
  if (!isWeb && !user && !tutorialCompleted) {
    return (
      <NavigationContainer>
        <Stack.Navigator screenOptions={{ headerShown: false }}>
          <Stack.Screen name="Tutorial">
            {() => <TutorialScreen onComplete={completeTutorial} />}
          </Stack.Screen>
        </Stack.Navigator>
      </NavigationContainer>
    );
  }

  return (
    <NavigationContainer linking={linking} documentTitle={documentTitle}>
      {user ? <MainStack /> : <AuthStack />}
    </NavigationContainer>
  );
}
