import React, { useState } from "react";
import { View } from "react-native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";
import type { NavigatorScreenParams } from "@react-navigation/native";

import AccountMenu from "../components/AccountMenu";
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
 * Bottom-tab shell of the signed-in app, with the account control floating
 * above every tab. It is only mounted by RootNavigation once a session is
 * active, and remounts when the viewer's role changes so the tab set follows
 * the role.
 */
export default function AppTabs() {
  const { viewerRole } = useAppState();
  const admin = isAdmin(viewerRole);
  // Home carries its own account control in its header, because a fixed avatar
  // would cover the calendar's last column. The shell keeps the floating one
  // for the other tabs.
  const [focusedTab, setFocusedTab] = useState<string | null>(null);

  return (
    <View style={{ flex: 1 }}>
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

      <AccountMenu hidden={focusedTab === "Home"} />
    </View>
  );
}
