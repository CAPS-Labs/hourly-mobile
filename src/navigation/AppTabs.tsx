import React, { useCallback, useEffect, useRef, useState } from "react";
import { ActivityIndicator, Keyboard, Platform, Pressable, StyleSheet, Text, View } from "react-native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import type { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import type { NavigatorScreenParams } from "@react-navigation/native";

import AccountMenu, { InlineAccountPresenceContext } from "../components/AccountMenu";
import { Colors } from "../constants/colors";
import { useAppState } from "../context/AppStateContext";
import { useYearGoal } from "../context/YearGoalContext";
import { isAdmin } from "../domain/access";
import useHourReminders from "../hooks/useHourReminders";
import { hapticTick } from "../utils/haptics";
import MyServiceScreen from "../screens/MyServiceScreen";
import HomeStack, { HomeStackParamList } from "./HomeStack";
import ProjectsStack, { ProjectsStackParamList } from "./ProjectsStack";
import RosterStack, { RosterStackParamList } from "./RosterStack";
import TabBar from "./TabBar";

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
  const {
    hydrated: goalReady,
    loadFailed: goalFailed,
    retryLoad: retryGoal,
  } = useYearGoal();
  // Goal progress is meaningless until the stored goal period is read, so the
  // tabs wait for that too instead of showing the default 30-hour period.
  const contentReady = calendarReady && goalReady;
  const admin = isAdmin(viewerRole);
  useHourReminders();
  // Each root tab draws its own account icon in its header. The shell keeps a
  // floating copy for stack screens, and hides it while an inline icon is
  // focused so there is only one account control on screen.
  const [inlineAccountVisible, setInlineAccountVisible] = useState(false);
  // Tick on a real tab switch, not on the first focus when the shell mounts.
  const lastFocusedTab = useRef<string | null>(null);
  const trackFocus = (name: string) => {
    if (lastFocusedTab.current !== null && lastFocusedTab.current !== name) {
      void hapticTick();
    }
    lastFocusedTab.current = name;
  };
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

  const renderTabBar = useCallback(
    (props: BottomTabBarProps) => (keyboardVisible ? null : <TabBar {...props} />),
    [keyboardVisible]
  );

  return (
    <InlineAccountPresenceContext.Provider value={setInlineAccountVisible}>
      <View style={{ flex: 1 }}>
      {/* Without the account's calendar nothing on it can be edited, and goal
          results need the stored goal period. The tabs wait behind this rather
          than accept changes a load would drop or show default-period results. */}
      {!contentReady && (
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
          ) : goalFailed ? (
            <>
              <Text style={styles.GateTitle}>Year goal unavailable</Text>
              <Text style={styles.GateText}>
                This phone's year goal settings couldn't be read, so goal progress and settings
                wait until they load.
              </Text>
              <Pressable
                onPress={retryGoal}
                accessibilityRole="button"
                accessibilityLabel="Retry loading the year goal"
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

      {contentReady && (
        <Tab.Navigator
          key={admin ? "admin" : "member"}
          initialRouteName="Home"
          backBehavior="initialRoute"
          tabBar={renderTabBar}
          screenOptions={{
            // Header
            headerShown: false,
          }}
        >
          <Tab.Screen
            name="MyService"
            options={{ tabBarLabel: admin ? "Roster" : "My Service" }}
            listeners={{ focus: () => trackFocus("MyService") }}
          >
            {() => (admin ? <RosterStack /> : <MyServiceScreen />)}
          </Tab.Screen>
  
          <Tab.Screen
            name="Home"
            component={HomeStack}
            listeners={{ focus: () => trackFocus("Home") }}
          />
  
          <Tab.Screen
            name="Projects"
            component={ProjectsStack}
            listeners={{ focus: () => trackFocus("Projects") }}
          />
        </Tab.Navigator>
      )}

        <AccountMenu hidden={inlineAccountVisible} />
      </View>
    </InlineAccountPresenceContext.Provider>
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
    borderColor: Colors.borderMedium,
  },
  GateButtonText: {
    color: Colors.text,
    fontSize: 15,
    fontWeight: "600",
  },
});
