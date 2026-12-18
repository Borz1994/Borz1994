import React, { useEffect, useRef } from 'react';
import { createNavigationContainerRef, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Animated, Easing, Linking, Platform, Text } from 'react-native';

import HomeScreen from '../screens/HomeScreen';
import ThemesScreen from '../screens/ThemesScreen';
import ReviewScreen from '../screens/ReviewScreen';
import ThemeDetailScreen from '../screens/ThemeDetailScreen';
import FlashcardScreen from '../screens/FlashcardScreen';
import QuizScreen from '../screens/QuizScreen';
import TodayScreen from '../screens/TodayScreen';
import TaskDetailScreen from '../screens/TaskDetailScreen';
import TaskEditScreen from '../screens/TaskEditScreen';
import { useDaily } from '../context/DailyContext';
import { addOpenFromNotificationListener } from '../utils/dailyNotifications';
import { colors } from '../theme/colors';
import { useLocale } from '../context/LocaleContext';

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();
const navigationRef = createNavigationContainerRef();

function TabIcon({ symbol, focused }) {
  return (
    <Text style={{ fontSize: 20, opacity: focused ? 1 : 0.5 }}>{symbol}</Text>
  );
}

// Glocke, die pulsiert, solange heute noch etwas offen ist.
function PulsingBell({ active, focused }) {
  const scale = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    if (!active) {
      scale.setValue(1);
      return undefined;
    }
    const useNativeDriver = Platform.OS !== 'web';
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(scale, { toValue: 1.3, duration: 500, easing: Easing.out(Easing.ease), useNativeDriver }),
        Animated.timing(scale, { toValue: 1, duration: 500, easing: Easing.in(Easing.ease), useNativeDriver }),
      ])
    );
    loop.start();
    return () => loop.stop();
  }, [active, scale]);
  return (
    <Animated.Text style={{ fontSize: 20, opacity: focused || active ? 1 : 0.5, transform: [{ scale }] }}>
      {active ? '🔔' : '✅'}
    </Animated.Text>
  );
}

function Tabs() {
  const { t } = useLocale();
  const { openCount, statuses } = useDaily();
  const anyDue = statuses.some((s) => s.urgency === 'due' || s.urgency === 'urgent');
  return (
    <Tab.Navigator
      initialRouteName="Heute"
      screenOptions={{
        headerShown: false,
        tabBarActiveTintColor: colors.primary,
        tabBarInactiveTintColor: colors.textMuted,
      }}
    >
      <Tab.Screen
        name="Heute"
        component={TodayScreen}
        options={{
          tabBarLabel: t.tabToday,
          tabBarBadge: openCount > 0 ? openCount : undefined,
          tabBarBadgeStyle: { backgroundColor: anyDue ? colors.error : colors.textMuted },
          tabBarIcon: ({ focused }) => <PulsingBell active={anyDue && openCount > 0} focused={focused} />,
        }}
      />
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
    </Tab.Navigator>
  );
}

export default function RootNavigator() {
  const { t } = useLocale();
  const pendingOpen = useRef(null);

  // Ziel öffnen (Tab "Heute" oder eine bestimmte Aufgabe) – wartet, bis die Navigation bereit ist.
  const openTarget = (target) => {
    if (!navigationRef.isReady()) {
      pendingOpen.current = target;
      return;
    }
    navigationRef.navigate('Tabs', { screen: 'Heute' });
    if (target.taskId) navigationRef.navigate('TaskDetail', { taskId: target.taskId });
  };

  // Tippt man auf eine Erinnerung, geht es direkt zum Tab "Heute".
  useEffect(() => addOpenFromNotificationListener(() => openTarget({})), []);

  // Tippt man aufs iPhone-Widget oder die Live Activity: borz1994://today[/task/<id>]
  useEffect(() => {
    const handleUrl = (url) => {
      if (!url || !url.startsWith('borz1994://')) return;
      const match = url.match(/\/task\/([^/?#]+)/);
      openTarget({ taskId: match ? decodeURIComponent(match[1]) : null });
    };
    Linking.getInitialURL().then(handleUrl).catch(() => {});
    const sub = Linking.addEventListener('url', (event) => handleUrl(event.url));
    return () => sub.remove();
  }, []);

  return (
    <NavigationContainer
      ref={navigationRef}
      onReady={() => {
        if (pendingOpen.current) {
          const target = pendingOpen.current;
          pendingOpen.current = null;
          openTarget(target);
        }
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
        <Stack.Screen name="TaskDetail" component={TaskDetailScreen} options={{ headerBackTitle: t.back }} />
        <Stack.Screen
          name="TaskEdit"
          component={TaskEditScreen}
          options={{ headerBackTitle: t.back, presentation: 'modal' }}
        />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
