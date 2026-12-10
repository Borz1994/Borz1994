import React, { useEffect } from 'react';
import { NavigationContainer, createNavigationContainerRef } from '@react-navigation/native';
import * as Notifications from 'expo-notifications';
import { restorePinnedNote } from '../utils/stickyNote';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Platform, Text } from 'react-native';

import HomeScreen from '../screens/HomeScreen';
import ThemesScreen from '../screens/ThemesScreen';
import ReviewScreen from '../screens/ReviewScreen';
import ThemeDetailScreen from '../screens/ThemeDetailScreen';
import FlashcardScreen from '../screens/FlashcardScreen';
import QuizScreen from '../screens/QuizScreen';
import NoteScreen from '../screens/NoteScreen';
import { colors } from '../theme/colors';
import { useLocale } from '../context/LocaleContext';

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();
const navigationRef = createNavigationContainerRef();

// Im Web gibt es keine Benachrichtigungs-Antworten; dort einfach null liefern.
const useLastNotificationResponse =
  Platform.OS === 'web' ? () => null : Notifications.useLastNotificationResponse;

function openNoteTab() {
  if (navigationRef.isReady()) {
    navigationRef.navigate('Tabs', { screen: 'Notiz' });
  }
}

function TabIcon({ symbol, focused }) {
  return (
    <Text style={{ fontSize: 20, opacity: focused ? 1 : 0.5 }}>{symbol}</Text>
  );
}

function Tabs() {
  const { t } = useLocale();
  return (
    <Tab.Navigator
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
      }}
    >
      <Tab.Screen
        name="Start"
        component={HomeScreen}
        options={{
          tabBarLabel: t.tabStart,
          tabBarIcon: ({ focused }) => <TabIcon symbol="🏠" focused={focused} />,
        }}
      />
      <Tab.Screen
        name="Themen"
        component={ThemesScreen}
        options={{
          tabBarLabel: t.tabThemes,
          tabBarIcon: ({ focused }) => <TabIcon symbol="📚" focused={focused} />,
        }}
      />
      <Tab.Screen
        name="Prüfungen"
        component={ReviewScreen}
        options={{
          tabBarLabel: t.tabReview,
          tabBarIcon: ({ focused }) => <TabIcon symbol="📝" focused={focused} />,
        }}
      />
      <Tab.Screen
        name="Notiz"
        component={NoteScreen}
        options={{
          tabBarLabel: t.tabNote,
          tabBarIcon: ({ focused }) => <TabIcon symbol="📌" focused={focused} />,
        }}
      />
    </Tab.Navigator>
  );
}

export default function RootNavigator() {
  const { t, isLoaded } = useLocale();
  const lastResponse = useLastNotificationResponse();

  // Angeheftete Notiz nach Handy-Neustart wiederherstellen (mit Titel in der gewählten Sprache).
  useEffect(() => {
    if (isLoaded) restorePinnedNote(t.noteNotificationTitle, t.noteWidgetEmpty).catch(() => {});
  }, [isLoaded, t]);

  // Tippen auf die Notiz in der Leiste öffnet direkt den Notiz-Tab.
  useEffect(() => {
    if (lastResponse?.notification.request.content.data?.screen === 'Notiz') {
      openNoteTab();
    }
  }, [lastResponse]);

  return (
    <NavigationContainer
      ref={navigationRef}
      onReady={() => {
        if (lastResponse?.notification.request.content.data?.screen === 'Notiz') openNoteTab();
      }}
    >
      <Stack.Navigator screenOptions={{ headerTintColor: colors.primary }}>
        <Stack.Screen name="Tabs" component={Tabs} options={{ headerShown: false }} />
        <Stack.Screen
          name="ThemeDetail"
          component={ThemeDetailScreen}
          options={({ route }) => ({ title: route.params?.themeName || '' })}
        />
        <Stack.Screen
          name="Flashcards"
          component={FlashcardScreen}
          options={{ title: t.continueLearning, headerBackTitle: t.back }}
        />
        <Stack.Screen
          name="Quiz"
          component={QuizScreen}
          options={{ title: t.tabReview, headerBackTitle: t.back }}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
