import React, { useLayoutEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useDaily } from '../context/DailyContext';
import { useLocale } from '../context/LocaleContext';
import { ALL_DAYS, APP_SHORTCUTS, DEFAULT_REMINDER, TASK_COLORS, TASK_EMOJIS } from '../utils/daily';
import { INTERNAL_VOCAB, normalizeLink } from '../utils/openTaskLink';
import { Label, Segmented, Stepper, TimeStepper } from '../components/daily/FormBits';
import PrimaryButton from '../components/PrimaryButton';
import { colors, radius, spacing } from '../theme/colors';

const DEFAULT_GOALS = {
  check: { type: 'check' },
  timer: { type: 'timer', mode: 'duration', minutes: 20, until: '21:00' },
  count: { type: 'count', target: 10, unit: '' },
  memorize: { type: 'memorize', target: 5 },
  vocab: { type: 'vocab', target: 10 },
};

export default function TaskEditScreen({ navigation, route }) {
  const { t } = useLocale();
  const d = t.daily;
  const { tasks, addTask, updateTask, deleteTask } = useDaily();
  const existing = tasks.find((x) => x.id === route.params?.taskId);

  const [title, setTitle] = useState(existing?.title || '');
  const [emoji, setEmoji] = useState(existing?.emoji || TASK_EMOJIS[0]);
  const [color, setColor] = useState(existing?.color || TASK_COLORS[0]);
  const [link, setLink] = useState(existing?.link || '');
  const [goal, setGoal] = useState({ ...DEFAULT_GOALS[existing?.goal?.type || 'check'], ...(existing?.goal || {}) });
  const [reminder, setReminder] = useState(existing?.reminder || DEFAULT_REMINDER);
  const [days, setDays] = useState(existing?.days?.length ? existing.days : [...ALL_DAYS]);

  useLayoutEffect(() => {
    navigation.setOptions({ title: existing ? d.editTitle : d.newTitle });
  }, [navigation, existing, d]);

  const patchGoal = (patch) => setGoal((g) => ({ ...g, ...patch }));
  const changeGoalType = (type) => setGoal((g) => ({ ...DEFAULT_GOALS[type], ...(g.type === type ? g : {}), type }));

  const toggleDay = (day) =>
    setDays((prev) => {
      if (prev.includes(day)) return prev.length > 1 ? prev.filter((x) => x !== day) : prev;
      return [...prev, day];
    });

  function save() {
    const name = title.trim();
    if (!name) {
      // eslint-disable-next-line no-alert
      if (Platform.OS === 'web') window.alert(d.nameRequired);
      else Alert.alert(d.nameRequired);
      return;
    }
    const task = {
      title: name,
      emoji,
      color,
      link: normalizeLink(link),
      goal: cleanGoal(goal),
      reminder,
      days: ALL_DAYS.filter((x) => days.includes(x)),
    };
    if (existing) updateTask(existing.id, task);
    else addTask(task);
    navigation.goBack();
  }

  function confirmDelete() {
    const run = () => {
      deleteTask(existing.id);
      navigation.navigate('Tabs', { screen: 'Heute' });
    };
    if (Platform.OS === 'web') {
      // Alert mit Buttons gibt es im Web nicht.
      // eslint-disable-next-line no-alert
      if (window.confirm(d.deleteConfirm(existing.title))) run();
      return;
    }
    Alert.alert(d.deleteConfirmTitle, d.deleteConfirm(existing.title), [
      { text: d.cancel, style: 'cancel' },
      { text: d.delete, style: 'destructive', onPress: run },
    ]);
  }

  const goalHints = {
    check: d.goalCheckHint,
    timer: d.goalTimerHint,
    count: d.goalCountHint,
    memorize: d.goalMemorizeHint,
    vocab: d.goalVocabHint,
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView style={styles.safe} contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
        <View style={[styles.preview, { borderColor: color }]}>
          <View style={[styles.previewEmoji, { backgroundColor: `${color}22` }]}>
            <Text style={{ fontSize: 26 }}>{emoji}</Text>
          </View>
          <TextInput
            value={title}
            onChangeText={setTitle}
            placeholder={d.namePlaceholder}
            placeholderTextColor={colors.textMuted}
            style={styles.titleInput}
            maxLength={40}
          />
        </View>

        <Label>{d.fieldIcon}</Label>
        <View style={styles.wrapRow}>
          {TASK_EMOJIS.map((e) => (
            <Pressable key={e} onPress={() => setEmoji(e)} style={[styles.emojiOpt, e === emoji && { borderColor: color, backgroundColor: `${color}22` }]}>
              <Text style={{ fontSize: 22 }}>{e}</Text>
            </Pressable>
          ))}
        </View>

        <Label>{d.fieldColor}</Label>
        <View style={styles.wrapRow}>
          {TASK_COLORS.map((c) => (
            <Pressable key={c} onPress={() => setColor(c)} style={[styles.colorOpt, { backgroundColor: c }, c === color && styles.colorActive]} />
          ))}
        </View>

        <Label hint={d.linkHint}>{d.fieldLink}</Label>
        <View style={styles.wrapRow}>
          <Pressable onPress={() => setLink('')} style={[styles.appChip, !link && styles.appChipActive]}>
            <Text style={[styles.appChipText, !link && styles.appChipTextActive]}>{d.linkNone}</Text>
          </Pressable>
          <Pressable onPress={() => setLink(INTERNAL_VOCAB)} style={[styles.appChip, link === INTERNAL_VOCAB && styles.appChipActive]}>
            <Text style={[styles.appChipText, link === INTERNAL_VOCAB && styles.appChipTextActive]}>{d.linkThisApp}</Text>
          </Pressable>
          {APP_SHORTCUTS.map((app) => (
            <Pressable key={app.url} onPress={() => setLink(app.url)} style={[styles.appChip, link === app.url && styles.appChipActive]}>
              <Text style={[styles.appChipText, link === app.url && styles.appChipTextActive]}>{app.label}</Text>
            </Pressable>
          ))}
        </View>
        <TextInput
          value={link === INTERNAL_VOCAB ? '' : link}
          onChangeText={setLink}
          placeholder={link === INTERNAL_VOCAB ? d.linkThisApp : d.linkPlaceholder}
          placeholderTextColor={colors.textMuted}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          style={[styles.input, { marginTop: spacing.sm }]}
        />

        <Label hint={goalHints[goal.type]}>{d.fieldGoal}</Label>
        <Segmented
          color={color}
          value={goal.type}
          onChange={changeGoalType}
          options={[
            { value: 'check', label: d.goalCheck },
            { value: 'timer', label: d.goalTimer },
            { value: 'count', label: d.goalCount },
            { value: 'memorize', label: d.goalMemorize },
            { value: 'vocab', label: d.goalVocab },
          ]}
        />

        {goal.type === 'timer' ? (
          <View style={styles.goalBox}>
            <Segmented
              color={color}
              value={goal.mode}
              onChange={(mode) => patchGoal({ mode })}
              options={[
                { value: 'duration', label: d.timerModeDuration },
                { value: 'until', label: d.timerModeUntil },
              ]}
            />
            {goal.mode === 'until' ? (
              <>
                <Label>{d.untilTime}</Label>
                <TimeStepper value={goal.until} onChange={(until) => patchGoal({ until })} />
              </>
            ) : (
              <>
                <Label>{d.minutes}</Label>
                <Stepper value={goal.minutes} onChange={(minutes) => patchGoal({ minutes })} min={1} max={600} step={5} big={30} suffix="min" />
              </>
            )}
          </View>
        ) : null}

        {goal.type === 'count' ? (
          <View style={styles.goalBox}>
            <Label>{d.target}</Label>
            <Stepper value={goal.target} onChange={(target) => patchGoal({ target })} min={1} max={10000} step={1} big={10} />
            <Label>{d.unit}</Label>
            <TextInput
              value={goal.unit}
              onChangeText={(unit) => patchGoal({ unit })}
              placeholder={d.unitPlaceholder}
              placeholderTextColor={colors.textMuted}
              style={styles.input}
              maxLength={16}
            />
          </View>
        ) : null}

        {goal.type === 'memorize' || goal.type === 'vocab' ? (
          <View style={styles.goalBox}>
            <Label>{goal.type === 'memorize' ? d.memorizeTarget : d.target}</Label>
            <Stepper value={goal.target} onChange={(target) => patchGoal({ target })} min={1} max={500} step={1} big={5} />
          </View>
        ) : null}

        <Label hint={d.reminderHint}>{d.fieldReminder}</Label>
        <TimeStepper value={reminder} onChange={setReminder} />

        <Label>{d.fieldDays}</Label>
        <View style={styles.wrapRow}>
          {ALL_DAYS.map((day) => {
            const on = days.includes(day);
            return (
              <Pressable key={day} onPress={() => toggleDay(day)} style={[styles.dayOpt, on && { backgroundColor: color, borderColor: color }]}>
                <Text style={[styles.dayText, on && { color: colors.white }]}>{d.weekdays[day]}</Text>
              </Pressable>
            );
          })}
        </View>

        <PrimaryButton title={d.save} onPress={save} style={{ marginTop: spacing.xl, backgroundColor: color }} />
        {existing ? (
          <PrimaryButton title={d.delete} variant="ghost" onPress={confirmDelete} style={{ marginTop: spacing.sm }} />
        ) : null}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function cleanGoal(goal) {
  switch (goal.type) {
    case 'timer':
      return goal.mode === 'until'
        ? { type: 'timer', mode: 'until', until: goal.until, minutes: goal.minutes }
        : { type: 'timer', mode: 'duration', minutes: goal.minutes, until: goal.until };
    case 'count':
      return { type: 'count', target: goal.target, unit: (goal.unit || '').trim() };
    case 'memorize':
      return { type: 'memorize', target: goal.target };
    case 'vocab':
      return { type: 'vocab', target: goal.target };
    default:
      return { type: 'check' };
  }
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  container: { padding: spacing.lg, paddingBottom: spacing.xl * 2 },
  preview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 2,
    padding: spacing.md,
  },
  previewEmoji: { width: 52, height: 52, borderRadius: 26, alignItems: 'center', justifyContent: 'center' },
  titleInput: { flex: 1, fontSize: 20, fontWeight: '700', color: colors.text, paddingVertical: spacing.sm },
  wrapRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  emojiOpt: {
    width: 46,
    height: 46,
    borderRadius: radius.sm,
    borderWidth: 2,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.card,
  },
  colorOpt: { width: 36, height: 36, borderRadius: 18 },
  colorActive: { borderWidth: 3, borderColor: colors.text },
  appChip: {
    borderWidth: 1.5,
    borderColor: colors.border,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    backgroundColor: colors.card,
  },
  appChipActive: { backgroundColor: colors.text, borderColor: colors.text },
  appChipText: { fontSize: 13, fontWeight: '600', color: colors.text },
  appChipTextActive: { color: colors.white },
  input: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    fontSize: 15,
    color: colors.text,
  },
  goalBox: {
    marginTop: spacing.md,
    padding: spacing.md,
    backgroundColor: colors.card,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  dayOpt: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dayText: { fontSize: 13, fontWeight: '700', color: colors.text },
});
