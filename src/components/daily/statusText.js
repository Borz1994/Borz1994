import { formatDuration, minutesToTime, minutesOfDay } from '../../utils/daily';

// Eine Zeile, die beschreibt, wie weit die Aufgabe heute ist.
export function progressText(task, progress, entry, d) {
  const goal = task.goal || { type: 'check' };
  switch (goal.type) {
    case 'timer':
      if (goal.mode === 'until') {
        if (progress.done) return d.doneLabel;
        return progress.running ? d.canStopAt(goal.until) : d.stayUntil(goal.until);
      }
      if (progress.done) return `${d.doneLabel} · ${d.minutesShort(goal.minutes)}`;
      if (progress.started) return `${d.minutesShort(goal.minutes)} · ${d.remaining(formatDuration(progress.remainingMs))}`;
      return d.minutesGoal(goal.minutes);
    case 'count':
      return d.countProgress(progress.value, progress.target, goal.unit);
    case 'memorize':
      return d.memorizeProgress(progress.value, progress.target);
    case 'vocab':
      return d.vocabProgress(progress.value, progress.target);
    case 'check':
    default:
      if (progress.done && entry.doneAt) return d.doneAt(minutesToTime(minutesOfDay(entry.doneAt)));
      return progress.done ? d.doneLabel : d.tapToCheck;
  }
}

export function urgencyLabel(task, urgency, d) {
  switch (urgency) {
    case 'off':
      return d.notActiveToday;
    case 'waiting':
      return d.waitingUntil(task.reminder);
    case 'due':
      return d.dueNow;
    case 'urgent':
      return d.overdue;
    case 'done':
      return `✓ ${d.doneLabel}`;
    default:
      return '';
  }
}

export const URGENCY_COLORS = {
  off: '#9A9D94',
  waiting: '#6B6F66',
  due: '#D97B4F',
  urgent: '#C3573F',
  done: '#3C8A5B',
};
