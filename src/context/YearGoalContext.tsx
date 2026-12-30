import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import {
  defaultGoalSettings,
  yearGoalRepository,
} from "../data/yearGoalRepository";
import { isAdmin } from "../domain/access";
import {
  goalProgress,
  validateGoalInput,
  type GoalProgress,
} from "../domain/yearGoal";
import type { GoalPeriod, YearGoalSettings } from "../types/models";
import { useAppState } from "./AppStateContext";

/** The admin form's text fields, validated before anything is stored. */
export type GoalPeriodFormInput = {
  requiredHours: string;
  startDate: string;
  endDate: string;
};

type YearGoalValue = {
  /** False until the saved settings have been read from AsyncStorage. */
  hydrated: boolean;
  /** True when the saved settings could not be read, so nothing may be saved. */
  loadFailed: boolean;
  /** Reads the saved settings again after a failed load. */
  retryLoad: () => void;
  /** The period every member's requirement is measured against. */
  currentPeriod: GoalPeriod;
  /** Earlier periods, newest first. Editing the current period never changes these. */
  history: GoalPeriod[];
  /** Approved hours inside the current period against the requirement. */
  progressFor: (userId: string, now?: Date) => GoalProgress;
  /**
   * Saves an admin's edit to the current period. Resolves to a message when
   * validation or the store refused the change, and null on success.
   */
  saveCurrentPeriod: (input: GoalPeriodFormInput) => Promise<string | null>;
};

const YearGoalContext = createContext<YearGoalValue | null>(null);

function uniquePeriodId(startDate: string, otherIds: Set<string>): string {
  const base = `goal-${startDate}`;
  let id = base;
  let counter = 2;

  while (otherIds.has(id)) {
    id = `${base}-${counter}`;
    counter += 1;
  }

  return id;
}

export function YearGoalProvider({ children }: { children: React.ReactNode }) {
  const { viewerRole, hoursFor } = useAppState();
  const [settings, setSettings] = useState<YearGoalSettings>(() =>
    defaultGoalSettings()
  );
  const settingsRef = useRef(settings);
  const [hydrated, setHydrated] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  // Set when a save starts, so a load that finishes late cannot replace what
  // the admin just saved.
  const editedRef = useRef(false);
  // Identifies the newest load, so a stale one is ignored.
  const loadIdRef = useRef(0);

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  const loadSettings = useCallback(() => {
    const loadId = loadIdRef.current + 1;
    loadIdRef.current = loadId;
    setLoadFailed(false);

    yearGoalRepository
      .load()
      .then((stored) => {
        if (loadId !== loadIdRef.current || editedRef.current) {
          return;
        }

        settingsRef.current = stored;
        setSettings(stored);
        setHydrated(true);
      })
      .catch(() => {
        if (loadId !== loadIdRef.current || editedRef.current) {
          return;
        }

        // Without the stored settings the provider cannot know the history it
        // would overwrite, so it refuses to save until a load succeeds.
        setHydrated(false);
        setLoadFailed(true);
      });
  }, []);

  useEffect(() => {
    loadSettings();

    return () => {
      loadIdRef.current += 1;
    };
  }, [loadSettings]);

  const saveCurrentPeriod = useCallback(
    async (input: GoalPeriodFormInput): Promise<string | null> => {
      if (!isAdmin(viewerRole)) {
        return "Only organization admins can change the year goal.";
      }

      if (!hydrated) {
        return loadFailed
          ? "The year goal settings could not be loaded. Try again."
          : "The year goal settings are still loading. Try again in a moment.";
      }

      const error = validateGoalInput(input);

      if (error) {
        return error;
      }

      const startDate = input.startDate.trim();
      const endDate = input.endDate.trim();
      const requiredHours = Number(input.requiredHours.trim());
      const previous = settingsRef.current;
      const current = previous.current;
      const sameStart = current.startDate === startDate;

      const nextPeriod: GoalPeriod = {
        id: sameStart
          ? current.id
          : uniquePeriodId(
              startDate,
              new Set([
                current.id,
                ...previous.history.map((period) => period.id),
              ])
            ),
        startDate,
        endDate,
        requiredHours,
      };

      // A new start date begins a new period. The old current period moves to
      // history exactly as it was, so past settings are never rewritten.
      const history = sameStart
        ? previous.history
        : [
            current,
            ...previous.history.filter((period) => period.id !== current.id),
          ].sort((a, b) => b.startDate.localeCompare(a.startDate));

      const next: YearGoalSettings = { current: nextPeriod, history };

      editedRef.current = true;

      try {
        await yearGoalRepository.save(next);
      } catch {
        return "The year goal could not be saved. Try again.";
      }

      settingsRef.current = next;
      setSettings(next);
      return null;
    },
    [hydrated, loadFailed, viewerRole]
  );

  const progressFor = useCallback(
    (userId: string, now: Date = new Date()) =>
      goalProgress(hoursFor(userId), userId, settings.current, now),
    [hoursFor, settings.current]
  );

  const value = useMemo<YearGoalValue>(
    () => ({
      hydrated,
      loadFailed,
      retryLoad: loadSettings,
      currentPeriod: settings.current,
      history: settings.history,
      progressFor,
      saveCurrentPeriod,
    }),
    [
      hydrated,
      loadFailed,
      loadSettings,
      progressFor,
      saveCurrentPeriod,
      settings.current,
      settings.history,
    ]
  );

  return (
    <YearGoalContext.Provider value={value}>{children}</YearGoalContext.Provider>
  );
}

export function useYearGoal(): YearGoalValue {
  const value = useContext(YearGoalContext);

  if (!value) {
    throw new Error("useYearGoal must be used inside YearGoalProvider");
  }

  return value;
}
