// iOS: Notizzettel als Widget (Home- und Sperrbildschirm) und als Live Activity
// (Sperrbildschirm + Dynamic Island).
//
// WICHTIG: Funktionen mit der Direktive 'widget' werden beim Bauen in einen String
// umgewandelt und später nativ in einem eigenen JS-Kontext ausgeführt. Darin sind
// nur die SwiftUI-Komponenten und Modifier von @expo/ui verfügbar – keine anderen
// Variablen oder Imports aus dieser Datei. Farben usw. deshalb direkt hineinschreiben.
//
// Funktioniert nur in einem eigenen iOS-Build (Development Build), nicht in Expo Go.

import { HStack, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import {
  activityBackgroundTint,
  containerBackground,
  font,
  foregroundStyle,
  frame,
  lineLimit,
  padding,
} from '@expo/ui/swift-ui/modifiers';
import { createLiveActivity, createWidget } from 'expo-widgets';

// Widget: accessoryInline = eine Zeile über der Uhr, accessoryRectangular = Kasten
// unter der Uhr (Sperrbildschirm), sonst gelber Zettel auf dem Homescreen.
const NoteWidget = (props, environment) => {
  'widget';
  const text = props.text && props.text.trim() ? props.text : props.emptyText || '–';
  const title = props.title || '📝 Notiz';
  const family = environment.widgetFamily;

  if (family === 'accessoryInline') {
    return <Text>{'📌 ' + text}</Text>;
  }

  if (family === 'accessoryRectangular') {
    return (
      <VStack alignment="leading" spacing={2} modifiers={[frame({ maxWidth: 9999, alignment: 'leading' })]}>
        <Text modifiers={[font({ size: 13, weight: 'bold' })]}>{title}</Text>
        <Text modifiers={[font({ size: 13 }), lineLimit(3)]}>{text}</Text>
      </VStack>
    );
  }

  const lines = family === 'systemSmall' ? 6 : family === 'systemMedium' ? 5 : 16;
  return (
    <VStack
      alignment="leading"
      spacing={6}
      modifiers={[
        frame({ maxWidth: 9999, maxHeight: 9999, alignment: 'topLeading' }),
        containerBackground('#FFF4A8', 'widget'),
      ]}
    >
      <Text modifiers={[font({ size: 13, weight: 'bold' }), foregroundStyle('#8A7A1E')]}>{title}</Text>
      <Text modifiers={[font({ size: 15 }), foregroundStyle('#3A3520'), lineLimit(lines)]}>{text}</Text>
      <Spacer />
    </VStack>
  );
};

// Live Activity: banner = Sperrbildschirm, der Rest = Dynamic Island (iPhone 14 Pro+).
const NoteLiveActivity = (props) => {
  'widget';
  const text = props.text || '';
  const title = props.title || '📝 Notiz';
  return {
    banner: (
      <VStack
        alignment="leading"
        spacing={4}
        modifiers={[
          frame({ maxWidth: 9999, alignment: 'leading' }),
          padding({ all: 16 }),
          activityBackgroundTint('#FFF4A8'),
        ]}
      >
        <Text modifiers={[font({ size: 13, weight: 'bold' }), foregroundStyle('#8A7A1E')]}>{title}</Text>
        <Text modifiers={[font({ size: 16 }), foregroundStyle('#3A3520'), lineLimit(4)]}>{text}</Text>
      </VStack>
    ),
    compactLeading: <Text>📌</Text>,
    compactTrailing: <Text modifiers={[font({ size: 12 }), lineLimit(1), frame({ maxWidth: 90 })]}>{text}</Text>,
    minimal: <Text>📌</Text>,
    expandedLeading: (
      <HStack>
        <Text modifiers={[font({ size: 14, weight: 'bold' })]}>{title}</Text>
      </HStack>
    ),
    expandedBottom: (
      <Text modifiers={[font({ size: 15 }), lineLimit(4), frame({ maxWidth: 9999, alignment: 'leading' })]}>
        {text}
      </Text>
    ),
  };
};

// Der Name 'NoteWidget' muss mit dem Eintrag in app.json (expo-widgets → widgets) übereinstimmen.
export const noteWidget = createWidget('NoteWidget', NoteWidget);
export const noteLiveActivity = createLiveActivity('NoteLiveActivity', NoteLiveActivity);
