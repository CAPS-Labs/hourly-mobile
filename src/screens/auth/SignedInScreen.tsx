import React from "react";
import { Pressable, ScrollView, Text, View } from "react-native";

import { useAuth } from "../../context/AuthContext";
import { authStyles as styles } from "./authStyles";

/**
 * Shown once, right after an enrollment code redeems: the first screen names
 * the account the phone became, with a way out if it is not the person holding
 * it.
 */
export default function SignedInScreen() {
  const { session, dismissActivation, signOut } = useAuth();

  if (!session) {
    return null;
  }

  return (
    <View style={styles.Screen}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.Content}
        showsVerticalScrollIndicator={false}
      >
        <Text style={styles.Title}>Signed in as</Text>
        <Text style={styles.BigName}>{session.displayName}</Text>
        <Text style={styles.Subtitle}>at {session.host}</Text>

        <Text style={styles.HintText}>
          If this isn't you, sign out and ask an administrator of this organization for another
          code.
        </Text>

        <Pressable
          onPress={dismissActivation}
          accessibilityRole="button"
          accessibilityLabel="Dismiss activation notice and continue"
          style={({ pressed }) => [
            styles.Button,
            styles.ButtonPrimary,
            styles.NoticeButton,
            pressed && { opacity: 0.85 },
          ]}
        >
          <Text style={styles.ButtonText}>Continue</Text>
        </Pressable>

        <Pressable
          onPress={signOut}
          accessibilityRole="button"
          accessibilityLabel="Sign out of Hourly"
          style={({ pressed }) => [
            styles.Button,
            styles.GhostButton,
            pressed && { opacity: 0.8 },
          ]}
        >
          <Text style={styles.GhostButtonText}>Sign out</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}
