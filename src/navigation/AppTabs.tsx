import React, { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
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
 * The signed-in tabs. The first one is the roster for an admin and My Service
 * for everyone else: an admin manages and views rather than logging hours.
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
  const { viewerRole, calendarFailed, retryCalendar } = useAppState();
  const admin = isAdmin(viewerRole);
  // Home carries its own account control in its header, because a fixed avatar
  // would cover the calendar's last column. The shell keeps the floating one
  // for the other tabs.
  const [focusedTab, setFocusedTab] = useState<string | null>(null);

  return (
    <View style={{ flex: 1 }}>
      {calendarFailed && (
        <View style={styles.Banner}>
          <Text style={styles.BannerText}>
            This phone's calendar couldn't be read, so changes won't be saved.
          </Text>
          <Pressable
            onPress={retryCalendar}
            accessibilityRole="button"
            accessibilityLabel="Read the calendar again"
            hitSlop={8}
          >
            <Text style={styles.BannerAction}>Try again</Text>
          </Pressable>
        </View>
      )}

      <Tab.Navigator
        key={admin ? "admin" : "member"}
        screenOptions={{
          // Bottom Tab Bar
          tabBarStyle: {
            backgroundColor: "#161616",
            borderTopWidth: 0,
          },
          tabBarActiveTintColor: "#ffffff",
          tabBarInactiveTintColor: "#686868",
          // No icons on purpose: the labels carry the bar. Without an icon the
          // navigator would draw a placeholder glyph above every label and push
          // the label against the bottom edge, so the label sits beside (in
          // practice: centred on) the empty icon slot instead.
          tabBarIcon: () => null,
          tabBarLabelPosition: "beside-icon",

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

      {/* The banner owns the corner it would sit in; Home keeps its own. */}
      <AccountMenu hidden={focusedTab === "Home" || calendarFailed} />
    </View>
  );
}

const styles = StyleSheet.create({
  Banner: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#2A1F1F",
    borderBottomWidth: 1,
    borderBottomColor: "rgba(214, 92, 92, 0.4)",
    paddingHorizontal: 16,
    // Clears the status bar: the banner is the one thing above the tabs.
    paddingTop: 48,
    paddingBottom: 10,
  },
  BannerText: {
    flex: 1,
    color: Colors.secondaryText,
    fontSize: 12,
    lineHeight: 16,
  },
  BannerAction: {
    color: "#F0B4B4",
    fontSize: 13,
    fontWeight: "700",
    marginLeft: 12,
  },
});
