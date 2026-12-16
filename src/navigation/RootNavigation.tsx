import React, { useState } from "react";
import { NavigationContainer } from "@react-navigation/native";
import { Platform, View } from "react-native";

import LoadingScreen from "../components/LoadingScreen";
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
  // The loading screen stays mounted after the session read finishes so it can
  // cover the first app render, not only the blank gate before it.
  const [loadingDone, setLoadingDone] = useState(false);

  return (
    <View style={{ flex: 1, backgroundColor: Colors.background }}>
      {/* The phone's stored session has not been read yet. The gate waits
          behind the loading screen so the signed-out entry never flashes. */}
      {!restoring && (
        // The container is keyed by the auth state so its saved route history
        // can never leak across a gate change — a pending session must not
        // resume on the Register screen it came from, and a signed-out one
        // must not resume Waiting.
        <NavigationContainer key={status}>
          <View 
            aria-hidden={!loadingDone}
            style={{ flex: 1, backgroundColor: Colors.background }}
            {...Platform.OS === "web" ? {inert: !loadingDone} : null}>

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
      )}

      {!loadingDone && (
        <LoadingScreen ready={!restoring} onDone={() => setLoadingDone(true)} />
      )}
    </View>
  );
}
