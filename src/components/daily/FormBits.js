import React from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { minutesToTime, timeToMinutes } from '../../utils/daily';
import { colors, radius, spacing } from '../../theme/colors';

export function Label({ children, hint }) {
  return (
    <View style={styles.labelWrap}>
      <Text style={styles.label}>{children}</Text>
      {hint ? <Text style={styles.hint}>{hint}</Text> : null}
    </View>
  );
}

function StepBtn({ label, onPress }) {
  return (
    <Pressable onPress={onPress} hitSlop={4} style={({ pressed }) => [styles.stepBtn, pressed && { opacity: 0.6 }]}>
      <Text style={styles.stepBtnText}>{label}</Text>
    </Pressable>
  );
}

// Zahl mit −/+ Knöpfen. `big` = zusätzlicher großer Schritt (z. B. ±10).
export function Stepper({ value, onChange, min = 1, max = 9999, step = 1, big, suffix }) {
  const set = (v) => onChange(Math.min(max, Math.max(min, v)));
  return (
    <View style={styles.stepRow}>
      {big ? <StepBtn label={`−${big}`} onPress={() => set(value - big)} /> : null}
      <StepBtn label={`−${step}`} onPress={() => set(value - step)} />
      <Text style={styles.stepValue}>
        {value}
        {suffix ? <Text style={styles.stepSuffix}> {suffix}</Text> : null}
      </Text>
      <StepBtn label={`+${step}`} onPress={() => set(value + step)} />
      {big ? <StepBtn label={`+${big}`} onPress={() => set(value + big)} /> : null}
    </View>
  );
}

// Uhrzeit "HH:MM" in 15-Minuten- und Stunden-Schritten.
export function TimeStepper({ value, onChange }) {
  const shift = (delta) => onChange(minutesToTime(timeToMinutes(value) + delta));
  return (
    <View style={styles.stepRow}>
      <StepBtn label="−1h" onPress={() => shift(-60)} />
      <StepBtn label="−15" onPress={() => shift(-15)} />
      <Text style={styles.stepValue}>{value}</Text>
      <StepBtn label="+15" onPress={() => shift(15)} />
      <StepBtn label="+1h" onPress={() => shift(60)} />
    </View>
  );
}

export function Segmented({ options, value, onChange, color = colors.primary }) {
  return (
    <View style={styles.segWrap}>
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <Pressable
            key={opt.value}
            onPress={() => onChange(opt.value)}
            style={[styles.seg, active && { backgroundColor: color, borderColor: color }]}
          >
            <Text style={[styles.segText, active && { color: colors.white }]}>{opt.label}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  labelWrap: { marginTop: spacing.lg, marginBottom: spacing.sm },
  label: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  hint: { fontSize: 13, color: colors.textMuted, marginTop: 4, lineHeight: 18 },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap' },
  stepBtn: {
    minWidth: 44,
    height: 40,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBtnText: { fontSize: 14, fontWeight: '700', color: colors.text },
  stepValue: { fontSize: 22, fontWeight: '800', color: colors.text, minWidth: 72, textAlign: 'center' },
  stepSuffix: { fontSize: 14, fontWeight: '600', color: colors.textMuted },
  segWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  seg: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  segText: { fontSize: 14, fontWeight: '700', color: colors.text },
});
