import React from "react";
import { createNativeStackNavigator } from "@react-navigation/native-stack";

import { Colors } from "../constants/colors";
import EventDetailScreen from "../screens/EventDetailScreen";
import HomeScreen from "../screens/HomeScreen";
import OpportunityEditorScreen from "../screens/OpportunityEditorScreen";

/** Screens reachable from the Home tab. */
export type HomeStackParamList = {
  HomeMain: undefined;
  EventDetail: { eventId: number };
  /**
   * Post from the calendar (`projectId` omitted means the whole organization)
   * or edit an event already posted (`eventId`).
   */
  OpportunityEditor: { projectId?: number; eventId?: number };
};

const Stack = createNativeStackNavigator<HomeStackParamList>();

/**
 * The Home tab keeps its calendar pushes to itself, so opening an event or
 * posting one does not disturb the Projects stack behind the other tab.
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
      <Stack.Screen name="OpportunityEditor" component={OpportunityEditorScreen} />
    </Stack.Navigator>
  );
}
