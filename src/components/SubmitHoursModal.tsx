import React, { useEffect, useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";

import KeyboardDismissBar from "./KeyboardDismissBar";
import { useToast } from "./Toast";
import { Colors } from "../constants/colors";
import { KEYBOARD_EXTRA_INSET } from "../constants/keyboard";
import { useAppState } from "../context/AppStateContext";
import useScrollToFocusedInput from "../hooks/useScrollToFocusedInput";
import { memberProjects } from "../domain/access";

/** The selector row for work that never became a posted project. */
const UNPOSTED_LABEL = "Unposted Project";

/** What a caller such as a past event can fill in before the form opens. */
type HourPrefill = {
  hours?: number;
  projectId?: number | null;
  projectName?: string;
  notes?: string;
};

type SubmitHoursModalProps = {
  visible: boolean;
  onClose: () => void;
  initial?: HourPrefill;
};

/**
 * Full-screen form for logging hours against a service project. Resets its own
 * inputs on every dismissal so reopening always starts blank.
 */
export default function SubmitHoursModal({ visible, onClose, initial }: SubmitHoursModalProps) {
  const { organization, projects, projectMemberships, submitHours } = useAppState();
  const { showToast } = useToast();
  const { scrollRef, handleInputFocus } = useScrollToFocusedInput();

  const [hoursInput, setHoursInput] = useState("");
  const [notesInput, setNotesInput] = useState("");
  const [selectedProjectId, setSelectedProjectId] = useState<number | null>(null);
  const [pickerVisible, setPickerVisible] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [unpostedSelected, setUnpostedSelected] = useState(false);
  const [projectNameInput, setProjectNameInput] = useState("");

  // Prefill only when the form opens, so it never overwrites what the person
  // is typing afterwards. The key covers the case of a different event being
  // opened without the modal ever closing.
  const initialKey = initial ? JSON.stringify(initial) : "";

  useEffect(() => {
    if (!visible || !initial) {
      return;
    }

    const unposted = initial.projectId == null;
    setHoursInput(initial.hours != null ? String(initial.hours) : "");
    setNotesInput(initial.notes ?? "");
    setUnpostedSelected(unposted);
    setSelectedProjectId(unposted ? null : initial.projectId ?? null);
    setProjectNameInput(initial.projectName ?? "");
    setPickerVisible(false);
    setSubmitting(false);
    setSubmitError(null);
  }, [visible, initialKey]);

  // Only projects this member actually serves in can receive hours: open ones
  // plus the restricted ones they have been approved for.
  const options = memberProjects(projects, projectMemberships);
  const selectedProject = unpostedSelected
    ? null
    : options.find((project) => project.id === selectedProjectId) ?? null;
  const selectorLabel = unpostedSelected ? UNPOSTED_LABEL : selectedProject?.name;

  const hours = Number(hoursInput);
  const notes = notesInput.trim();
  const typedProjectName = projectNameInput.trim();
  // An unposted project has no record to point at, so the typed name and the
  // notes are what identify the work afterwards.
  const canSubmit =
    Number.isFinite(hours) &&
    hours > 0 &&
    (unpostedSelected
      ? typedProjectName.length > 0 && notes.length > 0
      : selectedProject !== null);

  const reset = () => {
    setHoursInput("");
    setNotesInput("");
    setSelectedProjectId(null);
    setPickerVisible(false);
    setSubmitting(false);
    setSubmitError(null);
    setUnpostedSelected(false);
    setProjectNameInput("");
  };

  const close = () => {
    reset();
    onClose();
  };

  const handleSubmit = async () => {
    if (!canSubmit || submitting) {
      return;
    }

    setSubmitting(true);
    setSubmitError(null);

    const message = await submitHours({
      hours,
      projectId: unpostedSelected ? null : selectedProject?.id ?? null,
      projectName: unpostedSelected ? typedProjectName : "",
      notes,
    });

    if (message) {
      // Keep the form filled in so the person can retry what they typed.
      setSubmitting(false);
      setSubmitError(message);
      return;
    }

    showToast("Hours submitted");
    close();
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent={false}
      onRequestClose={close}
    >
      <KeyboardAvoidingView
        style={styles.Screen}
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        keyboardVerticalOffset={KEYBOARD_EXTRA_INSET}
      >
        <ScrollView
          ref={scrollRef}
          contentContainerStyle={styles.Content}
          keyboardDismissMode="on-drag"
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
        <Text style={styles.Title}>Submit Hours</Text>
        <Text style={styles.Subtitle}>
          Log time served with {organization.name}.
        </Text>

        <Text style={styles.FieldLabel}>Hours Served</Text>
        <TextInput
          value={hoursInput}
          onChangeText={setHoursInput}
          onFocus={handleInputFocus}
          placeholder="Number of hours"
          placeholderTextColor="#777"
          keyboardAppearance="dark"
          keyboardType="numeric"
          style={styles.FieldInput}
        />

        <Text style={styles.FieldLabel}>Project</Text>
        <Pressable
          onPress={() => setPickerVisible(true)}
          style={({ pressed }) => [styles.SelectInput, pressed && { opacity: 0.8 }]}
        >
          <Text style={selectorLabel ? styles.SelectValue : styles.SelectPlaceholder}>
            {selectorLabel ?? "Choose a project"}
          </Text>
        </Pressable>

        {unpostedSelected && (
          <>
            <Text style={styles.FieldLabel}>Project name</Text>
            <TextInput
              value={projectNameInput}
              onChangeText={setProjectNameInput}
              onFocus={handleInputFocus}
              placeholder="e.g. Shelter bake sale"
              placeholderTextColor="#777"
              keyboardAppearance="dark"
              autoCapitalize="words"
              autoCorrect={false}
              accessibilityLabel="Enter project name"
              style={styles.FieldInput}
            />
          </>
        )}

        <Text style={styles.FieldLabel}>{unpostedSelected ? "Notes (required)" : "Notes"}</Text>
        <TextInput
          value={notesInput}
          onChangeText={setNotesInput}
          onFocus={handleInputFocus}
          placeholder={
            unpostedSelected ? "What the work was" : "Anything worth recording (optional)"
          }
          placeholderTextColor="#777"
          keyboardAppearance="dark"
          style={[styles.FieldInput, styles.NotesInput]}
        />

        {!!submitError && <Text style={styles.ErrorText}>{submitError}</Text>}

        <Pressable
          disabled={!canSubmit || submitting}
          onPress={handleSubmit}
          style={({ pressed }) => [
            styles.Button,
            styles.ButtonPrimary,
            (!canSubmit || submitting) && styles.ButtonDisabled,
            pressed && { opacity: 0.8 },
          ]}
        >
          <Text style={styles.ButtonText}>{submitting ? "Submitting…" : "Submit Hours"}</Text>
        </Pressable>

        <Pressable
          onPress={close}
          style={({ pressed }) => [
            styles.Button,
            styles.ButtonGhost,
            pressed && { opacity: 0.8 },
          ]}
        >
          <Text style={styles.ButtonGhostText}>Cancel</Text>
        </Pressable>
        </ScrollView>
        <KeyboardDismissBar />
      </KeyboardAvoidingView>

      <Modal
        visible={pickerVisible}
        transparent={true}
        animationType="slide"
        onRequestClose={() => setPickerVisible(false)}
      >
        <View style={styles.PickerBackdrop}>
          <View style={styles.PickerSheet}>
            <Text style={styles.PickerTitle}>Select a Project</Text>

            {options.length === 0 ? (
              <Text style={styles.PickerEmpty}>
                You are not in any projects yet. Ask an admin to add you to one.
              </Text>
            ) : (
              <ScrollView style={styles.PickerList} showsVerticalScrollIndicator={false}>
                {options.map((project) => (
                  <Pressable
                    key={project.id}
                    onPress={() => {
                      setSelectedProjectId(project.id);
                      setUnpostedSelected(false);
                      setPickerVisible(false);
                    }}
                    style={({ pressed }) => (pressed ? { opacity: 0.7 } : undefined)}
                  >
                    <Text
                      style={[
                        styles.PickerOption,
                        selectedProjectId === project.id && styles.PickerOptionSelected,
                      ]}
                    >
                      {project.name}
                    </Text>
                  </Pressable>
                ))}
              </ScrollView>
            )}

            <Pressable
              onPress={() => {
                setUnpostedSelected(true);
                setSelectedProjectId(null);
                setPickerVisible(false);
              }}
              style={({ pressed }) => (pressed ? { opacity: 0.7 } : undefined)}
            >
              <Text
                style={[styles.PickerOption, unpostedSelected && styles.PickerOptionSelected]}
              >
                {UNPOSTED_LABEL}
              </Text>
            </Pressable>

            <Pressable
              onPress={() => setPickerVisible(false)}
              style={({ pressed }) => [
                styles.PickerCancel,
                pressed && { opacity: 0.8 },
              ]}
            >
              <Text style={styles.PickerCancelText}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </Modal>
  );
}

const styles = StyleSheet.create({
  Screen: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  Content: {
    flexGrow: 1,
    padding: 20,
    paddingTop: 60,
  },
  Title: {
    color: Colors.text,
    fontSize: 28,
    fontWeight: "700",
    letterSpacing: -0.5,
  },
  Subtitle: {
    color: Colors.secondaryText,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 8,
    marginBottom: 26,
  },
  FieldLabel: {
    color: Colors.secondaryText,
    fontSize: 12,
    fontWeight: "600",
    letterSpacing: 0.6,
    textTransform: "uppercase",
    marginBottom: 8,
  },
  FieldInput: {
    backgroundColor: Colors.card,
    color: Colors.text,
    fontSize: 15,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.06)",
    marginBottom: 20,
  },
  NotesInput: {
    marginBottom: 26,
  },
  ErrorText: {
    color: "#F0B4B4",
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 16,
  },
  SelectInput: {
    backgroundColor: Colors.card,
    paddingHorizontal: 16,
    paddingVertical: 16,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.06)",
    marginBottom: 20,
  },
  SelectValue: {
    color: Colors.text,
    fontSize: 15,
  },
  SelectPlaceholder: {
    color: "#777",
    fontSize: 15,
  },
  Button: {
    paddingVertical: 16,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  ButtonPrimary: {
    backgroundColor: Colors.primary,
    shadowColor: "#000",
    shadowOpacity: 0.25,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 3,
  },
  ButtonDisabled: {
    opacity: 0.4,
    shadowOpacity: 0,
    elevation: 0,
  },
  ButtonText: {
    color: Colors.text,
    fontSize: 16,
    fontWeight: "600",
    letterSpacing: 0.3,
  },
  ButtonGhost: {
    marginTop: 12,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.14)",
  },
  ButtonGhostText: {
    color: Colors.secondaryText,
    fontSize: 16,
    fontWeight: "600",
    letterSpacing: 0.3,
  },
  PickerBackdrop: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(0, 0, 0, 0.6)",
  },
  PickerSheet: {
    backgroundColor: "#1F1F1F",
    padding: 20,
    paddingBottom: 32,
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    // Keep the sheet on screen so long project lists scroll instead of
    // pushing the Cancel button off the bottom edge.
    maxHeight: "75%",
  },
  PickerList: {
    flexGrow: 0,
    flexShrink: 1,
  },
  PickerTitle: {
    color: Colors.text,
    fontSize: 20,
    fontWeight: "600",
    marginBottom: 12,
  },
  PickerOption: {
    color: Colors.text,
    fontSize: 16,
    paddingVertical: 14,
  },
  PickerOptionSelected: {
    // Lighter tint of Colors.primary so the selected row stays readable on the dark sheet.
    color: "#8FD08A",
    fontWeight: "600",
  },
  PickerEmpty: {
    color: Colors.secondaryText,
    fontSize: 14,
    lineHeight: 20,
    paddingBottom: 8,
  },
  PickerCancel: {
    marginTop: 12,
    padding: 14,
    borderRadius: 999,
    backgroundColor: "#333",
  },
  PickerCancelText: {
    color: Colors.text,
    textAlign: "center",
    fontWeight: "600",
  },
});
