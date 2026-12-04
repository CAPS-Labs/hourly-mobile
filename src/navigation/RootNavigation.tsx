import React from "react";
import { NavigationContainer } from "@react-navigation/native";
import { View } from "react-native";

import { Colors } from "../constants/colors";
import { useAuth } from "../context/AuthContext";
import AppTabs from "./AppTabs";
import AuthStack from "./AuthStack";
import SignedInScreen from "../screens/auth/SignedInScreen";

/**
 * The auth gate: the tab shell only renders for an active membership. Pending
 * sessions get the Waiting screen and nothing else; signed-out devices get the
 * Connect or Entry screen.
 */
export default function RootNavigation() {
  const { status, host, session, justActivated, restoring } = useAuth();

  // The phone's stored session has not been read yet. Deciding now would show
  // the signed-out entry screen at every launch, then replace it.
  if (restoring) {
    return <View style={{ flex: 1, backgroundColor: Colors.background }} />;
  }

  // The container is keyed by the auth state so its saved route history can
  // never leak across a gate change — a pending session must not resume on the
  // Register screen it came from, and a signed-out one must not resume Waiting.
  return (
    <NavigationContainer key={status}>
      <View style={{ flex: 1, backgroundColor: Colors.background }}>
        {status === "active" ? (
          justActivated && session ? (
            <SignedInScreen />
          ) : (
            <AppTabs />
          )
        ) : (
          <AuthStack
            initialRoute={status === "pending" ? "Waiting" : host ? "Entry" : "Connect"}
          />
        )}
      </View>
    </NavigationContainer>
  );
}
