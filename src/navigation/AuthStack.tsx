import React from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";

import { Colors } from "../constants/colors";
import type { JoinTicket } from "../context/AuthContext";
import ConnectScreen from "../screens/auth/ConnectScreen";
import EntryScreen from "../screens/auth/EntryScreen";
import JoinScreen from "../screens/auth/JoinScreen";
import RegisterScreen from "../screens/auth/RegisterScreen";
import WaitingScreen from "../screens/auth/WaitingScreen";

/** Screens reachable while there is no active membership. */
export type AuthStackParamList = {
  /** First run: type and confirm the server address. */
  Connect: undefined;
  /** The two ways in: scan a code, or type one. */
  Entry: undefined;
  /** The doorway behind a scanned join ticket. */
  Join: { ticket: JoinTicket };
  /** Registration behind a scanned join ticket. */
  Register: { ticket: JoinTicket };
  /** A pending session that reaches nothing until an administrator decides. */
  Waiting: undefined;
};

const Stack = createNativeStackNavigator<AuthStackParamList>();

type AuthStackProps = {
  /** Chosen by the root: Waiting while a request is pending, otherwise the entry. */
  initialRoute: keyof AuthStackParamList;
};

/**
 * The signed-out half of the app. The root remounts it when the sign-in state
 * changes, so a pending session cannot navigate back to the entry screen.
 */
export default function AuthStack({ initialRoute }: AuthStackProps) {
  return (
    <Stack.Navigator
      initialRouteName={initialRoute}
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: Colors.background },
        animation: "fade",
      }}
    >
      <Stack.Screen name="Connect" component={ConnectScreen} />
      <Stack.Screen name="Entry" component={EntryScreen} />
      <Stack.Screen name="Join" component={JoinScreen} />
      <Stack.Screen name="Register" component={RegisterScreen} />
      <Stack.Screen name="Waiting" component={WaitingScreen} />
    </Stack.Navigator>
  );
}
