// Brücke zwischen App und iPhone-Widget / Live Activity.
// Läuft nur auf iOS in einem eigenen Build (Development/Production Build).
// In Expo Go, im Web und auf Android passiert hier einfach nichts.
import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';
import { addDays, computeProgress, dayKey, getEntry, isActiveOn, startOfDay, timeOnDay } from '../utils/daily';
import { progressText } from '../components/daily/statusText';

export const APP_URL = 'borz1994://today';
const DAYS_AHEAD = 3;
const URGENT_AFTER_MS = 3 * 60 * 60 * 1000;
const MAX_ENTRIES = 80;

let cached;
function getWidgets() {
  if (cached !== undefined) return cached;
  cached = null;
  if (Platform.OS !== 'ios' || !requireOptionalNativeModule('ExpoWidgets')) return null;
  try {
    cached = {
      TodayWidget: require('./TodayWidget').default,
      TimerActivity: require('./TimerActivity').default,
    };
  } catch (e) {
    cached = null;
  }
  return cached;
}

// Baut die Daten für heute und die nächsten Tage. Das Widget wählt anhand der
// Uhrzeit selbst den passenden Tag und Zustand – auch wenn die App geschlossen ist.
export function buildWidgetProps({ tasks, log, now, d, vocabToday, perfectStreak }) {
  const days = [];
  for (let offset = 0; offset < DAYS_AHEAD; offset++) {
    const start = addDays(startOfDay(now), offset);
    const end = addDays(start, 1);
    const key = dayKey(start);
    const dayTasks = tasks
      .filter((task) => isActiveOn(task, start) && (!task.createdAt || task.createdAt < end))
      .map((task) => {
        const entry = offset === 0 ? getEntry(log, key, task.id) : {};
        const at = offset === 0 ? now : start;
        const progress = computeProgress(task, entry, at, { vocabToday: offset === 0 ? vocabToday : 0 });
        const rem = timeOnDay(start, task.reminder);
        return {
          id: task.id,
          e: task.emoji,
          t: task.title,
          c: task.color,
          done: offset === 0 && progress.done,
          rem,
          urg: rem + URGENT_AFTER_MS,
          remText: task.reminder,
          p: progressText(task, progress, entry, d),
          f: Math.round((progress.fraction || 0) * 100) / 100,
          ends: offset === 0 && progress.endsAt ? progress.endsAt : 0,
        };
      });
    days.push({ start, end, tasks: dayTasks });
  }

  return {
    url: APP_URL,
    streak: perfectStreak > 0 ? d.perfectStreak(perfectStreak) : '',
    labels: {
      title: d.title,
      allDone: d.widgetAllDone,
      allDoneSub: d.widgetAllDoneBody,
      nothing: d.widgetNothing,
      empty: d.noTasksTitle,
      from: d.wFrom,
      since: d.wSince,
      left: d.wLeft,
      done: d.doneLabel,
      // Fertige Texte für 0…n offene Aufgaben (richtige Mehrzahl, auch auf Russisch).
      openLabels: Array.from({ length: tasks.length + 1 }, (_, n) => d.widgetOpen(n)),
    },
    days,
  };
}

// Zeitpunkte, an denen sich das Widget ändern soll (Blink-Zeit, "überfällig", Mitternacht, Timer-Ende).
export function buildTimelineDates(props, now) {
  const dates = new Set([now]);
  props.days.forEach((day) => {
    if (day.start > now) dates.add(day.start);
    day.tasks.forEach((t) => {
      if (t.rem > now) dates.add(t.rem);
      if (t.urg > now) dates.add(t.urg);
      if (t.ends > now) dates.add(t.ends);
    });
  });
  return [...dates].sort((a, b) => a - b).slice(0, MAX_ENTRIES);
}

let lastWidgetJson = '';

export function syncHomeWidget(args) {
  const w = getWidgets();
  if (!w) return;
  try {
    const props = buildWidgetProps(args);
    const json = JSON.stringify(props);
    if (json === lastWidgetJson) return;
    lastWidgetJson = json;
    const dates = buildTimelineDates(props, args.now);
    w.TodayWidget.updateTimeline(dates.map((ts) => ({ date: new Date(ts), props })));
  } catch (e) {
    // Das Widget ist ein Extra – Fehler dürfen die App nicht stören.
  }
}

// ---- Live Activity für laufende Timer ----

const activities = new Map(); // taskId -> { instance, key }
let cleanedUp = false;

// running: [{ task, start, ends }]
export function syncTimerActivities(running, d) {
  const w = getWidgets();
  if (!w) return;
  try {
    if (!cleanedUp) {
      // Nach einem Neustart der App: alte Aktivitäten aufräumen, unten neu starten.
      cleanedUp = true;
      w.TimerActivity.getInstances().forEach((instance) => instance.end('immediate').catch(() => {}));
    }
    const wanted = new Map(running.map((r) => [r.task.id, { ...r, key: `${r.start}-${r.ends}` }]));

    activities.forEach((activity, taskId) => {
      const want = wanted.get(taskId);
      if (!want || want.key !== activity.key) {
        activity.instance.end('immediate').catch(() => {});
        activities.delete(taskId);
      }
    });

    wanted.forEach((r, taskId) => {
      if (activities.has(taskId) || r.ends <= Date.now()) return;
      const instance = w.TimerActivity.start(
        {
          emoji: r.task.emoji,
          title: r.task.title,
          color: r.task.color,
          start: r.start,
          ends: r.ends,
          labels: { stayIn: d.laStayIn, canStop: d.laCanStop },
        },
        `${APP_URL}/task/${taskId}`,
        new Date(r.ends)
      );
      activities.set(taskId, { instance, key: r.key });
    });
  } catch (e) {
    // Live Activities können vom Nutzer deaktiviert sein – dann einfach ohne.
  }
}
