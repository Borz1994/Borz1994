import React, { useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useDaily } from '../context/DailyContext';
import { useLocale } from '../context/LocaleContext';
import { useProgress } from '../context/ProgressContext';
import { computePerfectStreak, computeProgress, formatDuration, getTemplates, timeToMinutes } from '../utils/daily';
import { openTaskLink } from '../utils/openTaskLink';
import Blink from '../components/daily/Blink';
import TaskCard from '../components/daily/TaskCard';
import useTick from '../components/daily/useTick';
import LanguageSwitch from '../components/LanguageSwitch';
import PrimaryButton from '../components/PrimaryButton';
import ProgressBar from '../components/ProgressBar';
import { colors, radius, spacing } from '../theme/colors';

const ORDER = { urgent: 0, due: 1, waiting: 2, done: 3, off: 4 };

export default function TodayScreen({ navigation }) {
  const { t, locale } = useLocale();
  const d = t.daily;
  const { learned } = useProgress();
  const { isLoaded, statuses, openCount, activeCount, tasks, log, now, addFromTemplate, vocabToday } = useDaily();

  const sorted = useMemo(
    () => [...statuses].sort((a, b) => ORDER[a.urgency] - ORDER[b.urgency]),
    [statuses]
  );

  const doneCount = activeCount - openCount;
  const anyUrgent = statuses.some((s) => s.urgency === 'urgent');
  const anyDue = anyUrgent || statuses.some((s) => s.urgency === 'due');
  const perfectStreak = useMemo(() => computePerfectStreak(tasks, log, now), [tasks, log, now]);
  const openEmojis = statuses.filter((s) => s.active && !s.progress.done).map((s) => s.task.emoji);
  const firstWaiting = statuses
    .filter((s) => s.urgency === 'waiting')
    .sort((a, b) => timeToMinutes(a.task.reminder) - timeToMinutes(b.task.reminder))[0];

  // Laufender Timer, obwohl man gerade hier statt in der App ist → "Zu früh zurück!"
  const runningStatus = statuses.find((s) => s.progress.running && !s.progress.done);
  const liveNow = useTick(!!runningStatus);
  const runningProgress = runningStatus
    ? computeProgress(runningStatus.task, runningStatus.entry, liveNow, { vocabToday })
    : null;

  const usedTemplates = new Set(tasks.map((x) => x.template).filter(Boolean));
  const templates = getTemplates(d).filter((tpl) => !usedTemplates.has(tpl.key));

  const intlLocale = locale === 'ru' ? 'ru-RU' : 'de-DE';
  const rawDate = new Date(now).toLocaleDateString(intlLocale, { weekday: 'long', day: 'numeric', month: 'long' });
  const dateLabel = rawDate.charAt(0).toUpperCase() + rawDate.slice(1);

  let heroTitle;
  let heroBody;
  if (!activeCount) {
    heroTitle = d.widgetNothing;
    heroBody = '';
  } else if (openCount === 0) {
    heroTitle = d.widgetAllDone;
    heroBody = d.widgetAllDoneBody;
  } else if (!anyDue && firstWaiting) {
    heroTitle = d.widgetWaiting;
    heroBody = d.widgetWaitingBody(firstWaiting.task.reminder);
  } else {
    heroTitle = d.widgetOpen(openCount);
    heroBody = openEmojis.join('  ');
  }

  return (
    <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.headerRow}>
          <View style={{ flex: 1 }}>
            <Text style={styles.date}>{dateLabel}</Text>
            <Text style={styles.title}>{d.title}</Text>
          </View>
          <LanguageSwitch />
        </View>

        {/* Das "Widget": blinkt, solange heute noch etwas offen und fällig ist. */}
        <Blink active={anyDue && openCount > 0} fast={anyUrgent} color={anyUrgent ? '#FF6B4A' : '#FFB070'} radius={radius.lg} style={styles.heroWrap}>
          <View style={[styles.hero, openCount === 0 && activeCount > 0 && styles.heroDone]}>
            <View style={styles.heroTop}>
              <Text style={styles.heroTitle}>{heroTitle}</Text>
              {activeCount ? (
                <Text style={styles.heroCount}>
                  {doneCount}/{activeCount}
                </Text>
              ) : null}
            </View>
            {heroBody ? <Text style={styles.heroBody}>{heroBody}</Text> : null}
            {activeCount ? (
              <View style={{ marginTop: spacing.sm }}>
                <ProgressBar value={doneCount} total={activeCount} height={8} color={openCount === 0 ? '#7BE0A0' : '#FFB070'} />
              </View>
            ) : null}
            {perfectStreak > 0 ? <Text style={styles.heroStreak}>{d.perfectStreak(perfectStreak)}</Text> : null}
          </View>
        </Blink>

        {runningStatus && runningProgress ? (
          <View style={[styles.earlyBanner, { borderColor: runningStatus.task.color }]}>
            <Text style={styles.earlyTitle}>{d.earlyBackTitle}</Text>
            <Text style={styles.earlyBody}>
              {d.earlyBack(
                formatDuration(runningProgress.remainingMs),
                `${runningStatus.task.emoji} ${runningStatus.task.title}`
              )}
            </Text>
            {runningStatus.task.link ? (
              <PrimaryButton
                title={d.goBack}
                onPress={() => openTaskLink(runningStatus.task, { navigation, learned, d })}
                style={{ marginTop: spacing.sm, backgroundColor: runningStatus.task.color }}
              />
            ) : null}
          </View>
        ) : null}

        {isLoaded && !tasks.length ? (
          <View style={styles.empty}>
            <Text style={styles.emptyTitle}>{d.noTasksTitle}</Text>
            <Text style={styles.emptyBody}>{d.noTasksBody}</Text>
          </View>
        ) : null}

        {sorted.map((status) => (
          <TaskCard key={status.task.id} status={status} navigation={navigation} />
        ))}

        {templates.length ? (
          <View style={styles.quickWrap}>
            <Text style={styles.sectionLabel}>{d.quickAdd}</Text>
            <View style={styles.chips}>
              {templates.map((tpl) => (
                <Pressable
                  key={tpl.key}
                  onPress={() => addFromTemplate(tpl)}
                  style={({ pressed }) => [styles.chip, { borderColor: tpl.color }, pressed && { opacity: 0.7 }]}
                >
                  <Text style={styles.chipText}>
                    {tpl.emoji} {tpl.title}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
        ) : null}

        <PrimaryButton
          title={d.newTask}
          variant="outline"
          onPress={() => navigation.navigate('TaskEdit', {})}
          style={{ marginTop: spacing.md }}
        />
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  container: { padding: spacing.lg, paddingBottom: spacing.xl * 2 },
  headerRow: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: spacing.md },
  date: { fontSize: 14, color: colors.textMuted, fontWeight: '600' },
  title: { fontSize: 30, fontWeight: '800', color: colors.text },
  heroWrap: { marginBottom: spacing.lg, borderRadius: radius.lg },
  hero: {
    backgroundColor: '#22261F',
    borderRadius: radius.lg,
    padding: spacing.lg,
  },
  heroDone: { backgroundColor: colors.primaryDark },
  heroTop: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  heroTitle: { color: colors.white, fontSize: 22, fontWeight: '800', flex: 1 },
  heroCount: { color: '#FFB070', fontSize: 28, fontWeight: '900' },
  heroBody: { color: '#D9DCD2', fontSize: 15, marginTop: spacing.xs, lineHeight: 22 },
  heroStreak: { color: '#FFD2A8', fontSize: 13, fontWeight: '700', marginTop: spacing.sm },
  earlyBanner: {
    backgroundColor: '#FFF4EC',
    borderWidth: 2,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  earlyTitle: { fontSize: 16, fontWeight: '800', color: colors.text },
  earlyBody: { fontSize: 14, color: colors.text, marginTop: 4, lineHeight: 20 },
  empty: { alignItems: 'center', padding: spacing.lg },
  emptyTitle: { fontSize: 18, fontWeight: '700', color: colors.text },
  emptyBody: { fontSize: 14, color: colors.textMuted, textAlign: 'center', marginTop: spacing.xs, lineHeight: 20 },
  quickWrap: { marginTop: spacing.md },
  sectionLabel: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    marginBottom: spacing.sm,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  chip: {
    borderWidth: 1.5,
    borderRadius: radius.pill,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.card,
  },
  chipText: { fontSize: 14, fontWeight: '600', color: colors.text },
});
