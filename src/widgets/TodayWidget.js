import { HStack, Link, ProgressView, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import {
  containerBackground,
  font,
  foregroundStyle,
  frame,
  lineLimit,
  minimumScaleFactor,
  monospacedDigit,
  progressViewStyle,
  tint,
  widgetURL,
} from '@expo/ui/swift-ui/modifiers';
import { createWidget } from 'expo-widgets';

// iOS-Home- und Lock-Screen-Widget "Heute".
//
// WICHTIG: Die Funktion unten läuft isoliert in der Widget-Erweiterung.
// Sie darf NICHTS von außerhalb verwenden (keine Konstanten, keine Helfer, keine Hooks) –
// alles muss in der Funktion stehen oder über `props` kommen. Die Props baut
// src/widgets/syncWidgets.js zusammen.
//
// Widgets können nicht blinken. Stattdessen zählt bei fälligen Aufgaben eine
// Live-Uhr sekundengenau hoch ("seit 1:23:45 offen") und die Farbe wird von
// Orange zu Rot, sobald eine Aufgabe 3 Stunden überfällig ist.
const TodayWidget = (props, environment) => {
  'widget';

  const now = environment.date.getTime();
  const family = environment.widgetFamily;
  const L = props.labels || {};
  const days = props.days || [];
  let day = days[days.length - 1];
  for (let i = 0; i < days.length; i++) {
    if (now >= days[i].start && now < days[i].end) day = days[i];
  }
  const tasks = (day && day.tasks) || [];

  const isDone = (t) => t.done || (t.ends > 0 && now >= t.ends);
  const open = tasks.filter((t) => !isDone(t));
  const due = open.filter((t) => now >= t.rem);
  const urgent = due.filter((t) => now >= t.urg);
  const doneCount = tasks.length - open.length;

  let state = 'none';
  if (tasks.length && !open.length) state = 'done';
  else if (urgent.length) state = 'urgent';
  else if (due.length) state = 'due';
  else if (open.length) state = 'waiting';

  const ACCENT = { none: '#9AA096', done: '#7BE0A0', urgent: '#FF6B4A', due: '#FFB070', waiting: '#C9CCC2' };
  const BG = { none: '#22261F', done: '#1F4D40', urgent: '#3B1F19', due: '#2A2620', waiting: '#22261F' };
  const accent = ACCENT[state];
  const bg = BG[state];
  const white = '#FFFFFF';
  const muted = '#B9BDB2';

  let oldestDue = 0;
  due.forEach((t) => {
    if (!oldestDue || t.rem < oldestDue) oldestDue = t.rem;
  });
  let nextWaiting = null;
  open.forEach((t) => {
    if (now < t.rem && (!nextWaiting || t.rem < nextWaiting.rem)) nextWaiting = t;
  });

  const openLabels = L.openLabels || [];
  const openLabel = openLabels[Math.min(open.length, openLabels.length - 1)] || `${open.length}`;

  let headline = L.nothing;
  if (state === 'done') headline = L.allDone;
  else if (state === 'due' || state === 'urgent') headline = openLabel;
  else if (state === 'waiting') headline = `${L.from} ${nextWaiting ? nextWaiting.remText : ''}`;

  const emojis = open.map((t) => t.e).join(' ');
  const appUrl = props.url;

  // ---------- Sperrbildschirm ----------
  if (family === 'accessoryInline') {
    const first = due[0] || open[0];
    const text = state === 'done' ? `✓ ${L.allDone}` : open.length ? `🔔 ${openLabel}${first ? ` · ${first.t}` : ''}` : L.nothing;
    return <Text modifiers={[widgetURL(appUrl)]}>{text}</Text>;
  }

  if (family === 'accessoryCircular') {
    return (
      <VStack spacing={0} modifiers={[widgetURL(appUrl), containerBackground('#00000000', 'widget')]}>
        <Text modifiers={[font({ size: 18 })]}>{state === 'done' ? '✓' : state === 'waiting' ? '⏳' : '🔔'}</Text>
        <Text modifiers={[font({ size: 20, weight: 'bold' }), monospacedDigit()]}>
          {state === 'done' ? `${doneCount}` : `${open.length}`}
        </Text>
      </VStack>
    );
  }

  if (family === 'accessoryRectangular') {
    const first = due[0] || open[0];
    return (
      <VStack alignment="leading" spacing={1} modifiers={[widgetURL(appUrl), containerBackground('#00000000', 'widget')]}>
        <Text modifiers={[font({ size: 15, weight: 'bold' }), lineLimit(1)]}>
          {state === 'done' ? `✓ ${L.allDone}` : `🔔 ${headline}`}
        </Text>
        {first ? (
          <Text modifiers={[font({ size: 13 }), lineLimit(1)]}>{`${first.e} ${first.t}`}</Text>
        ) : null}
        {oldestDue ? (
          <HStack spacing={3}>
            <Text modifiers={[font({ size: 13 })]}>{L.since}</Text>
            <Text date={new Date(oldestDue)} dateStyle="timer" modifiers={[font({ size: 13, weight: 'semibold' }), monospacedDigit()]} />
          </HStack>
        ) : null}
      </VStack>
    );
  }

  // ---------- Startbildschirm ----------
  const summary = (
    <VStack alignment="leading" spacing={4}>
      <HStack>
        <Text modifiers={[font({ size: 13, weight: 'semibold' }), foregroundStyle(muted)]}>{`🔔 ${L.title}`}</Text>
        <Spacer />
        {tasks.length ? (
          <Text modifiers={[font({ size: 13, weight: 'bold' }), foregroundStyle(accent), monospacedDigit()]}>
            {`${doneCount}/${tasks.length}`}
          </Text>
        ) : null}
      </HStack>
      <Spacer />
      <Text modifiers={[font({ size: 22, weight: 'heavy' }), foregroundStyle(state === 'done' ? accent : white), lineLimit(2), minimumScaleFactor(0.7)]}>
        {headline}
      </Text>
      {oldestDue ? (
        <HStack spacing={4}>
          <Text modifiers={[font({ size: 13, weight: 'semibold' }), foregroundStyle(accent)]}>{state === 'urgent' ? `⚠️ ${L.since}` : L.since}</Text>
          <Text
            date={new Date(oldestDue)}
            dateStyle="timer"
            modifiers={[font({ size: 15, weight: 'bold' }), foregroundStyle(accent), monospacedDigit()]}
          />
        </HStack>
      ) : state === 'done' ? (
        <Text modifiers={[font({ size: 12 }), foregroundStyle(muted), lineLimit(2)]}>{props.streak || L.allDoneSub}</Text>
      ) : null}
      {emojis && state !== 'done' ? <Text modifiers={[font({ size: 16 }), lineLimit(1)]}>{emojis}</Text> : null}
    </VStack>
  );

  if (family === 'systemSmall') {
    return (
      <VStack alignment="leading" modifiers={[widgetURL(appUrl), containerBackground(bg, 'widget')]}>
        {summary}
      </VStack>
    );
  }

  const maxRows = family === 'systemMedium' ? 3 : 6;
  // Offene zuerst (fällige vorne), danach erledigte.
  const ordered = [...due, ...open.filter((t) => now < t.rem), ...tasks.filter((t) => isDone(t))].slice(0, maxRows);

  const row = (t) => {
    const done = isDone(t);
    const waiting = !done && now < t.rem;
    const late = !done && now >= t.urg;
    const color = done ? '#7BE0A0' : waiting ? muted : late ? '#FF6B4A' : '#FFB070';
    let status;
    if (done) {
      status = <Text modifiers={[font({ size: 12 }), foregroundStyle(color), lineLimit(1)]}>{`✓ ${L.done}`}</Text>;
    } else if (t.ends > now) {
      status = (
        <HStack spacing={3}>
          <Text modifiers={[font({ size: 12 }), foregroundStyle(color)]}>{`⏳ ${L.left}`}</Text>
          <Text date={new Date(t.ends)} dateStyle="timer" modifiers={[font({ size: 12, weight: 'bold' }), foregroundStyle(color), monospacedDigit()]} />
        </HStack>
      );
    } else if (waiting) {
      status = <Text modifiers={[font({ size: 12 }), foregroundStyle(color), lineLimit(1)]}>{`${L.from} ${t.remText}`}</Text>;
    } else {
      status = <Text modifiers={[font({ size: 12 }), foregroundStyle(color), lineLimit(1)]}>{t.p}</Text>;
    }
    return (
      <Link key={t.id} destination={`${appUrl}/task/${t.id}`}>
        <HStack spacing={8}>
          <Text modifiers={[font({ size: 20 })]}>{t.e}</Text>
          <VStack alignment="leading" spacing={1}>
            <Text modifiers={[font({ size: 14, weight: 'semibold' }), foregroundStyle(done ? muted : white), lineLimit(1)]}>{t.t}</Text>
            {status}
            {family === 'systemLarge' && !done ? (
              <ProgressView value={t.f} modifiers={[progressViewStyle('linear'), tint(t.c), frame({ height: 4 })]} />
            ) : null}
          </VStack>
          <Spacer />
          {done ? <Text modifiers={[font({ size: 14, weight: 'bold' }), foregroundStyle('#7BE0A0')]}>✓</Text> : null}
        </HStack>
      </Link>
    );
  };

  if (family === 'systemMedium') {
    return (
      <HStack spacing={12} modifiers={[widgetURL(appUrl), containerBackground(bg, 'widget')]}>
        <VStack alignment="leading" modifiers={[frame({ width: 128 })]}>
          {summary}
        </VStack>
        <VStack alignment="leading" spacing={8}>
          {ordered.length ? ordered.map(row) : <Text modifiers={[font({ size: 13 }), foregroundStyle(muted)]}>{L.empty}</Text>}
          <Spacer />
        </VStack>
      </HStack>
    );
  }

  // systemLarge
  return (
    <VStack alignment="leading" spacing={10} modifiers={[widgetURL(appUrl), containerBackground(bg, 'widget')]}>
      <VStack alignment="leading" modifiers={[frame({ height: 110 })]}>
        {summary}
      </VStack>
      {ordered.length ? ordered.map(row) : <Text modifiers={[font({ size: 13 }), foregroundStyle(muted)]}>{L.empty}</Text>}
      <Spacer />
      {props.streak && state !== 'done' ? (
        <Text modifiers={[font({ size: 12, weight: 'semibold' }), foregroundStyle('#FFD2A8')]}>{props.streak}</Text>
      ) : null}
    </VStack>
  );
};

export default createWidget('TodayWidget', TodayWidget);
