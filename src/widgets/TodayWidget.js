import { Button, HStack, Link, ProgressView, Spacer, Text, VStack } from '@expo/ui/swift-ui';
import {
  background,
  buttonStyle,
  containerBackground,
  cornerRadius,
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
// Abhaken im Widget (iOS 17+): Ein Knopf gibt neue Props zurück, die iOS für den
// aktuellen Zeitleisten-Eintrag speichert. Änderungen landen zusätzlich in
// `props.changed` – die App liest sie beim nächsten Öffnen und übernimmt sie.
// Deshalb hat die Zeitleiste nur einen Eintrag pro Tag (sonst würde ein späterer
// Eintrag das Abhaken wieder "vergessen"). Dringlichkeit zeigen stattdessen
// live laufende Uhren und ein Balken, der sich ab der Blink-Zeit füllt.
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

  const isDone = (t) => {
    if (t.k === 'check') return !!t.chk;
    if (t.k === 'count') return t.cnt >= t.tgt;
    return t.done || (t.ends > 0 && now >= t.ends);
  };
  const open = tasks.filter((t) => !isDone(t));
  const due = open.filter((t) => now >= t.rem);
  const urgent = due.filter((t) => now >= t.urg);
  const doneCount = tasks.length - open.length;

  let state = 'none';
  if (tasks.length && !open.length) state = 'done';
  else if (urgent.length) state = 'urgent';
  else if (due.length) state = 'due';
  else if (open.length) state = 'waiting';

  const ACCENT = { none: '#9AA096', done: '#7BE0A0', urgent: '#FF6B4A', due: '#FFB070', waiting: '#FFB070' };
  const BG = { none: '#22261F', done: '#1F4D40', urgent: '#3B1F19', due: '#2A2620', waiting: '#22261F' };
  const accent = ACCENT[state];
  const bg = BG[state];
  const white = '#FFFFFF';
  const muted = '#B9BDB2';
  const green = '#7BE0A0';

  // Frühester Zeitpunkt, ab dem eine offene Aufgabe blinkt – die Uhr zählt bis dahin
  // herunter und danach automatisch hoch (auch ohne neuen Zeitleisten-Eintrag).
  let firstRem = 0;
  open.forEach((t) => {
    if (!firstRem || t.rem < firstRem) firstRem = t.rem;
  });

  const openLabels = L.openLabels || [];
  const openLabel = openLabels[Math.min(open.length, openLabels.length - 1)] || `${open.length}`;
  let headline = L.nothing;
  if (state === 'done') headline = L.allDone;
  else if (open.length) headline = openLabel;

  const appUrl = props.url;

  // ---- Abhaken / Hochzählen: liefert die neuen Props für diesen Eintrag ----
  const apply = (id, patch) => {
    const changed = { ...(props.changed || {}) };
    changed[id] = { ...(changed[id] || {}), ...patch, day: day.start, at: Date.now() };
    return {
      changed,
      days: days.map((dd) =>
        dd.start !== day.start ? dd : { ...dd, tasks: dd.tasks.map((x) => (x.id === id ? { ...x, ...patch } : x)) }
      ),
    };
  };

  const actionButton = (t, size) => {
    const done = isDone(t);
    if (t.k === 'check') {
      return (
        <Button target={`check-${t.id}`} onPress={() => apply(t.id, { chk: !t.chk })} modifiers={[buttonStyle('plain')]}>
          <Text
            modifiers={[
              font({ size: size * 0.55, weight: 'heavy' }),
              foregroundStyle(done ? white : t.c),
              frame({ width: size, height: size }),
              background(done ? '#3C8A5B' : '#FFFFFF1F'),
              cornerRadius(size / 2),
            ]}
          >
            ✓
          </Text>
        </Button>
      );
    }
    if (t.k === 'count' && !done) {
      return (
        <Button target={`inc-${t.id}`} onPress={() => apply(t.id, { cnt: (t.cnt || 0) + 1 })} modifiers={[buttonStyle('plain')]}>
          <Text
            modifiers={[
              font({ size: size * 0.4, weight: 'heavy' }),
              foregroundStyle(white),
              frame({ width: size, height: size }),
              background(t.c),
              cornerRadius(size / 2),
            ]}
          >
            +1
          </Text>
        </Button>
      );
    }
    if (done) {
      return <Text modifiers={[font({ size: 15, weight: 'bold' }), foregroundStyle(green)]}>✓</Text>;
    }
    return null;
  };

  const liveClock = (size) =>
    firstRem ? (
      <HStack spacing={4}>
        <Text modifiers={[font({ size: size - 2, weight: 'semibold' }), foregroundStyle(accent)]}>
          {state === 'urgent' ? `⚠️ ${L.since}` : state === 'due' ? L.since : '⏰'}
        </Text>
        <Text date={new Date(firstRem)} dateStyle="timer" modifiers={[font({ size, weight: 'bold' }), foregroundStyle(accent), monospacedDigit()]} />
      </HStack>
    ) : null;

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
        {first ? <Text modifiers={[font({ size: 13 }), lineLimit(1)]}>{`${first.e} ${first.t}`}</Text> : null}
        {firstRem && state !== 'done' ? (
          <HStack spacing={3}>
            <Text modifiers={[font({ size: 13 })]}>⏰</Text>
            <Text date={new Date(firstRem)} dateStyle="timer" modifiers={[font({ size: 13, weight: 'semibold' }), monospacedDigit()]} />
          </HStack>
        ) : null}
      </VStack>
    );
  }

  // ---------- Startbildschirm ----------
  const urgencyBar =
    firstRem && state !== 'done' ? (
      // Füllt sich live ab der Blink-Zeit und ist nach 3 Stunden voll.
      <ProgressView
        timerInterval={{ lower: new Date(firstRem), upper: new Date(firstRem + 3 * 60 * 60 * 1000) }}
        countsDown={false}
        modifiers={[progressViewStyle('linear'), tint(state === 'urgent' ? '#FF6B4A' : '#FFB070')]}
      />
    ) : null;

  const header = (
    <HStack>
      <Text modifiers={[font({ size: 13, weight: 'semibold' }), foregroundStyle(muted)]}>{`🔔 ${L.title}`}</Text>
      <Spacer />
      {tasks.length ? (
        <Text modifiers={[font({ size: 13, weight: 'bold' }), foregroundStyle(accent), monospacedDigit()]}>
          {`${doneCount}/${tasks.length}`}
        </Text>
      ) : null}
    </HStack>
  );

  const headlineText = (size) => (
    <Text modifiers={[font({ size, weight: 'heavy' }), foregroundStyle(state === 'done' ? accent : white), lineLimit(2), minimumScaleFactor(0.7)]}>
      {headline}
    </Text>
  );

  // Nächste Aufgabe, die man direkt im Widget erledigen kann.
  const quick = due.find((t) => t.k === 'check' || t.k === 'count') || open.find((t) => t.k === 'check' || t.k === 'count');

  if (family === 'systemSmall') {
    return (
      <VStack alignment="leading" spacing={4} modifiers={[widgetURL(appUrl), containerBackground(bg, 'widget')]}>
        {header}
        <Spacer />
        {headlineText(20)}
        {state === 'done' ? (
          <Text modifiers={[font({ size: 12 }), foregroundStyle(muted), lineLimit(2)]}>{props.streak || L.allDoneSub}</Text>
        ) : (
          liveClock(14)
        )}
        {quick ? (
          <HStack spacing={6}>
            <Text modifiers={[font({ size: 13, weight: 'semibold' }), foregroundStyle(white), lineLimit(1)]}>{`${quick.e} ${quick.t}`}</Text>
            <Spacer />
            {actionButton(quick, 30)}
          </HStack>
        ) : null}
      </VStack>
    );
  }

  const maxRows = family === 'systemMedium' ? 3 : 6;
  // Offene zuerst (fällige vorne), danach erledigte.
  const ordered = [...due, ...open.filter((t) => now < t.rem), ...tasks.filter((t) => isDone(t))].slice(0, maxRows);

  const statusOf = (t) => {
    const done = isDone(t);
    const waiting = !done && now < t.rem;
    const late = !done && now >= t.urg;
    const color = done ? green : waiting ? muted : late ? '#FF6B4A' : '#FFB070';
    if (t.k === 'count') {
      return (
        <Text modifiers={[font({ size: 12 }), foregroundStyle(color), lineLimit(1), monospacedDigit()]}>
          {`${t.cnt || 0} / ${t.tgt} ${t.unit || ''}`}
        </Text>
      );
    }
    if (done) return <Text modifiers={[font({ size: 12 }), foregroundStyle(color), lineLimit(1)]}>{`✓ ${L.done}`}</Text>;
    if (t.ends > now) {
      return (
        <HStack spacing={3}>
          <Text modifiers={[font({ size: 12 }), foregroundStyle(color)]}>{`⏳ ${L.left}`}</Text>
          <Text
            timerInterval={{ lower: new Date(now), upper: new Date(t.ends) }}
            countsDown
            modifiers={[font({ size: 12, weight: 'bold' }), foregroundStyle(color), monospacedDigit()]}
          />
        </HStack>
      );
    }
    if (waiting) return <Text modifiers={[font({ size: 12 }), foregroundStyle(color), lineLimit(1)]}>{`${L.from} ${t.remText}`}</Text>;
    return <Text modifiers={[font({ size: 12 }), foregroundStyle(color), lineLimit(1)]}>{t.k === 'check' ? L.tapToCheck : t.p}</Text>;
  };

  const row = (t) => {
    const done = isDone(t);
    const fraction = t.k === 'count' ? Math.min(1, (t.cnt || 0) / Math.max(1, t.tgt)) : t.f;
    return (
      <HStack key={t.id} spacing={8}>
        <Link destination={`${appUrl}/task/${t.id}`}>
          <HStack spacing={8}>
            <Text modifiers={[font({ size: 20 })]}>{t.e}</Text>
            <VStack alignment="leading" spacing={1}>
              <Text modifiers={[font({ size: 14, weight: 'semibold' }), foregroundStyle(done ? muted : white), lineLimit(1)]}>{t.t}</Text>
              {statusOf(t)}
              {family === 'systemLarge' && !done && t.k !== 'check' ? (
                <ProgressView value={fraction} modifiers={[progressViewStyle('linear'), tint(t.c), frame({ height: 4 })]} />
              ) : null}
            </VStack>
          </HStack>
        </Link>
        <Spacer />
        {actionButton(t, 30)}
      </HStack>
    );
  };

  const summary = (
    <VStack alignment="leading" spacing={4}>
      {header}
      <Spacer />
      {headlineText(20)}
      {state === 'done' ? (
        <Text modifiers={[font({ size: 12 }), foregroundStyle(muted), lineLimit(2)]}>{props.streak || L.allDoneSub}</Text>
      ) : (
        liveClock(14)
      )}
      {urgencyBar}
    </VStack>
  );

  if (family === 'systemMedium') {
    return (
      <HStack spacing={12} modifiers={[widgetURL(appUrl), containerBackground(bg, 'widget')]}>
        <VStack alignment="leading" modifiers={[frame({ width: 118 })]}>
          {summary}
        </VStack>
        <VStack alignment="leading" spacing={6}>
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
