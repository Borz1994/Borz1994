// Reine Hilfsfunktionen für das tägliche Blink-Board ("Heute").
// Keine React- oder Native-Abhängigkeiten, damit alles leicht testbar bleibt.

const MINUTE_MS = 60 * 1000;

export const GOAL_TYPES = ['check', 'timer', 'count', 'memorize', 'vocab'];
export const ALL_DAYS = [1, 2, 3, 4, 5, 6, 0]; // Montag zuerst, Werte wie Date#getDay()
export const DEFAULT_REMINDER = '08:00';
export const NAG_INTERVAL_MIN = 120; // Erinnerung alle 2 Stunden, solange offen
export const NAG_COUNT = 4; // maximal so viele Erinnerungen pro Aufgabe und Tag
export const LAST_NAG_MIN = 22 * 60 + 30; // nach 22:30 keine Erinnerungen mehr

export const TASK_COLORS = ['#2F6F5E', '#D97B4F', '#4F6FD9', '#A04FD9', '#D94F7B', '#3C8A5B', '#B8902A'];
export const TASK_EMOJIS = ['📖', '🤲', '🇩🇪', '🏃', '📚', '💧', '🧠', '🎧', '✍️', '🕌', '💪', '🧘', '🎯', '⭐'];

function pad(n) {
  return String(n).padStart(2, '0');
}

export function dayKey(ts = Date.now()) {
  const d = new Date(ts);
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function startOfDay(ts = Date.now()) {
  const d = new Date(ts);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

export function addDays(ts, n) {
  const d = new Date(ts);
  d.setDate(d.getDate() + n);
  return d.getTime();
}

export function timeToMinutes(time) {
  const [h, m] = String(time || DEFAULT_REMINDER).split(':').map((x) => parseInt(x, 10) || 0);
  return h * 60 + m;
}

export function minutesToTime(min) {
  const clamped = ((Math.round(min) % 1440) + 1440) % 1440;
  return `${pad(Math.floor(clamped / 60))}:${pad(clamped % 60)}`;
}

export function minutesOfDay(ts = Date.now()) {
  const d = new Date(ts);
  return d.getHours() * 60 + d.getMinutes();
}

// Zeitpunkt (ms) einer Uhrzeit "HH:MM" am Tag von `ts`.
export function timeOnDay(ts, time) {
  return startOfDay(ts) + timeToMinutes(time) * MINUTE_MS;
}

export function formatDuration(ms) {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${pad(m)}:${pad(s)}`;
}

export function isActiveOn(task, ts = Date.now()) {
  const days = task.days && task.days.length ? task.days : ALL_DAYS;
  return days.includes(new Date(ts).getDay());
}

export function getEntry(log, key, taskId) {
  return (log[key] && log[key][taskId]) || {};
}

export function sessionElapsedMs(entry, now) {
  return (entry.elapsedMs || 0) + (entry.sessionStart ? Math.max(0, now - entry.sessionStart) : 0);
}

// Liefert den Fortschritt einer Aufgabe für einen Tag.
// ctx.vocabToday = Anzahl der heute in der Vokabel-App gelernten Wörter.
export function computeProgress(task, entry, now, ctx = {}) {
  const goal = task.goal || { type: 'check' };
  const running = !!entry.sessionStart;

  switch (goal.type) {
    case 'timer': {
      if (goal.mode === 'until') {
        const endsAt = timeOnDay(now, goal.until || '21:00');
        const started = entry.startedAt || entry.sessionStart;
        const done = !!started && now >= endsAt;
        const span = started ? Math.max(1, endsAt - started) : 1;
        return {
          done,
          running,
          started: !!started,
          fraction: done ? 1 : started ? Math.min(1, (now - started) / span) : 0,
          remainingMs: Math.max(0, endsAt - now),
          endsAt: running && !done ? endsAt : null,
        };
      }
      const targetMs = Math.max(1, goal.minutes || 10) * MINUTE_MS;
      const elapsed = sessionElapsedMs(entry, now);
      const done = elapsed >= targetMs;
      return {
        done,
        running,
        started: elapsed > 0,
        fraction: Math.min(1, elapsed / targetMs),
        value: elapsed,
        target: targetMs,
        remainingMs: Math.max(0, targetMs - elapsed),
        endsAt: running && !done ? entry.sessionStart + (targetMs - (entry.elapsedMs || 0)) : null,
      };
    }
    case 'count': {
      const value = entry.count || 0;
      const target = Math.max(1, goal.target || 1);
      return { done: value >= target, running: false, value, target, fraction: Math.min(1, value / target) };
    }
    case 'memorize': {
      const items = entry.items || [];
      const known = items.filter((i) => i.known).length;
      // Alle eingetragenen Einträge müssen sitzen – mindestens aber das Tagesziel.
      const needed = Math.max(Math.max(1, goal.target || 1), items.length);
      return {
        done: known >= needed,
        running: false,
        value: known,
        target: needed,
        itemCount: items.length,
        fraction: Math.min(1, known / needed),
      };
    }
    case 'vocab': {
      const value = ctx.vocabToday || 0;
      const target = Math.max(1, goal.target || 10);
      return { done: value >= target, running: false, value, target, fraction: Math.min(1, value / target) };
    }
    case 'check':
    default: {
      const done = !!entry.checked;
      return { done, running: false, fraction: done ? 1 : 0 };
    }
  }
}

// 'off' = heute frei, 'waiting' = noch vor der Blink-Zeit, 'due' = blinkt,
// 'urgent' = seit 3+ Stunden überfällig (blinkt schneller & rot), 'done' = erledigt.
export function computeUrgency(task, done, now) {
  if (!isActiveOn(task, now)) return 'off';
  if (done) return 'done';
  const late = minutesOfDay(now) - timeToMinutes(task.reminder);
  if (late < 0) return 'waiting';
  if (late >= 180) return 'urgent';
  return 'due';
}

// Serie: aufeinanderfolgende aktive Tage, an denen die Aufgabe erledigt wurde.
// Heute zählt mit, wenn schon erledigt – sonst wird ab gestern gezählt.
export function computeStreak(task, log, now) {
  let streak = 0;
  for (let i = 0; i < 366; i++) {
    const ts = addDays(startOfDay(now), -i);
    if (task.createdAt && ts < startOfDay(task.createdAt)) break;
    if (!isActiveOn(task, ts)) continue;
    const done = !!getEntry(log, dayKey(ts), task.id).done;
    if (done) streak++;
    else if (i === 0) continue;
    else break;
  }
  return streak;
}

// Tage in Folge, an denen ALLE aktiven Aufgaben erledigt waren.
export function computePerfectStreak(tasks, log, now) {
  if (!tasks.length) return 0;
  let streak = 0;
  for (let i = 0; i < 366; i++) {
    const ts = addDays(startOfDay(now), -i);
    const active = tasks.filter((t) => isActiveOn(t, ts) && (!t.createdAt || ts >= startOfDay(t.createdAt)));
    if (!active.length) {
      if (tasks.every((t) => t.createdAt && ts < startOfDay(t.createdAt))) break;
      continue;
    }
    const allDone = active.every((t) => getEntry(log, dayKey(ts), t.id).done);
    if (allDone) streak++;
    else if (i === 0) continue;
    else break;
  }
  return streak;
}

// Verlauf der letzten n Tage (ältester zuerst): 'done' | 'missed' | 'off' | 'today'.
export function computeHistory(task, log, now, n = 14) {
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const ts = addDays(startOfDay(now), -i);
    const key = dayKey(ts);
    let state;
    if (!isActiveOn(task, ts) || (task.createdAt && ts < startOfDay(task.createdAt))) state = 'off';
    else if (getEntry(log, key, task.id).done) state = 'done';
    else state = i === 0 ? 'today' : 'missed';
    out.push({ key, ts, state });
  }
  return out;
}

// Wann sollen Erinnerungen für einen Tag kommen? (Minuten seit Mitternacht)
export function nagMinutes(task) {
  const start = timeToMinutes(task.reminder);
  const out = [];
  for (let k = 0; k < NAG_COUNT; k++) {
    const m = start + k * NAG_INTERVAL_MIN;
    if (m > LAST_NAG_MIN && k > 0) break;
    out.push(m);
  }
  return out;
}

// Behält nur die letzten `days` Tage im Log, damit der Speicher nicht wächst.
export function pruneLog(log, now, days = 120) {
  const cutoff = dayKey(addDays(now, -days));
  const next = {};
  Object.keys(log || {}).forEach((key) => {
    if (key >= cutoff) next[key] = log[key];
  });
  return next;
}

export function makeId() {
  return `t_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

// Vorlagen für "Schnell hinzufügen". `d` = lokalisierte Strings (t.daily).
export function getTemplates(d) {
  return [
    {
      key: 'quran',
      title: d.tplQuran,
      emoji: '📖',
      color: '#2F6F5E',
      link: 'https://quran.com',
      goal: { type: 'memorize', target: 5, unit: d.unitWords },
      reminder: '07:00',
    },
    {
      key: 'vocab',
      title: d.tplVocab,
      emoji: '🇩🇪',
      color: '#4F6FD9',
      link: 'internal:vocab',
      goal: { type: 'vocab', target: 10 },
      reminder: '18:00',
    },
    {
      key: 'dhikr',
      title: d.tplDhikr,
      emoji: '🤲',
      color: '#B8902A',
      link: '',
      goal: { type: 'count', target: 100, unit: '×' },
      reminder: '06:00',
    },
    {
      key: 'read',
      title: d.tplRead,
      emoji: '📚',
      color: '#A04FD9',
      link: '',
      goal: { type: 'timer', mode: 'duration', minutes: 15 },
      reminder: '20:00',
    },
    {
      key: 'sport',
      title: d.tplSport,
      emoji: '🏃',
      color: '#D97B4F',
      link: '',
      goal: { type: 'timer', mode: 'duration', minutes: 20 },
      reminder: '17:00',
    },
    {
      key: 'water',
      title: d.tplWater,
      emoji: '💧',
      color: '#4F6FD9',
      link: '',
      goal: { type: 'count', target: 8, unit: d.unitGlasses },
      reminder: '09:00',
    },
  ];
}

export function taskFromTemplate(tpl, now = Date.now()) {
  return {
    id: makeId(),
    template: tpl.key,
    title: tpl.title,
    emoji: tpl.emoji,
    color: tpl.color,
    link: tpl.link || '',
    goal: { ...tpl.goal },
    reminder: tpl.reminder || DEFAULT_REMINDER,
    days: [...ALL_DAYS],
    createdAt: now,
  };
}

// Häufige Apps als Schnellauswahl im Editor. Web-Links öffnen in der Regel
// die installierte App (Universal/App Links), Schemes öffnen die App direkt.
export const APP_SHORTCUTS = [
  { label: 'Quran.com', url: 'https://quran.com' },
  { label: 'YouTube', url: 'https://youtube.com' },
  { label: 'Duolingo', url: 'https://www.duolingo.com' },
  { label: 'Spotify', url: 'spotify://' },
  { label: 'WhatsApp', url: 'whatsapp://' },
  { label: 'Kindle', url: 'kindle://' },
];
