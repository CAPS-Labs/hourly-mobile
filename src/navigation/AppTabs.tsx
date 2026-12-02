import React from "react";
import { View } from "react-native";
import { createBottomTabNavigator } from "@react-navigation/bottom-tabs";

import AccountMenu from "../components/AccountMenu";
import HomeScreen from "../screens/HomeScreen";
import MyServiceScreen from "../screens/MyServiceScreen";
import ProjectsStack from "./ProjectsStack";

const Tab = createBottomTabNavigator();

/**
 * Bottom-tab shell of the signed-in app: My Service, Home, and Projects, with
 * the account control floating above every tab. It is only mounted by
 * RootNavigation once a session is active.
 */
export default function AppTabs() {
  return (
    <View style={{ flex: 1 }}>
      <Tab.Navigator
        screenOptions={{
          // Bottom Tab Bar
          tabBarStyle: {
            backgroundColor: "#161616",
            borderTopWidth: 0,
          },
          tabBarActiveTintColor: "#ffffff",
          tabBarInactiveTintColor: "#686868",

          // Header
          headerShown: false,
        }}
      >
        <Tab.Screen
          name="MyService"
          component={MyServiceScreen}
          options={{ tabBarLabel: "My Service" }}
        />

        <Tab.Screen name="Home" component={HomeScreen} />

        <Tab.Screen name="Projects" component={ProjectsStack} />
      </Tab.Navigator>

      <AccountMenu />
    </View>
  );
}
