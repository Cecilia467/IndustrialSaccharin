import { DarkTheme, DefaultTheme, NavigationContainer, type Theme } from '@react-navigation/native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { MessageCircle, Settings as SettingsIcon, Users } from '@/components/icons';
import { useMemo } from 'react';

import { Icon } from '@/components/ui/icon';
import { AgentsScreen } from './screens/AgentsScreen';
import { AgentEditorScreen } from './screens/AgentEditorScreen';
import { ChatScreen } from './screens/ChatScreen';
import { ChatsScreen } from './screens/ChatsScreen';
import { PersonaDebuggerScreen } from './screens/PersonaDebuggerScreen';
import { PrivacyScreen } from './screens/PrivacyScreen';
import { ProviderEditorScreen } from './screens/ProviderEditorScreen';
import { AboutSettingsScreen } from './screens/settings/AboutSettingsScreen';
import { AppearanceSettingsScreen } from './screens/settings/AppearanceSettingsScreen';
import { CapabilitiesSettingsScreen } from './screens/settings/CapabilitiesSettingsScreen';
import { DataSettingsScreen } from './screens/settings/DataSettingsScreen';
import { FeaturesSettingsScreen } from './screens/settings/FeaturesSettingsScreen';
import { GenerationSettingsScreen } from './screens/settings/GenerationSettingsScreen';
import { PromptSettingsScreen } from './screens/settings/PromptSettingsScreen';
import { ProvidersSettingsScreen } from './screens/settings/ProvidersSettingsScreen';
import { SettingsScreen } from './screens/settings/SettingsScreen';
import { UsageSettingsScreen } from './screens/settings/UsageSettingsScreen';
import { useTheme } from '@/theme/useTheme';
import { useT } from '@/i18n';

export type RootStackParamList = {
  Tabs: undefined;
  Chat: { conversationId: string; messageId?: string };
  AgentEditor: { agentId?: string } | undefined;
  ProviderEditor: { providerId?: string } | undefined;
  Privacy: undefined;
  PersonaDebugger: { agentId: string };
  SettingsProviders: undefined;
  SettingsFeatures: undefined;
  SettingsPrompt: undefined;
  SettingsCapabilities: undefined;
  SettingsAppearance: undefined;
  SettingsGeneration: undefined;
  SettingsUsage: undefined;
  SettingsData: undefined;
  SettingsAbout: undefined;
};

export type TabParamList = {
  Chats: undefined;
  Agents: undefined;
  Settings: undefined;
};

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator<TabParamList>();

function Tabs() {
  const { colors } = useTheme();
  const t = useT();

  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors['muted-foreground'],
        tabBarStyle: {
          backgroundColor: colors.card,
          borderTopColor: colors.border,
          height: 62,
          paddingTop: 6,
          paddingBottom: 8,
        },
        tabBarLabelStyle: { fontSize: 11, fontWeight: '600' },
      }}
    >
      <Tab.Screen
        name="Chats"
        component={ChatsScreen}
        options={{
          title: t('tab.chats'),
          tabBarIcon: ({ color }) => <Icon icon={MessageCircle} size={20} color={color} />,
        }}
      />
      <Tab.Screen
        name="Agents"
        component={AgentsScreen}
        options={{
          title: t('tab.agents'),
          tabBarIcon: ({ color }) => <Icon icon={Users} size={20} color={color} />,
        }}
      />
      <Tab.Screen
        name="Settings"
        component={SettingsScreen}
        options={{
          title: t('tab.settings'),
          tabBarIcon: ({ color }) => <Icon icon={SettingsIcon} size={20} color={color} />,
        }}
      />
    </Tab.Navigator>
  );
}

export function RootNavigator() {
  const { scheme, colors } = useTheme();

  const navigationTheme = useMemo<Theme>(() => {
    const base = scheme === 'dark' ? DarkTheme : DefaultTheme;
    return {
      ...base,
      colors: {
        ...base.colors,
        primary: colors.primary,
        background: colors.background,
        card: colors.card,
        text: colors.foreground,
        border: colors.border,
        notification: colors.destructive,
      },
    };
  }, [scheme, colors]);

  return (
    <NavigationContainer theme={navigationTheme}>
      <Stack.Navigator
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.background },
          animation: 'slide_from_right',
        }}
      >
        <Stack.Screen name="Tabs" component={Tabs} />
        <Stack.Screen name="Chat" component={ChatScreen} />
        <Stack.Screen name="AgentEditor" component={AgentEditorScreen} options={{ presentation: 'modal' }} />
        <Stack.Screen
          name="ProviderEditor"
          component={ProviderEditorScreen}
          options={{ presentation: 'modal' }}
        />
        <Stack.Screen name="Privacy" component={PrivacyScreen} />
        <Stack.Screen name="SettingsProviders" component={ProvidersSettingsScreen} />
        <Stack.Screen name="SettingsFeatures" component={FeaturesSettingsScreen} />
        <Stack.Screen name="SettingsPrompt" component={PromptSettingsScreen} />
        <Stack.Screen name="SettingsCapabilities" component={CapabilitiesSettingsScreen} />
        <Stack.Screen name="SettingsAppearance" component={AppearanceSettingsScreen} />
        <Stack.Screen name="SettingsGeneration" component={GenerationSettingsScreen} />
        <Stack.Screen name="SettingsUsage" component={UsageSettingsScreen} />
        <Stack.Screen name="SettingsData" component={DataSettingsScreen} />
        <Stack.Screen name="SettingsAbout" component={AboutSettingsScreen} />
        <Stack.Screen name="PersonaDebugger" component={PersonaDebuggerScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
