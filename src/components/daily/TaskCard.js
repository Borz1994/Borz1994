import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { useDaily } from '../../context/DailyContext';
import { useLocale } from '../../context/LocaleContext';
import { useProgress } from '../../context/ProgressContext';
import { computeProgress, formatDuration } from '../../utils/daily';
import { openTaskLink } from '../../utils/openTaskLink';
import { colors, radius, spacing } from '../../theme/colors';
import ProgressBar from '../ProgressBar';
import Blink from './Blink';
import useTick from './useTick';
import { progressText, urgencyLabel, URGENCY_COLORS } from './statusText';

export default function TaskCard({ status, navigation }) {
  const { task, entry, urgency } = status;
  const { t } = useLocale();
  const d = t.daily;
  const { learned } = useProgress();
  const { toggleCheck, incrementCount, startSession, pauseSession, vocabToday } = useDaily();

  const running = status.progress.running;
  const liveNow = useTick(running);
  const progress = running ? computeProgress(task, entry, liveNow, { vocabToday }) : status.progress;
  const done = progress.done;
  const off = urgency === 'off';
  const blinking = urgency === 'due' || urgency === 'urgent';
  const goalType = task.goal?.type || 'check';

  const openDetail = () => navigation.navigate('TaskDetail', { taskId: task.id });
  const openLink = () => openTaskLink(task, { navigation, learned, d });

  const startTimer = () => {
    startSession(task.id);
    if (task.link) openLink();
  };

  function renderAction() {
    if (off && !done) return null;
    if (goalType === 'check') {
      return (
        <Pressable
          onPress={() => toggleCheck(task.id)}
          hitSlop={8}
          style={({ pressed }) => [
            styles.checkCircle,
            { borderColor: done ? colors.success : task.color },
            done && { backgroundColor: colors.success },
            pressed && styles.pressed,
          ]}
        >
          <Text style={[styles.checkMark, { color: done ? colors.white : task.color }]}>✓</Text>
        </Pressable>
      );
    }
    if (done) {
      return (
        <View style={[styles.doneBadge]}>
          <Text style={styles.doneBadgeText}>✓</Text>
        </View>
      );
    }
    if (goalType === 'timer') {
      return (
        <Pressable
          onPress={running ? () => pauseSession(task.id) : startTimer}
          style={({ pressed }) => [styles.actionBtn, { backgroundColor: task.color }, pressed && styles.pressed]}
        >
          <Text style={styles.actionText}>{running ? '⏸' : '▶'}</Text>
        </Pressable>
      );
    }
    if (goalType === 'count') {
      return (
        <Pressable
          onPress={() => incrementCount(task.id, 1)}
          style={({ pressed }) => [styles.actionBtn, { backgroundColor: task.color }, pressed && styles.pressed]}
        >
          <Text style={styles.actionText}>+1</Text>
        </Pressable>
      );
    }
    if (goalType === 'vocab') {
      return (
        <Pressable
          onPress={openLink}
          style={({ pressed }) => [styles.actionPill, { backgroundColor: task.color }, pressed && styles.pressed]}
        >
          <Text style={styles.actionPillText}>{d.learnNow}</Text>
        </Pressable>
      );
    }
    return (
      <Pressable
        onPress={openDetail}
        style={({ pressed }) => [styles.actionBtn, { backgroundColor: task.color }, pressed && styles.pressed]}
      >
        <Text style={styles.actionText}>→</Text>
      </Pressable>
    );
  }

  const showLinkChip = !!task.link && goalType !== 'timer' && goalType !== 'vocab' && !done && !off;

  return (
    <Blink active={blinking} fast={urgency === 'urgent'} color={urgency === 'urgent' ? colors.error : task.color} radius={radius.lg} style={styles.wrap}>
      <Pressable onPress={openDetail} style={({ pressed }) => [styles.card, (done || off) && styles.cardCalm, pressed && styles.pressed]}>
        <View style={[styles.emojiCircle, { backgroundColor: `${task.color}22` }]}>
          <Text style={styles.emoji}>{task.emoji}</Text>
        </View>

        <View style={styles.body}>
          <View style={styles.titleRow}>
            <Text style={[styles.title, done && styles.titleDone]} numberOfLines={1}>
              {task.title}
            </Text>
          </View>
          <Text style={[styles.urgency, { color: URGENCY_COLORS[urgency] }]}>{urgencyLabel(task, urgency, d)}</Text>
          <Text style={styles.progressLine} numberOfLines={1}>
            {running && goalType === 'timer' && task.goal.mode !== 'until'
              ? `⏳ ${formatDuration(progress.remainingMs)}`
              : progressText(task, progress, entry, d)}
          </Text>
          {goalType !== 'check' && !off ? (
            <View style={{ marginTop: 6 }}>
              <ProgressBar value={Math.round(progress.fraction * 100)} total={100} height={6} color={done ? colors.success : task.color} />
            </View>
          ) : null}
          {showLinkChip ? (
            <Pressable onPress={openLink} hitSlop={6} style={({ pressed }) => [styles.linkChip, pressed && styles.pressed]}>
              <Text style={[styles.linkChipText, { color: task.color }]}>{d.openApp}</Text>
            </Pressable>
          ) : null}
        </View>

        <View style={styles.action}>{renderAction()}</View>
      </Pressable>
    </Blink>
  );
}

const styles = StyleSheet.create({
  wrap: {
    marginBottom: spacing.sm + 4,
    borderRadius: radius.lg,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.md,
  },
  cardCalm: {
    opacity: 0.72,
  },
  pressed: { opacity: 0.8 },
  emojiCircle: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emoji: { fontSize: 24 },
  body: { flex: 1 },
  titleRow: { flexDirection: 'row', alignItems: 'center' },
  title: { fontSize: 16, fontWeight: '700', color: colors.text, flexShrink: 1 },
  titleDone: { textDecorationLine: 'line-through', color: colors.textMuted },
  urgency: { fontSize: 12, fontWeight: '700', marginTop: 2, textTransform: 'uppercase', letterSpacing: 0.4 },
  progressLine: { fontSize: 13, color: colors.textMuted, marginTop: 2 },
  linkChip: { alignSelf: 'flex-start', marginTop: 6 },
  linkChipText: { fontSize: 13, fontWeight: '700' },
  action: { alignItems: 'center', justifyContent: 'center', minWidth: 48 },
  checkCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    borderWidth: 2.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkMark: { fontSize: 22, fontWeight: '800' },
  doneBadge: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.success,
    alignItems: 'center',
    justifyContent: 'center',
  },
  doneBadgeText: { color: colors.white, fontSize: 22, fontWeight: '800' },
  actionBtn: {
    width: 48,
    height: 48,
    borderRadius: 24,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionText: { color: colors.white, fontSize: 18, fontWeight: '800' },
  actionPill: {
    paddingHorizontal: spacing.md,
    height: 40,
    borderRadius: radius.pill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionPillText: { color: colors.white, fontSize: 14, fontWeight: '700' },
});
