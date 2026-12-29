import React, { useCallback, useEffect, useRef, useState } from "react";
import { useNavigation, usePreventRemove } from "@react-navigation/native";
import type { NavigationAction } from "@react-navigation/native";

import UnsavedChangesModal from "../components/UnsavedChangesModal";
import { hapticError, hapticSuccess, hapticTick } from "../utils/haptics";

/** A returned string is an error message; null or undefined means the draft saved. */
export type SaveDraftOutcome = string | null | void;

type Options = {
  /** True while the form holds input the person has not saved or submitted. */
  dirty: boolean;
  /** Persists the draft without submitting. */
  onSaveDraft: () => Promise<SaveDraftOutcome> | SaveDraftOutcome;
  /** Clears any saved draft when the person chooses to discard. */
  onDiscard?: () => Promise<void> | void;
  title?: string;
  message?: string;
};

type Guard = {
  /** Call before leaving after a successful save or submit. */
  allowLeave: (leave: () => void) => void;
  /** Render this next to the screen content. */
  guard: React.ReactNode;
  /** True while a draft is being written, for disabling screen actions. */
  savingDraft: boolean;
};

/**
 * Blocks every way off a screen while `dirty` is true: the custom back button,
 * the Android hardware back button, the iOS swipe back gesture, and any
 * navigation action that would remove the route. The person can save a draft
 * without submitting, discard their input, or stay.
 */
export default function useUnsavedChangesGuard({
  dirty,
  onSaveDraft,
  onDiscard,
  title = "Unsaved changes",
  message = "You have changes that are not saved yet. Save a draft to keep them for later, discard them, or stay on this screen.",
}: Options): Guard {
  const navigation = useNavigation();
  const [visible, setVisible] = useState(false);
  const [savingDraft, setSavingDraft] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [allowed, setAllowed] = useState(false);
  const pendingAction = useRef<NavigationAction | null>(null);
  const leaveCallback = useRef<(() => void) | null>(null);

  usePreventRemove(dirty && !allowed, ({ data }) => {
    pendingAction.current = data.action;
    setError(null);
    setVisible(true);
  });

  // Runs only after `allowed` has rendered, so the guard is already off and the
  // navigation action cannot be caught by `usePreventRemove` a second time.
  useEffect(() => {
    if (!allowed) {
      return;
    }

    const leave = leaveCallback.current;
    const action = pendingAction.current;

    leaveCallback.current = null;
    pendingAction.current = null;

    if (leave) {
      leave();
    } else if (action) {
      navigation.dispatch(action);
    }
  }, [allowed, navigation]);

  const leaveWith = useCallback((leave: () => void) => {
    leaveCallback.current = leave;
    setAllowed(true);
  }, []);

  const stay = useCallback(() => {
    if (savingDraft) {
      return;
    }

    pendingAction.current = null;
    setError(null);
    setVisible(false);
  }, [savingDraft]);

  const discard = useCallback(async () => {
    if (savingDraft) {
      return;
    }

    void hapticTick();
    setSavingDraft(true);
    setError(null);

    try {
      await onDiscard?.();
    } catch {
      // A draft that cannot be cleared must not trap the person on the form.
    }

    const action = pendingAction.current;
    pendingAction.current = null;
    setSavingDraft(false);
    setVisible(false);
    leaveWith(() => {
      if (action) {
        navigation.dispatch(action);
      }
    });
  }, [leaveWith, navigation, onDiscard, savingDraft]);

  const saveDraft = useCallback(async () => {
    if (savingDraft) {
      return;
    }

    setSavingDraft(true);
    setError(null);

    try {
      const outcome = await onSaveDraft();

      if (typeof outcome === "string" && outcome.length > 0) {
        setError(outcome);
        void hapticError();
        return;
      }

      void hapticSuccess();
      const action = pendingAction.current;
      pendingAction.current = null;
      setVisible(false);
      leaveWith(() => {
        if (action) {
          navigation.dispatch(action);
        }
      });
    } catch {
      setError("Your draft could not be saved. Try again.");
      void hapticError();
    } finally {
      setSavingDraft(false);
    }
  }, [leaveWith, navigation, onSaveDraft, savingDraft]);

  const guard = (
    <UnsavedChangesModal
      visible={visible}
      title={title}
      message={message}
      saving={savingDraft}
      error={error}
      onSaveDraft={() => void saveDraft()}
      onDiscard={() => void discard()}
      onStay={stay}
    />
  );

  return { allowLeave: leaveWith, guard, savingDraft };
}
