import React from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";

import { Colors } from "../constants/colors";
import EventDetailScreen from "../screens/EventDetailScreen";
import HomeScreen from "../screens/HomeScreen";
import OpportunityEditorScreen from "../screens/OpportunityEditorScreen";
import ProjectMembersScreen from "../screens/ProjectMembersScreen";
import RequestsScreen from "../screens/RequestsScreen";

/** Screens reachable from the Home tab. */
export type HomeStackParamList = {
  HomeMain: undefined;
  EventDetail: { eventId: number };
  /** The pending request queue, opened from the Home dashboard. */
  Requests: { fromHome?: boolean } | undefined;
  /** Member management opened from the Home request queue. */
  ProjectMembers: { projectId: number; fromHome?: boolean };
  /**
   * Post from the calendar (`projectId` omitted means the whole organization)
   * or edit an event already posted (`eventId`).
   */
  OpportunityEditor: { projectId?: number; eventId?: number };
};

const Stack = createNativeStackNavigator<HomeStackParamList>();

/**
 * The Home tab keeps its calendar and request queue pushes to itself, so
 * opening an event, posting one, or reviewing requests from Home does not
 * disturb the Projects stack behind the other tab.
 */
export default function HomeStack() {
  return (
    <Stack.Navigator
      screenOptions={{
        headerShown: false,
        contentStyle: { backgroundColor: Colors.background },
      }}
    >
      <Stack.Screen name="HomeMain" component={HomeScreen} />
      <Stack.Screen name="EventDetail" component={EventDetailScreen} />
      <Stack.Screen name="Requests" component={RequestsScreen} />
      <Stack.Screen name="ProjectMembers" component={ProjectMembersScreen} />
      <Stack.Screen name="OpportunityEditor" component={OpportunityEditorScreen} />
    </Stack.Navigator>
  );
}
