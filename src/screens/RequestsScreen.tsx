import React, { ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import TopFadeScrollView from "../components/TopFadeScrollView";
import { useNavigation, useRoute } from "@react-navigation/native";
import type { RouteProp } from "@react-navigation/native";
import type { BottomTabNavigationProp } from "@react-navigation/bottom-tabs";
import type { NativeStackNavigationProp } from "@react-navigation/native-stack";
import Animated, {
  cancelAnimation,
  Easing,
  runOnJS,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from "react-native-reanimated";

import EmptyState from "../components/EmptyState";
import HourlyRefreshControl, {
  HourlyRefreshIndicator,
} from "../components/HourlyRefreshControl";
import PopOnChange from "../components/PopOnChange";
import SquishyPressable from "../components/SquishyPressable";
import { useToast } from "../components/Toast";
import { Colors } from "../constants/colors";
import MessageScreen from "./errors/MessageScreen";
import { useAppState } from "../context/AppStateContext";
import { canManageProject, isAdmin } from "../domain/access";
import type { AppTabsParamList } from "../navigation/AppTabs";
import type { ProjectsStackParamList } from "../navigation/ProjectsStack";
import { hapticSuccess } from "../utils/haptics";

type Navigation = NativeStackNavigationProp<ProjectsStackParamList>;
type Route = RouteProp<ProjectsStackParamList, "Requests">;

const ROW_KEY = (projectId: number, userId: string) => `${projectId}:${userId}`;

const STAGGER_MS = 35;
const EXIT_DISTANCE = -64;
const RETURN_DISTANCE = -56;

/** Keep the refresh pill visible long enough to read, even on a fast refresh. */
const MIN_REFRESH_PILL_MS = 1000;

/**
 * One pending request row. It fades and slides in with a small stagger, glides
 * left and fades out when a decision is made, and slides back in from the left
 * when an Undo brings it back. Reduced motion skips all of it.
 */
function RequestRowMotion({
  index,
  returning,
  exiting,
  onExitComplete,
  children,
}: {
  index: number;
  returning: boolean;
  exiting: boolean;
  onExitComplete: () => void;
  children: ReactNode;
}) {
  const reduceMotion = useReducedMotion();
  const translateX = useSharedValue(returning && !reduceMotion ? RETURN_DISTANCE : 0);
  const translateY = useSharedValue(!returning && !reduceMotion ? 12 : 0);
  const opacity = useSharedValue(reduceMotion ? 1 : 0);
  const enteredRef = useRef(false);
  const exitedRef = useRef(false);
  const onExitRef = useRef(onExitComplete);
  onExitRef.current = onExitComplete;

  const finishExit = useCallback(() => {
    onExitRef.current();
  }, []);

  useEffect(() => {
    if (reduceMotion) {
      cancelAnimation(translateX);
      cancelAnimation(translateY);
      cancelAnimation(opacity);
      translateX.value = exiting ? EXIT_DISTANCE : 0;
      translateY.value = 0;
      opacity.value = exiting ? 0 : 1;
      return;
    }

    if (enteredRef.current) {
      return;
    }

    enteredRef.current = true;

    if (returning) {
      translateX.value = RETURN_DISTANCE;
      translateY.value = 0;
      opacity.value = 0;
      opacity.value = withTiming(1, { duration: 240, easing: Easing.out(Easing.cubic) });
      translateX.value = withSpring(0, { damping: 18, stiffness: 300, mass: 0.7 });
      return;
    }

    const delay = Math.min(index, 8) * STAGGER_MS;
    translateX.value = 0;
    translateY.value = 12;
    opacity.value = 0;
    opacity.value = withDelay(
      delay,
      withTiming(1, { duration: 260, easing: Easing.out(Easing.cubic) })
    );
    translateY.value = withDelay(
      delay,
      withTiming(0, { duration: 260, easing: Easing.out(Easing.cubic) })
    );
  }, [reduceMotion, returning, exiting, index, translateX, translateY, opacity]);

  useEffect(() => {
    if (!exiting || exitedRef.current) {
      return;
    }

    exitedRef.current = true;
    cancelAnimation(translateX);
    cancelAnimation(translateY);
    cancelAnimation(opacity);

    if (reduceMotion) {
      translateX.value = EXIT_DISTANCE;
      opacity.value = 0;
      finishExit();
      return;
    }

    translateX.value = withTiming(EXIT_DISTANCE, {
      duration: 220,
      easing: Easing.in(Easing.cubic),
    });
    opacity.value = withTiming(0, { duration: 220, easing: Easing.in(Easing.cubic) }, (finished) => {
      if (finished) {
        runOnJS(finishExit)();
      }
    });
  }, [exiting, reduceMotion, translateX, translateY, opacity]);

  const animatedStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ translateX: translateX.value }, { translateY: translateY.value }],
  }));

  return <Animated.View style={[styles.RequestRow, animatedStyle]}>{children}</Animated.View>;
}

/**
 * Every pending project request in one place. Approving is a queue job that
 * spans projects, so it does not belong inside a single project's form.
 * A decision glides the row out, then offers Undo for a few seconds.
 */
export default function RequestsScreen() {
  const navigation = useNavigation<Navigation>();
  const route = useRoute<Route>();
  const tabs = navigation.getParent<BottomTabNavigationProp<AppTabsParamList>>();
  const fromHome = route.params?.fromHome === true;
  const {
    projects,
    viewerRole,
    members,
    membershipsFor,
    setProjectMembership,
    undoProjectDecision,
    projectMemberships,
  } = useAppState();
  const { showToast } = useToast();
  const reduceMotion = useReducedMotion();

  const [exiting, setExiting] = useState<Record<string, "approved" | "denied">>({});
  const [confirming, setConfirming] = useState<Record<string, "approved" | "denied">>({});
  const [popKeys, setPopKeys] = useState<Record<string, number>>({});
  const [returning, setReturning] = useState<Record<string, true>>({});
  const [, setRefreshVersion] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [refreshPillVisible, setRefreshPillVisible] = useState(false);
  const [refreshPillLeaving, setRefreshPillLeaving] = useState(false);
  const confirmTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const commitTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});
  const committedKeys = useRef<Record<string, true>>({});
  const aliveRef = useRef(true);
  const refreshingRef = useRef(false);
  const refreshPillLeavingRef = useRef(false);
  const refreshStartedAtRef = useRef(0);
  const minShowTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      Object.values(confirmTimers.current).forEach((timer) => clearTimeout(timer));
      confirmTimers.current = {};
    },
    []
  );

  useEffect(() => {
    aliveRef.current = true;

    return () => {
      aliveRef.current = false;

      if (minShowTimerRef.current) {
        clearTimeout(minShowTimerRef.current);
        minShowTimerRef.current = null;
      }
    };
  }, []);

  // The queue is built from the shared app state, not a separate request.
  // A refresh recomputes the list and its counts from the latest projects and
  // memberships. The data refresh is not delayed: only the pill has a minimum
  // show time before it leaves.
  const refreshRequests = useCallback(async () => {
    await Promise.resolve();

    if (aliveRef.current) {
      setRefreshVersion((version) => version + 1);
    }
  }, []);

  const refreshRequestsList = useCallback(async () => {
    if (refreshingRef.current) {
      return;
    }

    refreshingRef.current = true;
    refreshPillLeavingRef.current = false;
    refreshStartedAtRef.current = Date.now();

    if (minShowTimerRef.current) {
      clearTimeout(minShowTimerRef.current);
      minShowTimerRef.current = null;
    }

    setRefreshing(true);
    setRefreshPillVisible(true);
    setRefreshPillLeaving(false);

    try {
      await refreshRequests();
    } finally {
      refreshingRef.current = false;

      if (aliveRef.current) {
        setRefreshing(false);

        const remaining = Math.max(
          0,
          MIN_REFRESH_PILL_MS - (Date.now() - refreshStartedAtRef.current)
        );

        const startExit = () => {
          if (!aliveRef.current) {
            return;
          }

          refreshPillLeavingRef.current = true;
          setRefreshPillLeaving(true);
        };

        if (remaining > 0) {
          minShowTimerRef.current = setTimeout(() => {
            minShowTimerRef.current = null;
            startExit();
          }, remaining);
        } else {
          startExit();
        }
      }
    }
  }, [refreshRequests]);

  const handleRefreshPillExitComplete = useCallback(() => {
    if (!aliveRef.current || !refreshPillLeavingRef.current) {
      return;
    }

    refreshPillLeavingRef.current = false;
    setRefreshPillVisible(false);
    setRefreshPillLeaving(false);
  }, []);

  // The screen is mounted in both stacks. Going back returns to the screen that
  // opened it, so Home stays selected when Requests was opened from Home.
  const back = (
    <Pressable
      onPress={() => navigation.goBack()}
      accessibilityRole="button"
      accessibilityLabel={fromHome ? "Return to home" : "Return to projects"}
      hitSlop={12}
      style={({ pressed }) => [styles.BackRow, pressed && { opacity: 0.7 }]}
    >
      <Text style={styles.BackText}>{fromHome ? "‹ Home" : "‹ Projects"}</Text>
    </Pressable>
  );

  // Admins answer every project's queue; a coordinator answers only their own.
  const managed = projects.filter((project) =>
    canManageProject(project.id, projectMemberships, viewerRole)
  );

  if (!isAdmin(viewerRole) && managed.length === 0) {
    return (
      <MessageScreen
        title="Admins only"
        message="Only organization admins and a project's coordinator can approve requests to join it."
        back={back}
      />
    );
  }

  // Ids are for the data layer; the queue only ever names people.
  const memberName = (userId: string) => {
    const member = members.find((entry) => entry.id === userId);
    return member ? member.name : "A volunteer";
  };

  // Projects with nobody waiting are dropped entirely, so the queue is exactly
  // as long as the work left.
  const groups = managed
    .map((project) => ({
      project,
      pending: membershipsFor(project.id).filter((entry) => entry.status === "pending"),
    }))
    .filter((group) => group.pending.length > 0);

  // Writes the decision and shows the Undo toast. It runs even when the screen
  // has already unmounted, so a quick Back tap never drops an accepted request.
  const commitDecision = (
    projectId: number,
    projectName: string,
    userId: string,
    status: "approved" | "denied"
  ) => {
    const key = ROW_KEY(projectId, userId);

    if (committedKeys.current[key]) {
      return;
    }

    committedKeys.current[key] = true;

    const pendingTimer = commitTimers.current[key];
    if (pendingTimer) {
      clearTimeout(pendingTimer);
      delete commitTimers.current[key];
    }

    if (aliveRef.current) {
      setExiting((current) => {
        if (!(key in current)) {
          return current;
        }

        const next = { ...current };
        delete next[key];
        return next;
      });
    }

    const revision = setProjectMembership(projectId, userId, status);
    const name = memberName(userId);

    showToast(
      `${name} ${status === "approved" ? "approved for" : "denied for"} ${projectName}`,
      status === "approved" ? "success" : "neutral",
      {
        label: "Undo",
        onPress: () => undoDecision(projectId, userId, revision),
      }
    );
  };

  const finishDecision = (
    projectId: number,
    projectName: string,
    userId: string,
    status: "approved" | "denied"
  ) => {
    commitDecision(projectId, projectName, userId, status);
  };

  const decideRequest = (
    projectId: number,
    projectName: string,
    userId: string,
    status: "approved" | "denied"
  ) => {
    const key = ROW_KEY(projectId, userId);

    if (exiting[key] || confirming[key] || confirmTimers.current[key]) {
      return;
    }

    void hapticSuccess();

    if (reduceMotion) {
      finishDecision(projectId, projectName, userId, status);
      return;
    }

    // Pop and turn the pressed button green briefly before the row glides
    // away. The pause is short so the queue still feels quick.
    setConfirming((current) => ({ ...current, [key]: status }));
    setPopKeys((current) => {
      const popKey = `${key}:${status}`;
      return { ...current, [popKey]: (current[popKey] ?? 0) + 1 };
    });

    confirmTimers.current[key] = setTimeout(() => {
      delete confirmTimers.current[key];

      if (!aliveRef.current) {
        return;
      }

      setConfirming((current) => {
        if (!(key in current)) {
          return current;
        }
        const next = { ...current };
        delete next[key];
        return next;
      });
      setExiting((current) => ({ ...current, [key]: status }));
    }, 165);

    // Fallback completion that survives navigation. The row's exit animation
    // normally commits first and clears this timer.
    commitTimers.current[key] = setTimeout(() => {
      delete commitTimers.current[key];
      commitDecision(projectId, projectName, userId, status);
    }, 430);
  };

  const undoDecision = (projectId: number, userId: string, revision: number) => {
    const key = ROW_KEY(projectId, userId);

    if (!undoProjectDecision(projectId, userId, revision)) {
      showToast(
        "Undo is no longer available because this membership changed.",
        "error"
      );
      return;
    }

    delete committedKeys.current[key];
    setReturning((current) => ({ ...current, [key]: true }));
  };

  const openRequestCount = groups.reduce(
    (sum, group) => sum + group.pending.filter(
      (entry) => !exiting[ROW_KEY(group.project.id, entry.userId)]
    ).length,
    0
  );

  return (
    <View style={styles.Screen}>
      {refreshPillVisible && (
        <View pointerEvents="none" style={styles.RefreshOverlay}>
          <HourlyRefreshIndicator
            label="Refreshing requests…"
            leaving={refreshPillLeaving}
            onExitComplete={handleRefreshPillExitComplete}
          />
        </View>
      )}

      <TopFadeScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.Content}
        showsVerticalScrollIndicator={false}
        alwaysBounceVertical
        refreshControl={
          <HourlyRefreshControl refreshing={refreshing} onRefresh={refreshRequestsList} />
        }
      >
        {back}

        <Text style={styles.Title}>Requests</Text>
        <Text style={styles.Subtitle}>
          {openRequestCount === 0
            ? "Members who ask to join a project will appear here for approval."
            : `${openRequestCount} ${openRequestCount === 1 ? "member is" : "members are"} waiting to join a project.`}
        </Text>

        {groups.length === 0 && (
          <EmptyState
            title="No pending requests"
            message="When someone asks to join a project, they will show up here for you to approve or deny."
            actionLabel="View projects"
            onAction={() => {
              if (fromHome) {
                tabs?.navigate("Projects", { screen: "ProjectsHome" });
              } else {
                navigation.navigate("ProjectsHome");
              }
            }}
          />
        )}

        {groups.map(({ project, pending }, groupIndex) => {
          const startIndex = groups
            .slice(0, groupIndex)
            .reduce((sum, group) => sum + group.pending.length, 0);

          return (
            <View key={project.id} style={styles.Group}>
              <View style={styles.GroupHeader}>
                <Text style={styles.GroupName}>{project.name}</Text>
                <View style={styles.GroupCount}>
                  <PopOnChange value={pending.length}>
                    <Text style={styles.GroupCountText}>{pending.length}</Text>
                  </PopOnChange>
                </View>
              </View>

              {pending.map((entry, rowIndex) => {
                const key = ROW_KEY(project.id, entry.userId);
                const isExiting = exiting[key] != null;
                const isReturning = returning[key] === true;
                const confirmingStatus = confirming[key];
                const isConfirming = confirmingStatus != null;

                return (
                  <RequestRowMotion
                    key={entry.userId}
                    index={startIndex + rowIndex}
                    returning={isReturning}
                    exiting={isExiting}
                    onExitComplete={() =>
                      finishDecision(
                        project.id,
                        project.name,
                        entry.userId,
                        exiting[key] ?? "approved"
                      )
                    }
                  >
                    <Text style={styles.MemberName}>{memberName(entry.userId)}</Text>

                    <View style={styles.RowActions}>
                      <SquishyPressable
                        disabled={isExiting || isConfirming}
                        onPress={() =>
                          decideRequest(project.id, project.name, entry.userId, "approved")
                        }
                        accessibilityRole="button"
                        accessibilityLabel={`Approve ${memberName(entry.userId)} to join ${project.name}`}
                        style={[
                          styles.ApproveButton,
                          isConfirming && confirmingStatus === "approved" && styles.ConfirmSuccess,
                          isConfirming && confirmingStatus !== "approved" && styles.RowActionDimmed,
                        ]}
                        pressedScale={0.94}
                        popKey={popKeys[`${key}:approved`]}
                      >
                        <Text
                          style={[
                            styles.ApproveText,
                            isConfirming && confirmingStatus === "approved" && styles.ConfirmSuccessText,
                          ]}
                        >
                          Approve
                        </Text>
                      </SquishyPressable>

                      <SquishyPressable
                        disabled={isExiting || isConfirming}
                        onPress={() =>
                          decideRequest(project.id, project.name, entry.userId, "denied")
                        }
                        accessibilityRole="button"
                        accessibilityLabel={`Deny ${memberName(entry.userId)} access to ${project.name}`}
                        style={[
                          styles.DenyButton,
                          isConfirming && confirmingStatus === "denied" && styles.ConfirmNeutral,
                          isConfirming && confirmingStatus !== "denied" && styles.RowActionDimmed,
                        ]}
                        pressedScale={0.94}
                        popKey={popKeys[`${key}:denied`]}
                      >
                        <Text
                          style={[
                            styles.DenyText,
                            isConfirming && confirmingStatus === "denied" && styles.ConfirmNeutralText,
                          ]}
                        >
                          Deny
                        </Text>
                      </SquishyPressable>
                    </View>
                  </RequestRowMotion>
                );
              })}

              <SquishyPressable
                onPress={() =>
                  navigation.navigate("ProjectMembers", { projectId: project.id, fromHome })
                }
                accessibilityRole="button"
                accessibilityLabel={`Open member management for ${project.name}`}
                style={styles.ManageLink}
                pressedScale={0.96}
              >
                <Text style={styles.ManageLinkText}>Manage {project.name} members ›</Text>
              </SquishyPressable>
            </View>
          );
        })}
      </TopFadeScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  Screen: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  RefreshOverlay: {
    position: "absolute",
    top: 54,
    left: 0,
    right: 0,
    alignItems: "center",
    zIndex: 20,
  },
  Content: {
    paddingHorizontal: 20,
    paddingTop: 64,
    paddingBottom: 40,
  },
  BackRow: {
    alignSelf: "flex-start",
    marginBottom: 18,
  },
  BackText: {
    color: Colors.secondaryText,
    fontSize: 15,
    fontWeight: "600",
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
    marginBottom: 22,
  },
  Group: {
    marginBottom: 24,
  },
  GroupHeader: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 10,
  },
  GroupName: {
    color: Colors.text,
    fontSize: 16,
    fontWeight: "600",
  },
  GroupCount: {
    backgroundColor: Colors.accentBlueSoft,
    borderRadius: 999,
    paddingVertical: 3,
    paddingHorizontal: 8,
    marginLeft: 8,
  },
  GroupCountText: {
    color: Colors.accentBlue,
    fontSize: 11,
    fontWeight: "600",
  },
  RequestRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: Colors.card,
    borderRadius: 12,
    paddingVertical: 12,
    paddingHorizontal: 14,
    marginBottom: 8,
  },
  MemberName: {
    color: Colors.text,
    fontSize: 14,
    fontWeight: "500",
    flexShrink: 1,
    paddingRight: 10,
  },
  RowActions: {
    flexDirection: "row",
    alignItems: "center",
  },
  ApproveButton: {
    backgroundColor: Colors.primary,
    borderRadius: 999,
    paddingVertical: 7,
    paddingHorizontal: 14,
  },
  ApproveText: {
    color: Colors.text,
    fontSize: 12,
    fontWeight: "600",
  },
  DenyButton: {
    borderWidth: 1,
    borderColor: Colors.borderBold,
    borderRadius: 999,
    paddingVertical: 6,
    paddingHorizontal: 12,
    marginLeft: 8,
  },
  DenyText: {
    color: Colors.secondaryText,
    fontSize: 12,
    fontWeight: "600",
  },
  ConfirmSuccess: {
    backgroundColor: Colors.success,
    borderColor: Colors.success,
  },
  ConfirmNeutral: {
    backgroundColor: Colors.buttonNeutral,
    borderColor: Colors.borderBold,
  },
  ConfirmNeutralText: {
    color: Colors.text,
  },
  ConfirmSuccessText: {
    color: Colors.background,
  },
  RowActionDimmed: {
    opacity: 0.45,
  },
  ManageLink: {
    alignSelf: "flex-start",
    marginTop: 6,
  },
  ManageLinkText: {
    color: Colors.secondaryText,
    fontSize: 12,
    fontWeight: "600",
  },
});
