import React, { useCallback, useEffect, useState } from "react";
import { AppState, Pressable, ScrollView, Text, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";

import type { AuthStackParamList } from "../../navigation/AuthStack";
import { useAuth } from "../../context/AuthContext";
import { authStyles as styles } from "./authStyles";

type Props = NativeStackScreenProps<AuthStackParamList, "Waiting">;

/** How often a pending request is polled while the screen is in the foreground. */
const POLL_INTERVAL_MS = 5000;

/**
 * A pending session that reaches nothing until an administrator decides. It
 * must not offer the tabs, empty lists or a "0 hours" screen (C9.8), and it
 * survives a relaunch because the request outlives the render.
 */
export default function WaitingScreen({ navigation }: Props) {
  const { pending, pollPending, abandonPending } = useAuth();
  const [grantExpected, setGrantExpected] = useState(false);

  const email = pending?.email;

  const poll = useCallback(() => {
    const result = pollPending();

    if (result === "register") {
      // A new volunteer's registration was authorised: the form opens with the
      // address the server already knows (C9.21).
      navigation.replace("Register", { email: email ?? "" });
      return;
    }

    if (result === "grant") {
      setGrantExpected(true);
    }
  }, [email, navigation, pollPending]);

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

  const minutesLeft = Math.max(1, Math.round((pending.expiresAt - Date.now()) / 60000));

  if (pending.kind === "address" && grantExpected) {
    return (
      <View style={styles.Screen}>
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={styles.Content}
          showsVerticalScrollIndicator={false}
        >
          <Text style={styles.Title}>Approved with a code</Text>
          <Text style={styles.Subtitle}>
            An administrator approved your request with a code. Enter the twelve characters they
            gave you on the previous screen.
          </Text>

          <Pressable
            onPress={abandonPending}
            accessibilityRole="button"
            accessibilityLabel="Enter the code"
            style={({ pressed }) => [
              styles.Button,
              styles.ButtonPrimary,
              pressed && { opacity: 0.85 },
            ]}
          >
            <Text style={styles.ButtonText}>Enter the code</Text>
          </Pressable>
        </ScrollView>
      </View>
    );
  }

  return (
    <View style={styles.Screen}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.Content}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.Title}>
          {pending.kind === "join"
            ? "You're on the list"
            : pending.kind === "ticketSignIn"
            ? "Ask an administrator to let this phone in"
            : "Request sent"}
        </Text>

        {pending.kind === "ticketSignIn" ? (
          <>
            {!!pending.digits && <Text style={styles.Digits}>{pending.digits.split("").join(" ")}</Text>}
            <Text style={styles.Subtitle}>Show this to the person helping you.</Text>
            <Text style={styles.HostText}>
              Expires in {minutesLeft} {minutesLeft === 1 ? "minute" : "minutes"}.
            </Text>

            <View style={styles.TicketCard}>
              <Text style={styles.TicketName}>{pending.organization.name}</Text>
              <Text style={styles.TicketMeta}>{pending.host}</Text>
            </View>

            {!!pending.rejoinRemovedOn && (
              <View style={styles.NoticeCard}>
                <Text style={styles.NoticeTitle}>We found your old membership</Text>
                <Text style={styles.NoticeBody}>
                  It was removed on {pending.rejoinRemovedOn}. Letting this phone in creates a new
                  active membership beside it.
                </Text>
              </View>
            )}
          </>
        ) : pending.kind === "join" ? (
          <>
            <Text style={styles.Subtitle}>
              An administrator in the room still has to approve you. This screen updates on its
              own; you can close the app.
            </Text>

            <View style={styles.TicketCard}>
              <Text style={styles.TicketName}>{pending.organization.name}</Text>
              {!!pending.displayName && (
                <Text style={styles.TicketMeta}>{pending.displayName}</Text>
              )}
              <Text style={styles.TicketMeta}>{pending.host}</Text>
            </View>
          </>
        ) : (
          <>
            <Text style={styles.Subtitle}>
              An administrator will look at your request. There's nothing else to do right now.
            </Text>

            <Text style={styles.HintText}>
              If you're already a member, they may give you a code instead — enter it on the
              previous screen.
            </Text>
          </>
        )}

        <View style={styles.StatusRow}>
          <View style={styles.StatusDot} />
          <Text style={styles.StatusText}>Waiting</Text>
        </View>

        <Pressable
          onPress={poll}
          accessibilityRole="button"
          accessibilityLabel="Check again"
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
          accessibilityLabel="Use a different code"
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
