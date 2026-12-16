import React, { useCallback, useEffect } from "react";
import { AppState, Pressable, ScrollView, Text, View } from "react-native";

import { useAuth } from "../../context/AuthContext";
import { authStyles as styles } from "./authStyles";

/** How often a pending request is polled while the screen is in the foreground. */
const POLL_INTERVAL_MS = 5000;

/**
 * A pending join request that reaches nothing until an administrator decides.
 * It must not offer the tabs, empty lists or a "0 hours" screen (C9.8), and it
 * survives a relaunch because the request outlives the render.
 */
export default function WaitingScreen() {
  const { pending, pollPending, abandonPending } = useAuth();

  const poll = useCallback(() => {
    void pollPending();
  }, [pollPending]);

  useEffect(() => {
    if (!pending) {
      return;
    }

    poll();

    const interval = setInterval(poll, POLL_INTERVAL_MS);
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        poll();
      }
    });

    return () => {
      clearInterval(interval);
      subscription.remove();
    };
  }, [pending, poll]);

  if (!pending) {
    return null;
  }

  const hoursLeft = Math.max(1, Math.round((pending.expiresAt - Date.now()) / 3600000));

  return (
    <View style={styles.Screen}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.Content}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.Title}>You're on the list</Text>
        <Text style={styles.Subtitle}>
          An admin must approve you. If you enabled notifications, we'll let you know when you get
          a response.
        </Text>

        <View style={styles.TicketCard}>
          <Text style={styles.TicketName}>{pending.organization.name}</Text>
          <Text style={styles.TicketMeta}>{pending.displayName}</Text>
          <Text style={styles.TicketMeta}>{pending.host}</Text>
        </View>

        <Text style={styles.HintText}>
          This request expires in about {hoursLeft} {hoursLeft === 1 ? "hour" : "hours"}.
        </Text>

        <View style={styles.StatusRow}>
          <View style={styles.StatusDot} />
          <Text style={styles.StatusText}>Waiting</Text>
        </View>

        <Pressable
          onPress={poll}
          accessibilityRole="button"
          accessibilityLabel="Check registration approval again"
          style={({ pressed }) => [
            styles.Button,
            styles.ButtonPrimary,
            styles.NoticeButton,
            pressed && { opacity: 0.85 },
          ]}
        >
          <Text style={styles.ButtonText}>Check again</Text>
        </Pressable>

        <Pressable
          onPress={abandonPending}
          accessibilityRole="button"
          accessibilityLabel="Enter a different code"
          style={({ pressed }) => [
            styles.Button,
            styles.GhostButton,
            pressed && { opacity: 0.8 },
          ]}
        >
          <Text style={styles.GhostButtonText}>Use a different code</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}
