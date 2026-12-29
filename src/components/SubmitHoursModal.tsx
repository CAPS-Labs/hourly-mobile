import React, { useEffect, useRef, useState } from "react";
import { KeyboardAvoidingView, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { useReducedMotion } from "react-native-reanimated";

import GlowInput from "./GlowInput";
import KeyboardDismissBar from "./KeyboardDismissBar";
import MorphButton from "./MorphButton";
import SheetModal from "./SheetModal";
import SquishyPressable from "./SquishyPressable";
import UnsavedChangesModal from "./UnsavedChangesModal";
import { useToast } from "./Toast";
import { Colors } from "../constants/colors";
import { KEYBOARD_EXTRA_INSET } from "../constants/keyboard";
import { useAppState } from "../context/AppStateContext";
import { draftRepository } from "../data/draftRepository";
import useScrollToFocusedInput from "../hooks/useScrollToFocusedInput";
import { hapticError, hapticSuccess } from "../utils/haptics";
import { memberProjects } from "../domain/access";

/** The selector row for work that never became a posted project. */
const UNPOSTED_LABEL = "Unposted Project";

/** Brief green confirmation state shown on the Submit Hours button. */
const SUBMIT_SUCCESS_PALETTE = {
  idle: { background: Colors.success, border: Colors.success, text: Colors.background },
  active: { background: Colors.success, border: Colors.success, text: Colors.background },
};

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

type HoursDraft = {
  hoursInput: string;
  notesInput: string;
  selectedProjectId: number | null;
  unpostedSelected: boolean;
  projectNameInput: string;
};

const EMPTY_DRAFT: HoursDraft = {
  hoursInput: "",
  notesInput: "",
  selectedProjectId: null,
  unpostedSelected: false,
  projectNameInput: "",
};

/** Reads a saved hours draft, ignoring anything that is not a valid form. */
function parseHoursDraft(value: unknown): HoursDraft | null {
  if (!value || typeof value !== "object") {
    return null;
  }

  const draft = value as Partial<HoursDraft>;

  if (
    typeof draft.hoursInput !== "string" ||
    typeof draft.notesInput !== "string" ||
    typeof draft.projectNameInput !== "string" ||
    typeof draft.unpostedSelected !== "boolean" ||
    !(draft.selectedProjectId === null || Number.isInteger(draft.selectedProjectId)) ||
    draft.hoursInput.length > 12 ||
    draft.notesInput.length > 2000 ||
    draft.projectNameInput.length > 200
  ) {
    return null;
  }

  return {
    hoursInput: draft.hoursInput,
    notesInput: draft.notesInput,
    selectedProjectId: draft.selectedProjectId ?? null,
    unpostedSelected: draft.unpostedSelected,
    projectNameInput: draft.projectNameInput,
  };
}

/**
 * Full-screen form for logging hours against a service project. Resets its own
 * inputs on every dismissal so reopening always starts blank.
 */
export default function SubmitHoursModal({ visible, onClose, initial }: SubmitHoursModalProps) {
  const { organization, projects, projectMemberships, viewerId, submitHours } = useAppState();
  const { showToast } = useToast();
  const reduceMotion = useReducedMotion();
  const { scrollRef, handleInputFocus } = useScrollToFocusedInput();

  const [submitted, setSubmitted] = useState(false);
  const [popKey, setPopKey] = useState(0);
  const [hoursInput, setHoursInput] = useState("");
  const [notesInput, setNotesInput] = useState("");
  const [selectedProjectId, setSelectedProjectId] = useState<number | null>(null);
  const [pickerVisible, setPickerVisible] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [unpostedSelected, setUnpostedSelected] = useState(false);
  const [projectNameInput, setProjectNameInput] = useState("");
  const [baseline, setBaseline] = useState<HoursDraft>(EMPTY_DRAFT);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [draftError, setDraftError] = useState<string | null>(null);
  const openingRef = useRef(false);

  const draftKey = `hours:${viewerId}`;
  const initialKey = initial ? JSON.stringify(initial) : "";
  const dirty =
    hoursInput !== baseline.hoursInput ||
    notesInput !== baseline.notesInput ||
    selectedProjectId !== baseline.selectedProjectId ||
    unpostedSelected !== baseline.unpostedSelected ||
    projectNameInput !== baseline.projectNameInput;

  // Fill the form when it opens: a saved draft comes back first, otherwise the
  // caller's prefill or a blank form. The key covers a different event being
  // opened without the modal ever closing. Typing after it opens is never
  // overwritten.
  useEffect(() => {
    if (!visible) {
      openingRef.current = false;
      return;
    }

    let cancelled = false;
    const apply = (fields: HoursDraft) => {
      if (cancelled) {
        return;
      }

      // Start from a clean form each time the sheet opens. Keeping the old
      // values until now lets the closing sheet animate out without flashing
      // empty fields.
      setSubmitted(false);
      setHoursInput(fields.hoursInput);
      setNotesInput(fields.notesInput);
      setSelectedProjectId(fields.selectedProjectId);
      setUnpostedSelected(fields.unpostedSelected);
      setProjectNameInput(fields.projectNameInput);
      setBaseline(fields);
      setPickerVisible(false);
      setSubmitting(false);
      setSubmitError(null);
      setConfirmOpen(false);
      setDraftError(null);
    };

    const fallback = (): HoursDraft => {
      if (!initial) {
        return EMPTY_DRAFT;
      }

      const unposted = initial.projectId == null;
      return {
        hoursInput: initial.hours != null ? String(initial.hours) : "",
        notesInput: initial.notes ?? "",
        selectedProjectId: unposted ? null : initial.projectId ?? null,
        unpostedSelected: unposted,
        projectNameInput: initial.projectName ?? "",
      };
    };

    openingRef.current = true;
    draftRepository
      .load(draftKey, parseHoursDraft)
      .then((draft) => apply(draft ?? fallback()))
      .catch(() => apply(fallback()));

    return () => {
      cancelled = true;
    };
  }, [visible, initialKey, draftKey]);

  // Hold the green confirmation for a moment so it reads before the sheet
  // closes. Reduced motion closes at once.
  useEffect(() => {
    if (!submitted || !visible) {
      return;
    }

    const timer = setTimeout(() => {
      showToast("Hours submitted");
      onClose();
    }, 170);

    return () => clearTimeout(timer);
    // onClose is an inline callback from the parent; the timer should not be
    // restarted just because the parent rendered again.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [submitted, visible, showToast]);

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
    setBaseline(EMPTY_DRAFT);
    setConfirmOpen(false);
    setSavingDraft(false);
    setDraftError(null);
  };

  const finishClose = () => {
    reset();
    onClose();
  };

  const requestClose = () => {
    if (submitting) {
      return;
    }

    if (!dirty || openingRef.current) {
      finishClose();
      return;
    }

    setDraftError(null);
    setConfirmOpen(true);
  };

  const saveDraft = async () => {
    if (savingDraft) {
      return;
    }

    setSavingDraft(true);
    setDraftError(null);

    try {
      await draftRepository.save(draftKey, {
        hoursInput,
        notesInput,
        selectedProjectId,
        unpostedSelected,
        projectNameInput,
      });
      void hapticSuccess();
      showToast("Draft saved");
      finishClose();
    } catch {
      setDraftError("Your draft could not be saved. Try again.");
      setSavingDraft(false);
    }
  };

  const discard = async () => {
    if (savingDraft) {
      return;
    }

    setSavingDraft(true);
    try {
      await draftRepository.clear(draftKey);
    } catch {
      // A draft that cannot be cleared must not trap the person in the form.
    }
    finishClose();
  };

  const handleSubmit = async () => {
    if (!canSubmit || submitting || submitted) {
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
      void hapticError();
      setSubmitting(false);
      setSubmitError(message);
      return;
    }

    void draftRepository.clear(draftKey).catch(() => undefined);
    setBaseline({ hoursInput, notesInput, selectedProjectId, unpostedSelected, projectNameInput });
    void hapticSuccess();

    if (reduceMotion) {
      showToast("Hours submitted");
      finishClose();
      return;
    }

    setSubmitted(true);
    setPopKey((key) => key + 1);
  };

  return (
    <>
    <SheetModal
      visible={visible}
      transparent={false}
      onRequestClose={requestClose}
      sheetStyle={styles.Screen}
    >
      <KeyboardAvoidingView
        style={styles.Screen}
        behavior="padding"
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
        <GlowInput
          value={hoursInput}
          onChangeText={setHoursInput}
          onFocus={handleInputFocus}
          placeholder="Number of hours"
          placeholderTextColor={Colors.textMuted}
          keyboardAppearance="dark"
          keyboardType="numeric"
          style={styles.FieldInput}
        />

        <Text style={styles.FieldLabel}>Project</Text>
        <SquishyPressable
          onPress={() => setPickerVisible(true)}
          accessibilityRole="button"
          accessibilityLabel="Choose a project"
          style={styles.SelectInput}
          pressedScale={0.98}
        >
          <Text style={selectorLabel ? styles.SelectValue : styles.SelectPlaceholder}>
            {selectorLabel ?? "Choose a project"}
          </Text>
        </SquishyPressable>

        {unpostedSelected && (
          <>
            <Text style={styles.FieldLabel}>Project name</Text>
            <GlowInput
              value={projectNameInput}
              onChangeText={setProjectNameInput}
              onFocus={handleInputFocus}
              placeholder="e.g. Shelter bake sale"
              placeholderTextColor={Colors.textMuted}
              keyboardAppearance="dark"
              autoCapitalize="words"
              autoCorrect={false}
              accessibilityLabel="Enter project name"
              style={styles.FieldInput}
            />
          </>
        )}

        <Text style={styles.FieldLabel}>{unpostedSelected ? "Notes (required)" : "Notes"}</Text>
        <GlowInput
          value={notesInput}
          onChangeText={setNotesInput}
          onFocus={handleInputFocus}
          placeholder={
            unpostedSelected ? "What the work was" : "Anything worth recording (optional)"
          }
          placeholderTextColor={Colors.textMuted}
          keyboardAppearance="dark"
          style={[styles.FieldInput, styles.NotesInput]}
        />

        {!!submitError && <Text style={styles.ErrorText}>{submitError}</Text>}

        <MorphButton
          disabled={!canSubmit || submitting || submitted}
          onPress={handleSubmit}
          label={submitted ? "Hours logged!" : submitting ? "Submitting…" : "Submit Hours"}
          accessibilityRole="button"
          accessibilityLabel="Submit hours"
          style={[
            styles.Button,
            styles.ButtonPrimary,
            (!canSubmit || submitting) && styles.ButtonDisabled,
          ]}
          textStyle={styles.ButtonText}
          palette={submitted ? SUBMIT_SUCCESS_PALETTE : undefined}
          popKey={popKey}
          morphWidth={false}
        />

        <SquishyPressable
          onPress={requestClose}
          accessibilityRole="button"
          accessibilityLabel="Cancel and close the hours form"
          style={[styles.Button, styles.ButtonGhost]}
        >
          <Text style={styles.ButtonGhostText}>Cancel</Text>
        </SquishyPressable>
        </ScrollView>
        <KeyboardDismissBar />
      </KeyboardAvoidingView>

      <SheetModal
        visible={pickerVisible}
        onRequestClose={() => setPickerVisible(false)}
        containerStyle={styles.PickerBackdrop}
        sheetStyle={styles.PickerSheet}
      >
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

            <SquishyPressable
              onPress={() => setPickerVisible(false)}
              accessibilityRole="button"
              accessibilityLabel="Close the project picker"
              style={styles.PickerCancel}
            >
              <Text style={styles.PickerCancelText}>Cancel</Text>
            </SquishyPressable>
      </SheetModal>
    </SheetModal>

    <UnsavedChangesModal
      visible={confirmOpen}
      title="Unsaved hours entry"
      message="This hours entry is not submitted yet. Save a draft to keep it for later, discard it, or stay."
      saving={savingDraft}
      error={draftError}
      onSaveDraft={() => void saveDraft()}
      onDiscard={() => void discard()}
      onStay={() => {
        if (!savingDraft) {
          setConfirmOpen(false);
          setDraftError(null);
        }
      }}
    />
    </>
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
    borderColor: Colors.borderFaint,
    marginBottom: 20,
  },
  NotesInput: {
    marginBottom: 26,
  },
  ErrorText: {
    color: Colors.danger,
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
    borderColor: Colors.borderFaint,
    marginBottom: 20,
  },
  SelectValue: {
    color: Colors.text,
    fontSize: 15,
  },
  SelectPlaceholder: {
    color: Colors.textMuted,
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
    shadowColor: Colors.shadow,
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
    borderColor: Colors.border,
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
    backgroundColor: Colors.backdrop,
  },
  PickerSheet: {
    backgroundColor: Colors.surfaceRaised,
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
    color: Colors.success,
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
    backgroundColor: Colors.buttonNeutral,
  },
  PickerCancelText: {
    color: Colors.text,
    textAlign: "center",
    fontWeight: "600",
  },
});
