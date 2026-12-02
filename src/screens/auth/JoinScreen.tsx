import React from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";

import type { AuthStackParamList } from "../../navigation/AuthStack";
import { authStyles as styles } from "./authStyles";

type Props = NativeStackScreenProps<AuthStackParamList, "Join">;

/**
 * The doorway behind a join ticket: the organization and host are shown before
 * any form appears (C9.3), never one typed in by the person.
 */
export default function JoinScreen({ navigation, route }: Props) {
  const { ticket } = route.params;

  return (
    <View style={styles.Screen}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={styles.Content}
        showsVerticalScrollIndicator={false}
      >
        <Pressable
          onPress={() => navigation.goBack()}
          accessibilityRole="button"
          accessibilityLabel="Back"
          hitSlop={12}
          style={({ pressed }) => [styles.BackRow, pressed && { opacity: 0.7 }]}
        >
          <Text style={styles.BackText}>‹ Back</Text>
        </Pressable>

        <Text style={styles.Title}>Join an organization</Text>
        <Text style={styles.Subtitle}>
          You'll register, then an administrator in the room lets you in.
        </Text>

        <View style={styles.TicketCard}>
          <Text style={styles.TicketName}>{ticket.organization.name}</Text>
          <Text style={styles.TicketMeta}>{ticket.host}</Text>
          <Text style={styles.TicketMeta}>
            {ticket.places} places · {ticket.expiresLabel}
          </Text>
        </View>

        <Pressable
          onPress={() => navigation.navigate("Register", { ticket })}
          accessibilityRole="button"
          accessibilityLabel={`Register with ${ticket.organization.name}`}
          style={({ pressed }) => [
            styles.Button,
            styles.ButtonPrimary,
            pressed && { opacity: 0.85 },
          ]}
        >
          <Text style={styles.ButtonText}>Continue</Text>
        </Pressable>

        <Text style={styles.HintText}>
          Nothing is shared until you register, and an administrator still has to approve you.
        </Text>
      </ScrollView>
    </View>
  );
}
