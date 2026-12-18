import { HStack, ProgressView, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import {
  activityBackgroundTint,
  font,
  foregroundStyle,
  frame,
  lineLimit,
  monospacedDigit,
  padding,
  progressViewStyle,
  tint,
} from '@expo/ui/swift-ui/modifiers';
import { createLiveActivity } from 'expo-widgets';

// Live Activity für laufende Timer: Countdown auf dem Sperrbildschirm und in der
// Dynamic Island, solange du in der verknüpften App bist. Wenn die Zeit um ist
// (`staleDate` = Ende), zeigt sie von selbst "Du kannst aufhören ✅" – auch wenn
// unsere App gar nicht läuft.
// Auch hier gilt: nichts von außerhalb der Funktion verwenden.
const TimerActivity = (props, environment) => {
  'widget';

  const ended = !!environment.isStale || Date.now() >= props.ends;
  const color = props.color || '#D97B4F';
  const range = { lower: new Date(props.start), upper: new Date(props.ends) };

  const timer = (size) =>
    ended ? (
      <Text modifiers={[font({ size, weight: 'bold' }), foregroundStyle('#7BE0A0')]}>✓</Text>
    ) : (
      <Text
        timerInterval={range}
        countsDown
        modifiers={[font({ size, weight: 'bold' }), foregroundStyle(color), monospacedDigit(), frame({ width: size * 3.2 })]}
      />
    );

  const bar = ended ? null : (
    <ProgressView timerInterval={range} countsDown={false} modifiers={[progressViewStyle('linear'), tint(color)]} />
  );

  return {
    banner: (
      <VStack alignment="leading" spacing={8} modifiers={[padding({ all: 16 }), activityBackgroundTint('#22261F')]}>
        <HStack spacing={12}>
          <Text modifiers={[font({ size: 34 })]}>{props.emoji}</Text>
          <VStack alignment="leading" spacing={2}>
            <Text modifiers={[font({ size: 17, weight: 'bold' }), foregroundStyle('#FFFFFF'), lineLimit(1)]}>{props.title}</Text>
            <Text modifiers={[font({ size: 13 }), foregroundStyle(ended ? '#7BE0A0' : '#B9BDB2'), lineLimit(1)]}>
              {ended ? props.labels.canStop : props.labels.stayIn}
            </Text>
          </VStack>
          <Spacer />
          {timer(28)}
        </HStack>
        {bar}
      </VStack>
    ),
    compactLeading: <Text>{props.emoji}</Text>,
    compactTrailing: timer(14),
    minimal: <Text>{ended ? '✓' : props.emoji}</Text>,
    expandedLeading: (
      <HStack spacing={6} modifiers={[padding({ leading: 4 })]}>
        <Text modifiers={[font({ size: 26 })]}>{props.emoji}</Text>
        <Text modifiers={[font({ size: 15, weight: 'semibold' }), lineLimit(1)]}>{props.title}</Text>
      </HStack>
    ),
    expandedTrailing: timer(22),
    expandedBottom: (
      <VStack alignment="leading" spacing={6} modifiers={[padding({ horizontal: 8 })]}>
        <Text modifiers={[font({ size: 13 }), foregroundStyle(ended ? '#7BE0A0' : '#B9BDB2')]}>
          {ended ? props.labels.canStop : props.labels.stayIn}
        </Text>
        {bar}
      </VStack>
    ),
  };
};

export default createLiveActivity('TimerActivity', TimerActivity);
