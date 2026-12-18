import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useLocale } from './LocaleContext';
import { useProgress } from './ProgressContext';
import {
  addDays,
  computePerfectStreak,
  computeProgress,
  computeUrgency,
  dayKey,
  getEntry,
  getTemplates,
  isActiveOn,
  makeId,
  pruneLog,
  sessionElapsedMs,
  taskFromTemplate,
} from '../utils/daily';
import { ensureNotificationPermission, syncDailyNotifications } from '../utils/dailyNotifications';
import { addWidgetTapListener, syncHomeWidget, syncTimerActivities } from '../widgets/syncWidgets';

const STORAGE_KEY = 'daily_board_v1';

const DailyContext = createContext(null);

export function DailyProvider({ children }) {
  const { t, isLoaded: localeLoaded } = useLocale();
  const { learned } = useProgress();
  const [data, setData] = useState({ tasks: [], log: {} });
  const [isLoaded, setIsLoaded] = useState(false);
  const [now, setNow] = useState(Date.now());
  const d = t.daily;

  // Laden (beim allerersten Start mit Quran- und Vokabel-Aufgabe vorbefüllen).
  useEffect(() => {
    if (!localeLoaded) return;
    (async () => {
      try {
        const raw = await AsyncStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          setData({ tasks: parsed.tasks || [], log: pruneLog(parsed.log || {}, Date.now()) });
        } else {
          const templates = getTemplates(d);
          setData({
            tasks: templates.filter((tpl) => tpl.key === 'quran' || tpl.key === 'vocab').map((tpl) => taskFromTemplate(tpl)),
            log: {},
          });
        }
      } catch (e) {
        // Lesefehler: mit leerem Board starten.
      } finally {
        setIsLoaded(true);
      }
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [localeLoaded]);

  useEffect(() => {
    if (!isLoaded) return;
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(data)).catch(() => {});
  }, [data, isLoaded]);

  // Uhr: alle 30 s und beim Zurückkehren in die App aktualisieren.
  // `widgetPoke` sorgt dafür, dass dann auch das iPhone-Widget abgeglichen wird
  // (dort abgehakte Aufgaben werden übernommen).
  const [widgetPoke, setWidgetPoke] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setNow(Date.now()), 30 * 1000);
    const sub = AppState.addEventListener('change', (state) => {
      if (state === 'active') {
        setNow(Date.now());
        setWidgetPoke((n) => n + 1);
      }
    });
    const removeTap = addWidgetTapListener(() => setWidgetPoke((n) => n + 1));
    return () => {
      clearInterval(id);
      sub.remove();
      removeTap();
    };
  }, []);

  const mutate = useCallback((fn) => setData((prev) => fn(prev)), []);

  const updateEntry = useCallback(
    (taskId, fn, ts = Date.now()) => {
      mutate((prev) => {
        const key = dayKey(ts);
        const day = { ...(prev.log[key] || {}) };
        day[taskId] = fn({ ...(day[taskId] || {}) });
        return { ...prev, log: { ...prev.log, [key]: day } };
      });
      setNow(Date.now());
    },
    [mutate]
  );

  const todayKey = dayKey(now);

  const vocabToday = useMemo(
    () => Object.values(learned).filter((ts) => dayKey(ts) === todayKey).length,
    [learned, todayKey]
  );

  const statuses = useMemo(
    () =>
      data.tasks.map((task) => {
        const entry = getEntry(data.log, todayKey, task.id);
        const progress = computeProgress(task, entry, now, { vocabToday });
        return {
          task,
          entry,
          progress,
          active: isActiveOn(task, now),
          urgency: computeUrgency(task, progress.done, now),
        };
      }),
    [data, todayKey, now, vocabToday]
  );

  const openCount = statuses.filter((s) => s.active && !s.progress.done).length;
  const activeCount = statuses.filter((s) => s.active).length;

  // Erledigt-Status im Log festhalten (für Serien & Verlauf) und fertige Timer stoppen.
  useEffect(() => {
    if (!isLoaded) return;
    const changes = statuses.filter(
      (s) => s.active && (!!s.entry.done !== s.progress.done || (s.progress.done && s.entry.sessionStart))
    );
    if (!changes.length) return;
    const ts = Date.now();
    mutate((prev) => {
      const day = { ...(prev.log[todayKey] || {}) };
      changes.forEach(({ task, progress }) => {
        const entry = { ...(day[task.id] || {}) };
        entry.done = progress.done;
        entry.doneAt = progress.done ? entry.doneAt || ts : null;
        if (progress.done && entry.sessionStart) {
          entry.elapsedMs = sessionElapsedMs(entry, ts);
          entry.sessionStart = null;
        }
        day[task.id] = entry;
      });
      return { ...prev, log: { ...prev.log, [todayKey]: day } };
    });
  }, [statuses, isLoaded, todayKey, mutate]);

  // Genau dann aufwachen, wenn der nächste Timer fertig ist.
  useEffect(() => {
    const ends = statuses.map((s) => s.progress.endsAt).filter(Boolean);
    if (!ends.length) return undefined;
    const delay = Math.max(250, Math.min(...ends) - Date.now() + 250);
    const id = setTimeout(() => setNow(Date.now()), Math.min(delay, 2147483000));
    return () => clearTimeout(id);
  }, [statuses]);

  // Erinnerungen neu planen, wenn sich Aufgaben oder der heutige Stand ändern.
  const permissionAsked = useRef(false);
  const todayLog = data.log[todayKey];
  useEffect(() => {
    if (!isLoaded) return undefined;
    const handle = setTimeout(async () => {
      if (!permissionAsked.current && data.tasks.length) {
        permissionAsked.current = true;
        await ensureNotificationPermission(d.channelName);
      }
      const ts = Date.now();
      const running = data.tasks
        .map((task) => {
          const entry = getEntry(data.log, dayKey(ts), task.id);
          const p = computeProgress(task, entry, ts, { vocabToday });
          if (!p.endsAt) return null;
          // Startpunkt für den Fortschrittsbalken der Live Activity.
          const start =
            task.goal.mode === 'until' ? entry.startedAt || entry.sessionStart : p.endsAt - p.target;
          return { task, endsAt: p.endsAt, ends: p.endsAt, start };
        })
        .filter(Boolean);
      syncDailyNotifications({ tasks: data.tasks, log: data.log, now: ts, d, openToday: openCount, timerEnds: running });
      // iPhone: Live Activity für laufende Timer.
      syncTimerActivities(running, d);
    }, 800);
    return () => clearTimeout(handle);
    // `now` bewusst nicht als Abhängigkeit – nur echte Änderungen planen neu.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isLoaded, data.tasks, todayLog, todayKey, d, openCount, vocabToday]);

  // iPhone-Widget: zuerst im Widget Abgehaktes übernehmen, dann neuen Stand senden.
  const dataRef = useRef(data);
  dataRef.current = data;

  // Gibt true zurück, wenn sich durch das Widget etwas geändert hat.
  const applyWidgetChanges = useCallback(
    (changes) => {
      const current = dataRef.current;
      const relevant = changes.filter((c) => {
        const task = current.tasks.find((x) => x.id === c.taskId);
        if (!task || !c.day) return false;
        const entry = getEntry(current.log, dayKey(c.day), c.taskId);
        if (task.goal?.type === 'check' && 'chk' in c) return !!entry.checked !== !!c.chk;
        if (task.goal?.type === 'count' && 'cnt' in c) return (entry.count || 0) !== c.cnt;
        return false;
      });
      if (!relevant.length) return false;
      mutate((prev) => {
        const log = { ...prev.log };
        relevant.forEach((c) => {
          const key = dayKey(c.day);
          const day = { ...(log[key] || {}) };
          const entry = { ...(day[c.taskId] || {}) };
          if ('chk' in c) entry.checked = !!c.chk;
          if ('cnt' in c) entry.count = Math.max(0, c.cnt);
          day[c.taskId] = entry;
          log[key] = day;
        });
        return { ...prev, log };
      });
      setNow(Date.now());
      return true;
    },
    [mutate]
  );

  useEffect(() => {
    if (!isLoaded) return undefined;
    const handle = setTimeout(() => {
      const ts = Date.now();
      syncHomeWidget(
        {
          tasks: data.tasks,
          log: data.log,
          now: ts,
          d,
          vocabToday,
          perfectStreak: computePerfectStreak(data.tasks, data.log, ts),
        },
        applyWidgetChanges
      );
    }, 600);
    return () => clearTimeout(handle);
  }, [isLoaded, data, todayKey, d, vocabToday, widgetPoke, applyWidgetChanges]);

  // ---- Aktionen ----

  const addTask = useCallback(
    (task) => {
      const full = { id: makeId(), createdAt: Date.now(), ...task };
      mutate((prev) => ({ ...prev, tasks: [...prev.tasks, full] }));
      return full.id;
    },
    [mutate]
  );

  const addFromTemplate = useCallback(
    (tpl) => {
      const task = taskFromTemplate(tpl);
      mutate((prev) => ({ ...prev, tasks: [...prev.tasks, task] }));
      return task.id;
    },
    [mutate]
  );

  const updateTask = useCallback(
    (id, patch) => mutate((prev) => ({ ...prev, tasks: prev.tasks.map((x) => (x.id === id ? { ...x, ...patch } : x)) })),
    [mutate]
  );

  const deleteTask = useCallback(
    (id) => mutate((prev) => ({ ...prev, tasks: prev.tasks.filter((x) => x.id !== id) })),
    [mutate]
  );

  const moveTask = useCallback(
    (id, dir) =>
      mutate((prev) => {
        const idx = prev.tasks.findIndex((x) => x.id === id);
        const to = idx + dir;
        if (idx < 0 || to < 0 || to >= prev.tasks.length) return prev;
        const tasks = [...prev.tasks];
        [tasks[idx], tasks[to]] = [tasks[to], tasks[idx]];
        return { ...prev, tasks };
      }),
    [mutate]
  );

  const toggleCheck = useCallback(
    (id) => updateEntry(id, (e) => ({ ...e, checked: !e.checked })),
    [updateEntry]
  );

  const incrementCount = useCallback(
    (id, delta = 1) => updateEntry(id, (e) => ({ ...e, count: Math.max(0, (e.count || 0) + delta) })),
    [updateEntry]
  );

  const startSession = useCallback(
    (id) =>
      updateEntry(id, (e) => {
        if (e.sessionStart) return e;
        const ts = Date.now();
        return { ...e, sessionStart: ts, startedAt: e.startedAt || ts };
      }),
    [updateEntry]
  );

  const pauseSession = useCallback(
    (id) =>
      updateEntry(id, (e) => {
        if (!e.sessionStart) return e;
        return { ...e, elapsedMs: sessionElapsedMs(e, Date.now()), sessionStart: null };
      }),
    [updateEntry]
  );

  const resetToday = useCallback(
    (id) =>
      updateEntry(id, (e) => ({
        // Eingetragene Lern-Einträge bleiben erhalten, nur der Fortschritt wird zurückgesetzt.
        items: (e.items || []).map((it) => ({ ...it, known: false })),
      })),
    [updateEntry]
  );

  // Auswendig-Modus: Einträge hinzufügen / abhaken / entfernen.
  const addItems = useCallback(
    (id, texts) => {
      const clean = texts.map((x) => x.trim()).filter(Boolean);
      if (!clean.length) return;
      updateEntry(id, (e) => ({
        ...e,
        items: [...(e.items || []), ...clean.map((text) => ({ id: makeId(), text, known: false }))],
      }));
    },
    [updateEntry]
  );

  const setItemKnown = useCallback(
    (id, itemId, known) =>
      updateEntry(id, (e) => ({
        ...e,
        items: (e.items || []).map((it) => (it.id === itemId ? { ...it, known } : it)),
      })),
    [updateEntry]
  );

  const removeItem = useCallback(
    (id, itemId) => updateEntry(id, (e) => ({ ...e, items: (e.items || []).filter((it) => it.id !== itemId) })),
    [updateEntry]
  );

  // Was gestern nicht saß, kommt heute automatisch als Wiederholung wieder.
  const carryOverItems = useCallback(
    (id) =>
      mutate((prev) => {
        const key = dayKey(Date.now());
        const today = getEntry(prev.log, key, id);
        if (today.items || today.carried) return prev;
        let missed = [];
        for (let i = 1; i <= 7 && !missed.length; i++) {
          const past = getEntry(prev.log, dayKey(addDays(Date.now(), -i)), id);
          if (past.items) {
            missed = past.items.filter((it) => !it.known);
            break;
          }
        }
        const day = { ...(prev.log[key] || {}) };
        day[id] = {
          ...today,
          carried: true,
          items: missed.map((it) => ({ id: makeId(), text: it.text, known: false, review: true })),
        };
        return { ...prev, log: { ...prev.log, [key]: day } };
      }),
    [mutate]
  );

  const value = useMemo(
    () => ({
      isLoaded,
      now,
      tasks: data.tasks,
      log: data.log,
      statuses,
      openCount,
      activeCount,
      vocabToday,
      addTask,
      addFromTemplate,
      updateTask,
      deleteTask,
      moveTask,
      toggleCheck,
      incrementCount,
      startSession,
      pauseSession,
      resetToday,
      addItems,
      setItemKnown,
      removeItem,
      carryOverItems,
    }),
    [
      isLoaded,
      now,
      data,
      statuses,
      openCount,
      activeCount,
      vocabToday,
      addTask,
      addFromTemplate,
      updateTask,
      deleteTask,
      moveTask,
      toggleCheck,
      incrementCount,
      startSession,
      pauseSession,
      resetToday,
      addItems,
      setItemKnown,
      removeItem,
      carryOverItems,
    ]
  );

  return <DailyContext.Provider value={value}>{children}</DailyContext.Provider>;
}

export function useDaily() {
  const ctx = useContext(DailyContext);
  if (!ctx) {
    throw new Error('useDaily muss innerhalb von DailyProvider verwendet werden');
  }
  return ctx;
}
