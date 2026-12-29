import React from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";

import { Colors } from "../constants/colors";
import AdmitScreen from "../screens/AdmitScreen";
import GoalSettingsScreen from "../screens/GoalSettingsScreen";
import MemberDetailScreen from "../screens/MemberDetailScreen";
import RosterScreen from "../screens/RosterScreen";

/** Screens reachable from the admin's roster tab. */
export type RosterStackParamList = {
  RosterHome: undefined;
  /** One volunteer: their hours, their projects and the actions on them. */
  MemberDetail: { userId: string };
  /** Room codes, waiting accounts and one-person sign-in codes. */
  Admit: undefined;
  /** Admin-only year goal requirement and period dates. */
  GoalSettings: undefined;
};

const Stack = createNativeStackNavigator<RosterStackParamList>();

export default function RosterStack() {
  return (
    <Stack.Navigator
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: Colors.background },
      }}
    >
      <Stack.Screen name="RosterHome" component={RosterScreen} />
      <Stack.Screen name="MemberDetail" component={MemberDetailScreen} />
      <Stack.Screen name="Admit" component={AdmitScreen} />
      <Stack.Screen name="GoalSettings" component={GoalSettingsScreen} />
    </Stack.Navigator>
  );
}
