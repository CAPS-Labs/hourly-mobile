import React from "react";
import { Pressable, ScrollView, Text, View } from "react-native";

import { useAuth } from "../../context/AuthContext";
import { authStyles as styles } from "./authStyles";

/**
 * Shown once, right after an enrollment code redeems: the first screen names
 * the account the phone became before the tabs open.
 */
export default function SignedInScreen() {
  const { session, dismissActivation } = useAuth();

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

        <Pressable
          onPress={dismissActivation}
          accessibilityRole="button"
          accessibilityLabel="Continue into the app"
          style={({ pressed }) => [
            styles.Button,
            styles.ButtonPrimary,
            styles.NoticeButton,
            pressed && { opacity: 0.85 },
          ]}
        >
          <Text style={styles.ButtonText}>Continue</Text>
        </Pressable>
      </ScrollView>
    </View>
  );
}
