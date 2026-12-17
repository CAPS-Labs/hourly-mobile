import React from "react";
import { Text, View } from "react-native";
import TopFadeScrollView from "../../components/TopFadeScrollView";

import SquishyPressable from "../../components/SquishyPressable";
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
      <TopFadeScrollView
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

        <SquishyPressable
          onPress={dismissActivation}
          accessibilityRole="button"
          accessibilityLabel="Dismiss activation notice and continue"
          style={[styles.Button, styles.ButtonPrimary, styles.NoticeButton]}
        >
          <Text style={styles.ButtonText}>Continue</Text>
        </SquishyPressable>

        <SquishyPressable
          onPress={signOut}
          accessibilityRole="button"
          accessibilityLabel="Sign out of Hourly"
          style={[styles.Button, styles.GhostButton]}
        >
          <Text style={styles.GhostButtonText}>Sign out</Text>
        </SquishyPressable>
      </TopFadeScrollView>
    </View>
  );
}
