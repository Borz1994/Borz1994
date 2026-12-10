import React, { useEffect, useRef, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  ScrollView,
  SafeAreaView,
  KeyboardAvoidingView,
  Platform,
  Alert,
  Linking,
} from 'react-native';
import PrimaryButton from '../components/PrimaryButton';
import { useLocale } from '../context/LocaleContext';
import { loadNote, saveNote, pinNote, unpinNote, updateNoteWidget } from '../utils/stickyNote';
import { colors, radius, spacing } from '../theme/colors';

const IS_IOS = Platform.OS === 'ios';
const NOTE_YELLOW = '#FFF4A8';
const NOTE_YELLOW_DARK = '#E9D96A';

export default function NoteScreen() {
  const { t } = useLocale();
  const [text, setText] = useState('');
  const [pinned, setPinned] = useState(false);
  const [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false);
  const saveTimer = useRef(null);

  useEffect(() => {
    loadNote().then((note) => {
      setText(note.text);
      setPinned(note.pinned);
      setLoaded(true);
    });
  }, []);

  // Automatisch speichern; ist die Notiz angeheftet, wird sie im Handy mit aktualisiert.
  useEffect(() => {
    if (!loaded) return;
    clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(() => {
      // iOS-Widget zeigt immer den aktuellen Text (auch ohne Anheften).
      updateNoteWidget(text, t.noteNotificationTitle, t.noteWidgetEmpty);
      if (pinned && !text.trim()) {
        // Leere Notiz: vom Handy lösen statt einen leeren Zettel zu zeigen.
        unpinNote();
        setPinned(false);
        saveNote({ text, pinned: false }).catch(() => {});
        return;
      }
      saveNote({ text, pinned }).catch(() => {});
      if (pinned) {
        pinNote(text, t.noteNotificationTitle).catch(() => {});
      }
    }, 600);
    return () => clearTimeout(saveTimer.current);
  }, [text, pinned, loaded, t]);

  async function handlePin() {
    if (!text.trim()) {
      Alert.alert(t.noteEmptyTitle, t.noteEmptyMessage);
      return;
    }
    setBusy(true);
    try {
      const ok = await pinNote(text, t.noteNotificationTitle);
      if (ok) {
        setPinned(true);
      } else {
        Alert.alert(t.notePermissionTitle, t.notePermissionMessage, [
          { text: t.back, style: 'cancel' },
          { text: t.noteOpenSettings, onPress: () => Linking.openSettings() },
        ]);
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleUnpin() {
    setBusy(true);
    try {
      await unpinNote();
      setPinned(false);
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView style={styles.safe}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView contentContainerStyle={styles.container} keyboardShouldPersistTaps="handled">
          <Text style={styles.title}>{t.noteTitle}</Text>
          <Text style={styles.subtitle}>{IS_IOS ? t.noteSubtitleIos : t.noteSubtitle}</Text>

          <View style={styles.paper}>
            <View style={styles.tape} />
            <TextInput
              style={styles.input}
              value={text}
              onChangeText={setText}
              placeholder={t.notePlaceholder}
              placeholderTextColor="#9A9060"
              multiline
              textAlignVertical="top"
              editable={loaded}
            />
          </View>

          <View style={[styles.status, pinned ? styles.statusOn : styles.statusOff]}>
            <Text style={styles.statusText}>{pinned ? (IS_IOS ? t.notePinnedStatusIos : t.notePinnedStatus) : t.noteUnpinnedStatus}</Text>
          </View>

          {pinned ? (
            <PrimaryButton title={t.noteUnpin} variant="outline" onPress={handleUnpin} loading={busy} />
          ) : (
            <PrimaryButton title={t.notePin} onPress={handlePin} loading={busy} disabled={!loaded} />
          )}

          <Text style={styles.hint}>{IS_IOS ? t.noteHintIos : t.noteHint}</Text>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  container: { padding: spacing.lg, paddingBottom: spacing.xl * 2 },
  title: { fontSize: 24, fontWeight: '700', color: colors.text },
  subtitle: { fontSize: 14, color: colors.textMuted, marginTop: 4, marginBottom: spacing.lg },
  paper: {
    backgroundColor: NOTE_YELLOW,
    borderRadius: radius.sm,
    borderBottomWidth: 4,
    borderBottomColor: NOTE_YELLOW_DARK,
    paddingTop: spacing.lg,
    paddingHorizontal: spacing.md,
    paddingBottom: spacing.md,
    minHeight: 240,
    marginBottom: spacing.md,
    transform: [{ rotate: '-0.6deg' }],
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  tape: {
    position: 'absolute',
    top: -10,
    alignSelf: 'center',
    width: 80,
    height: 22,
    backgroundColor: 'rgba(255,255,255,0.6)',
    borderRadius: 3,
  },
  input: {
    flex: 1,
    minHeight: 200,
    fontSize: 18,
    lineHeight: 26,
    color: '#3A3520',
  },
  status: {
    borderRadius: radius.md,
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    marginBottom: spacing.md,
  },
  statusOn: { backgroundColor: '#DDEFE3' },
  statusOff: { backgroundColor: colors.border },
  statusText: { fontSize: 13, color: colors.text, textAlign: 'center' },
  hint: { fontSize: 12, color: colors.textMuted, marginTop: spacing.md, textAlign: 'center' },
});
