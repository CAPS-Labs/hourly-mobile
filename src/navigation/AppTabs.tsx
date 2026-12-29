import React, { useEffect, useState } from "react";
import { ActivityIndicator, Keyboard, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import type { NavigatorScreenParams } from "@react-navigation/native";

import AccountMenu from "../components/AccountMenu";
import { Colors } from "../constants/colors";
import { useAppState } from "../context/AppStateContext";
import { isAdmin } from "../domain/access";
import MyServiceScreen from "../screens/MyServiceScreen";
import HomeStack, { HomeStackParamList } from "./HomeStack";
import ProjectsStack, { ProjectsStackParamList } from "./ProjectsStack";
import RosterStack, { RosterStackParamList } from "./RosterStack";

/**
 * The signed-in tabs. Home opens first for everyone. The first tab item is the
 * roster for an admin and My Service for everyone else: an admin manages and
 * views rather than logging hours.
 */
export type AppTabsParamList = {
  MyService: NavigatorScreenParams<RosterStackParamList> | undefined;
  Home: NavigatorScreenParams<HomeStackParamList> | undefined;
  Projects: NavigatorScreenParams<ProjectsStackParamList> | undefined;
};

const Tab = createBottomTabNavigator<AppTabsParamList>();

/**
 * Bottom-tab shell of the signed-in app. It is only mounted by RootNavigation
 * once a session is active, and remounts when the viewer's role changes so the
 * tab set follows the role.
 */
export default function AppTabs() {
  const { viewerRole, calendarFailed, calendarReady, retryCalendar } = useAppState();
  const admin = isAdmin(viewerRole);
  // Home carries its own account control in its header, because a fixed avatar
  // would cover the calendar's last column. The shell keeps the floating one
  // for the other tabs.
  const [focusedTab, setFocusedTab] = useState<string | null>(null);
  // On Android the keyboard can leave the tab bar sitting above it. Hide the
  // bar while the keyboard is open so it never covers the form.
  const [keyboardVisible, setKeyboardVisible] = useState(false);

  useEffect(() => {
    if (Platform.OS !== "android") {
      return;
    }

    setKeyboardVisible(Keyboard.isVisible());
    const showSubscription = Keyboard.addListener("keyboardDidShow", () => setKeyboardVisible(true));
    const hideSubscription = Keyboard.addListener("keyboardDidHide", () => setKeyboardVisible(false));

    return () => {
      showSubscription.remove();
      hideSubscription.remove();
    };
  }, []);

  return (
    <View style={{ flex: 1 }}>
      {/* Without the account's calendar nothing on it can be edited, so the tabs
          wait behind this rather than accept changes the load would drop. */}
      {!calendarReady && (
        <View style={styles.Gate}>
          {calendarFailed ? (
            <>
              <Text style={styles.GateTitle}>Calendar unavailable</Text>
              <Text style={styles.GateText}>
                This phone's calendar couldn't be read, so nothing on it can be changed until it
                loads.
              </Text>
              <Pressable
                onPress={retryCalendar}
                accessibilityRole="button"
                accessibilityLabel="Retry loading the calendar"
                style={({ pressed }) => [styles.GateButton, pressed && { opacity: 0.85 }]}
              >
                <Text style={styles.GateButtonText}>Try again</Text>
              </Pressable>
            </>
          ) : (
            <ActivityIndicator color={Colors.secondaryText} style={styles.GateSpinner} />
          )}
        </View>
      )}

      {calendarReady && (
        <Tab.Navigator
          key={admin ? "admin" : "member"}
          initialRouteName="Home"
          backBehavior="initialRoute"
          screenOptions={{
            // Bottom Tab Bar
            tabBarStyle: {
              backgroundColor: "#161616",
              borderTopWidth: 0,
              display: keyboardVisible ? "none" : "flex",
            },
            tabBarActiveTintColor: "#ffffff",
            tabBarInactiveTintColor: "#686868",
            // No icons on purpose: the labels carry the bar. Hide the empty
            // icon slot and reset its label margins, so each label centers in its
            // equal-width tab instead of shifting beside a blank icon.
            tabBarIcon: () => null,
            tabBarIconStyle: { display: "none" },
            tabBarLabelPosition: "beside-icon",
            tabBarLabelStyle: { marginStart: 0, marginEnd: 0 },
  
            // Keep the old behavior: a repeated tap on the focused tab must
            // not pop an editor with unsaved input back to its stack root.
            tabBarRepeatedPressBehavior: { popToTop: false },

            // Header
            headerShown: false,
          }}
        >
          <Tab.Screen
            name="MyService"
            options={{ tabBarLabel: admin ? "Roster" : "My Service" }}
            listeners={{ focus: () => setFocusedTab("MyService") }}
          >
            {() => (admin ? <RosterStack /> : <MyServiceScreen />)}
          </Tab.Screen>
  
          <Tab.Screen
            name="Home"
            component={HomeStack}
            listeners={{ focus: () => setFocusedTab("Home") }}
          />
  
          <Tab.Screen
            name="Projects"
            component={ProjectsStack}
            listeners={{ focus: () => setFocusedTab("Projects") }}
          />
        </Tab.Navigator>
      )}

      <AccountMenu hidden={focusedTab === "Home" && calendarReady} />
    </View>
  );
}

const styles = StyleSheet.create({
  Gate: {
    flex: 1,
    backgroundColor: Colors.background,
    paddingHorizontal: 20,
    // Clears the status bar, like the screens the tabs hold.
    paddingTop: 64,
  },
  GateTitle: {
    color: Colors.text,
    fontSize: 28,
    fontWeight: "700",
    letterSpacing: -0.5,
  },
  GateSpinner: {
    alignSelf: "flex-start",
    marginTop: 24,
  },
  GateText: {
    color: Colors.secondaryText,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 8,
  },
  GateButton: {
    alignSelf: "flex-start",
    marginTop: 20,
    paddingVertical: 12,
    paddingHorizontal: 22,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.16)",
  },
  GateButtonText: {
    color: Colors.text,
    fontSize: 15,
    fontWeight: "600",
  },
});
