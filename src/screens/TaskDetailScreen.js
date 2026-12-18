import React, { useEffect, useLayoutEffect, useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useDaily } from '../context/DailyContext';
import { useLocale } from '../context/LocaleContext';
import { useProgress } from '../context/ProgressContext';
import { computeHistory, computeProgress, computeStreak, formatDuration } from '../utils/daily';
import { openTaskLink } from '../utils/openTaskLink';
import Blink from '../components/daily/Blink';
import useTick from '../components/daily/useTick';
import { progressText, urgencyLabel, URGENCY_COLORS } from '../components/daily/statusText';
import PrimaryButton from '../components/PrimaryButton';
import ProgressBar from '../components/ProgressBar';
import { colors, radius, spacing } from '../theme/colors';

export default function TaskDetailScreen({ navigation, route }) {
  const { t } = useLocale();
  const d = t.daily;
  const { learned } = useProgress();
  const daily = useDaily();
  const { statuses, log, now, vocabToday } = daily;
  const status = statuses.find((s) => s.task.id === route.params?.taskId);
  const task = status?.task;

  useLayoutEffect(() => {
    if (!task) return;
    navigation.setOptions({
      title: `${task.emoji} ${task.title}`,
      headerRight: () => (
        <Pressable onPress={() => navigation.navigate('TaskEdit', { taskId: task.id })} hitSlop={8}>
          <Text style={{ color: colors.primary, fontSize: 16, fontWeight: '600' }}>{d.edit}</Text>
        </Pressable>
      ),
    });
  }, [navigation, task, d]);

  // Auswendig-Aufgaben: Nicht gekonnte Einträge von gestern übernehmen.
  const { carryOverItems } = daily;
  const isMemorize = task?.goal?.type === 'memorize';
  useEffect(() => {
    if (isMemorize) carryOverItems(task.id);
  }, [isMemorize, task?.id, carryOverItems]);

  const history = useMemo(() => (task ? computeHistory(task, log, now) : []), [task, log, now]);
  const streak = useMemo(() => (task ? computeStreak(task, log, now) : 0), [task, log, now]);

  const running = !!status?.progress.running;
  const liveNow = useTick(running);

  if (!task) return <View style={styles.safe} />;

  const { entry, urgency } = status;
  const progress = running ? computeProgress(task, entry, liveNow, { vocabToday }) : status.progress;
  const goal = task.goal || { type: 'check' };
  const blinking = urgency === 'due' || urgency === 'urgent';
  const openLink = () => openTaskLink(task, { navigation, learned, d });

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView style={styles.safe} contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <Blink active={blinking} fast={urgency === 'urgent'} color={urgency === 'urgent' ? colors.error : task.color} radius={radius.lg}>
          <View style={[styles.hero, { backgroundColor: task.color }]}>
            <Text style={styles.heroEmoji}>{task.emoji}</Text>
            <Text style={styles.heroUrgency}>{urgencyLabel(task, urgency, d)}</Text>
            {goal.type === 'timer' && running && goal.mode !== 'until' ? (
              <Text style={styles.heroBig}>{formatDuration(progress.remainingMs)}</Text>
            ) : null}
            <Text style={styles.heroText}>{progressText(task, progress, entry, d)}</Text>
            {goal.type !== 'check' ? (
              <View style={{ marginTop: spacing.sm, width: '100%' }}>
                <ProgressBar value={Math.round(progress.fraction * 100)} total={100} height={8} color={colors.white} />
              </View>
            ) : null}
            {streak > 0 ? <Text style={styles.heroStreak}>{d.streak(streak)}</Text> : null}
          </View>
        </Blink>

        <View style={styles.actions}>
          {goal.type === 'check' ? (
            <PrimaryButton
              title={progress.done ? d.uncheck : d.checkNow}
              variant={progress.done ? 'outline' : 'primary'}
              onPress={() => daily.toggleCheck(task.id)}
              style={!progress.done ? { backgroundColor: task.color } : null}
            />
          ) : null}

          {goal.type === 'timer' && !progress.done ? (
            running ? (
              <PrimaryButton title={d.pause} variant="outline" onPress={() => daily.pauseSession(task.id)} />
            ) : (
              <PrimaryButton
                title={progress.started ? d.resume : task.link ? d.startAndOpen : d.startTimer}
                onPress={() => {
                  daily.startSession(task.id);
                  if (task.link) openLink();
                }}
                style={{ backgroundColor: task.color }}
              />
            )
          ) : null}

          {goal.type === 'count' ? (
            <View style={styles.counterRow}>
              <CounterBtn label={d.minus} onPress={() => daily.incrementCount(task.id, -1)} />
              <Text style={[styles.counterValue, { color: task.color }]}>{progress.value}</Text>
              <CounterBtn label={d.plus} color={task.color} onPress={() => daily.incrementCount(task.id, 1)} />
              {progress.target >= 20 ? (
                <CounterBtn label={d.plusMany(10)} color={task.color} onPress={() => daily.incrementCount(task.id, 10)} />
              ) : null}
            </View>
          ) : null}

          {goal.type === 'vocab' ? (
            <PrimaryButton title={d.learnNow} onPress={openLink} style={{ backgroundColor: task.color }} />
          ) : null}

          {task.link && goal.type !== 'vocab' && !(goal.type === 'timer' && !progress.done && !running) ? (
            <PrimaryButton title={d.openApp} variant="outline" onPress={openLink} style={{ marginTop: spacing.sm }} />
          ) : null}
        </View>

        {isMemorize ? <MemorizeSection task={task} entry={entry} progress={progress} d={d} daily={daily} /> : null}

        <Text style={styles.sectionLabel}>{d.history}</Text>
        <View style={styles.historyRow}>
          {history.map((h) => (
            <View key={h.key} style={styles.historyCell}>
              <View
                style={[
                  styles.historyDot,
                  h.state === 'done' && { backgroundColor: task.color },
                  h.state === 'missed' && styles.historyMissed,
                  h.state === 'today' && { borderColor: task.color, borderWidth: 2 },
                  h.state === 'off' && styles.historyOff,
                ]}
              />
              <Text style={styles.historyDay}>{d.weekdays[new Date(h.ts).getDay()].slice(0, 2)}</Text>
            </View>
          ))}
        </View>

        <View style={styles.footerRow}>
          <PrimaryButton title={d.moveUp} variant="ghost" onPress={() => daily.moveTask(task.id, -1)} style={styles.footerBtn} />
          <PrimaryButton title={d.moveDown} variant="ghost" onPress={() => daily.moveTask(task.id, 1)} style={styles.footerBtn} />
        </View>
        <PrimaryButton title={d.resetToday} variant="ghost" onPress={() => daily.resetToday(task.id)} />
        <Text style={[styles.urgencyNote, { color: URGENCY_COLORS[urgency] }]}>
          {d.fieldReminder}: {task.reminder}
          {task.days?.length && task.days.length < 7 ? ` · ${task.days.map((x) => d.weekdays[x]).join(' ')}` : ''}
        </Text>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function CounterBtn({ label, onPress, color }) {
  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [
        styles.counterBtn,
        color ? { backgroundColor: color, borderColor: color } : null,
        pressed && { opacity: 0.7 },
      ]}
    >
      <Text style={[styles.counterBtnText, color ? { color: colors.white } : null]}>{label}</Text>
    </Pressable>
  );
}

// Eintragen + Selbst-Abfrage (z. B. die heutigen Quran-Wörter oder Verse).
function MemorizeSection({ task, entry, progress, d, daily }) {
  const [draft, setDraft] = useState('');
  const [quiz, setQuiz] = useState(false);
  const [revealed, setRevealed] = useState({});
  const items = entry.items || [];
  const target = task.goal?.target || 1;

  const add = () => {
    daily.addItems(task.id, draft.split('\n'));
    setDraft('');
  };

  const startQuiz = () => {
    setRevealed({});
    setQuiz((q) => !q);
  };

  const mark = (item, known) => {
    daily.setItemKnown(task.id, item.id, known);
    if (quiz && !known) setRevealed((r) => ({ ...r, [item.id]: false }));
  };

  return (
    <View style={styles.memoBox}>
      <View style={styles.memoHeader}>
        <Text style={styles.memoTitle}>{d.todayItems}</Text>
        {items.length ? (
          <Pressable onPress={startQuiz} style={[styles.quizToggle, { borderColor: task.color }, quiz && { backgroundColor: task.color }]}>
            <Text style={[styles.quizToggleText, { color: quiz ? colors.white : task.color }]}>{quiz ? d.quizModeOff : d.quizMode}</Text>
          </Pressable>
        ) : null}
      </View>
      {quiz ? <Text style={styles.memoHint}>{d.quizHint}</Text> : null}
      {items.length < target ? <Text style={styles.memoHint}>{d.itemsNeeded(target)}</Text> : null}

      {!items.length ? <Text style={styles.memoEmpty}>{d.noItems}</Text> : null}

      {items.map((item, idx) => {
        const hidden = quiz && !revealed[item.id] && !item.known;
        return (
          <View key={item.id} style={[styles.itemRow, item.known && styles.itemKnown]}>
            <Text style={styles.itemIdx}>{idx + 1}</Text>
            <Pressable
              style={{ flex: 1 }}
              disabled={!hidden}
              onPress={() => setRevealed((r) => ({ ...r, [item.id]: true }))}
            >
              {hidden ? (
                <Text style={styles.itemHidden}>
                  {item.text.slice(0, 1)} • • •  <Text style={styles.itemHiddenHint}>{d.tapToReveal}</Text>
                </Text>
              ) : (
                <Text style={[styles.itemText, item.known && styles.itemTextKnown]}>{item.text}</Text>
              )}
              {item.review ? <Text style={[styles.reviewTag, { color: task.color }]}>↻ {d.reviewTag}</Text> : null}
            </Pressable>
            {!hidden ? (
              item.known ? (
                <Pressable onPress={() => mark(item, false)} hitSlop={6} style={styles.itemBtnGhost}>
                  <Text style={styles.itemBtnGhostText}>{d.again}</Text>
                </Pressable>
              ) : (
                <Pressable onPress={() => mark(item, true)} hitSlop={6} style={[styles.itemBtn, { backgroundColor: task.color }]}>
                  <Text style={styles.itemBtnText}>{d.know}</Text>
                </Pressable>
              )
            ) : null}
            {!quiz ? (
              <Pressable onPress={() => daily.removeItem(task.id, item.id)} hitSlop={8} style={styles.itemRemove}>
                <Text style={styles.itemRemoveText}>×</Text>
              </Pressable>
            ) : null}
          </View>
        );
      })}

      {!quiz ? (
        <View style={styles.addRow}>
          <TextInput
            value={draft}
            onChangeText={setDraft}
            placeholder={d.addItemPlaceholder}
            placeholderTextColor={colors.textMuted}
            multiline
            style={styles.addInput}
          />
          <PrimaryButton title={d.add} onPress={add} disabled={!draft.trim()} style={{ backgroundColor: task.color, marginTop: spacing.sm }} />
        </View>
      ) : null}

      {progress.done ? <Text style={[styles.memoDone, { color: colors.success }]}>✓ {d.doneLabel}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  container: { padding: spacing.lg, paddingBottom: spacing.xl * 2 },
  hero: { borderRadius: radius.lg, padding: spacing.lg, alignItems: 'center' },
  heroEmoji: { fontSize: 48 },
  heroUrgency: {
    color: colors.white,
    fontSize: 13,
    fontWeight: '800',
    textTransform: 'uppercase',
    letterSpacing: 0.6,
    marginTop: spacing.xs,
    opacity: 0.9,
  },
  heroBig: { color: colors.white, fontSize: 48, fontWeight: '900', marginTop: spacing.xs, fontVariant: ['tabular-nums'] },
  heroText: { color: colors.white, fontSize: 17, fontWeight: '700', marginTop: spacing.xs, textAlign: 'center' },
  heroStreak: { color: colors.white, fontSize: 14, fontWeight: '700', marginTop: spacing.sm },
  actions: { marginTop: spacing.lg },
  counterRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: spacing.md },
  counterBtn: {
    minWidth: 64,
    height: 56,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
  },
  counterBtnText: { fontSize: 20, fontWeight: '800', color: colors.text },
  counterValue: { fontSize: 40, fontWeight: '900', minWidth: 70, textAlign: 'center' },
  memoBox: {
    marginTop: spacing.lg,
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
  },
  memoHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  memoTitle: { fontSize: 17, fontWeight: '800', color: colors.text, flex: 1 },
  memoHint: { fontSize: 13, color: colors.textMuted, marginTop: spacing.xs, lineHeight: 18 },
  memoEmpty: { fontSize: 14, color: colors.textMuted, marginTop: spacing.md, fontStyle: 'italic' },
  memoDone: { fontSize: 15, fontWeight: '800', marginTop: spacing.md, textAlign: 'center' },
  quizToggle: { borderWidth: 1.5, borderRadius: radius.pill, paddingHorizontal: spacing.md, paddingVertical: 6 },
  quizToggleText: { fontSize: 13, fontWeight: '700' },
  itemRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm + 2,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  itemKnown: { opacity: 0.6 },
  itemIdx: { width: 22, fontSize: 13, fontWeight: '700', color: colors.textMuted, textAlign: 'center' },
  itemText: { fontSize: 18, color: colors.text, lineHeight: 26 },
  itemTextKnown: { textDecorationLine: 'line-through' },
  itemHidden: { fontSize: 18, color: colors.text, fontWeight: '700' },
  itemHiddenHint: { fontSize: 12, fontWeight: '500', color: colors.textMuted },
  reviewTag: { fontSize: 11, fontWeight: '700', marginTop: 2 },
  itemBtn: { borderRadius: radius.pill, paddingHorizontal: spacing.md, paddingVertical: 8 },
  itemBtnText: { color: colors.white, fontSize: 13, fontWeight: '800' },
  itemBtnGhost: { paddingHorizontal: spacing.sm, paddingVertical: 8 },
  itemBtnGhostText: { color: colors.textMuted, fontSize: 13, fontWeight: '700' },
  itemRemove: { paddingHorizontal: 4 },
  itemRemoveText: { fontSize: 22, color: colors.textMuted },
  addRow: { marginTop: spacing.md },
  addInput: {
    minHeight: 72,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: spacing.md,
    fontSize: 16,
    color: colors.text,
    textAlignVertical: 'top',
    backgroundColor: colors.bg,
  },
  sectionLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginTop: spacing.xl,
    marginBottom: spacing.sm,
  },
  historyRow: { flexDirection: 'row', justifyContent: 'space-between' },
  historyCell: { alignItems: 'center', gap: 4 },
  historyDot: { width: 16, height: 16, borderRadius: 8, backgroundColor: colors.border },
  historyMissed: { backgroundColor: '#F1C9BE' },
  historyOff: { backgroundColor: 'transparent', borderWidth: 1, borderColor: colors.border, borderStyle: 'dashed' },
  historyDay: { fontSize: 9, color: colors.textMuted },
  footerRow: { flexDirection: 'row', marginTop: spacing.lg },
  footerBtn: { flex: 1 },
  urgencyNote: { textAlign: 'center', fontSize: 12, marginTop: spacing.sm },
});
