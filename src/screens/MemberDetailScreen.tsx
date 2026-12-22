import React, { useState } from "react";
import {
  FlatList,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";

import { Colors } from "../constants/colors";
import { KEYBOARD_EXTRA_INSET } from "../constants/keyboard";
import MessageScreen from "./errors/MessageScreen";
import { useAppState } from "../context/AppStateContext";
import { useAuth } from "../context/AuthContext";
import useScrollToFocusedInput from "../hooks/useScrollToFocusedInput";
import type { EnrollmentGrant } from "../data/enrollmentGrantRepository";
import { isAdmin } from "../domain/access";
import KeyboardDismissBar from "../components/KeyboardDismissBar";
import SignInCodeCard from "../components/SignInCodeCard";
import { useToast } from "../components/Toast";
import { loggedAtLabel } from "../domain/dates";
import type { RosterStackParamList } from "../navigation/RosterStack";

type Props = NativeStackScreenProps<RosterStackParamList, "MemberDetail">;

/**
 * One volunteer from the roster: their hours by project, what they logged
 * lately, and the admin actions on them — a role change, a project to run, or
 * removal from the organization. The member id never appears on screen.
 */
export default function MemberDetailScreen({ navigation, route }: Props) {
  const {
    organization,
    members,
    hoursFor,
    projects,
    membershipsOf,
    setCoordinator,
    setMemberRole,
    removeMember,
    viewerRole,
    viewerId,
  } = useAppState();

  const { host, session, issueEnrollmentGrant } = useAuth();
  const { showToast } = useToast();
  const { handleInputFocus } = useScrollToFocusedInput();

  const [removeOpen, setRemoveOpen] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [removeError, setRemoveError] = useState<string | null>(null);
  const [grant, setGrant] = useState<EnrollmentGrant | null>(null);
  const [grantError, setGrantError] = useState<string | null>(null);
  const [creatingGrant, setCreatingGrant] = useState(false);

  const closeRemove = () => {
    setRemoveOpen(false);
    setConfirmText("");
    setRemoveError(null);
  };

  const member = members.find((entry) => entry.id === route.params.userId);

  const back = (
    <Pressable
      onPress={() => navigation.goBack()}
      accessibilityRole="button"
      accessibilityLabel="Return to the roster"
      hitSlop={12}
      style={({ pressed }) => [styles.BackRow, pressed && { opacity: 0.7 }]}
    >
      <Text style={styles.BackText}>‹ Roster</Text>
    </Pressable>
  );

  if (!isAdmin(viewerRole)) {
    return (
      <MessageScreen
        title="Admins only"
        message="Only organization admins can manage volunteers."
        back={back}
      />
    );
  }

  if (!member) {
    return (
      <MessageScreen
        title="Volunteer unavailable"
        message="This person is no longer on the roster."
        back={back}
      />
    );
  }

  const entries = hoursFor(member.id);
  const totalHours = entries.reduce((sum, entry) => sum + entry.hours, 0);

  const byProject = entries.reduce<{ label: string; hours: number }[]>((rows, entry) => {
    const label =
      entry.projectName ||
      projects.find((project) => project.id === entry.projectId)?.name ||
      "Unposted project";
    const existing = rows.find((row) => row.label === label);

    if (existing) {
      existing.hours += entry.hours;
      return rows;
    }

    return [...rows, { label, hours: entry.hours }];
  }, []);

  const isCoordinator = (projectId: number) =>
    membershipsOf(member.id).some(
      (entry) => entry.projectId === projectId && entry.coordinator && entry.status === "approved"
    );

  const isSelf = member.id === viewerId;
  const canRemove = confirmText.trim().toLowerCase() === "confirm";
  const siteHost = session?.host ?? host ?? "";

  const createGrant = async () => {
    setCreatingGrant(true);
    setGrantError(null);

    try {
      const issued = await issueEnrollmentGrant({
        userId: member.id,
        displayName: member.name,
        role: member.role,
      });

      setGrant(issued);
      showToast(`Sign-in code made for ${member.name}`);
    } catch {
      setGrantError("The code couldn't be made. Try again.");
    } finally {
      setCreatingGrant(false);
    }
  };

  return (
    <View style={styles.Screen}>
      <FlatList
        style={{ flex: 1 }}
        contentContainerStyle={styles.Content}
        showsVerticalScrollIndicator={false}
        data={entries.slice(0, 6)}
        keyExtractor={(entry) => String(entry.id)}
        ListHeaderComponent={
          <>
        {back}

        <Text style={styles.Title}>{member.name}</Text>
        <Text style={styles.Subtitle}>
          {member.role === "admin" ? "Administrator" : "Volunteer"}
        </Text>

        <View style={styles.HoursCard}>
          <Text style={styles.HoursValue}>{totalHours}</Text>
          <Text style={styles.HoursLabel}>Hours logged</Text>
        </View>

        <Text style={styles.SectionLabel}>Hours by project</Text>

        {byProject.length === 0 ? (
          <Text style={styles.Empty}>No hours logged yet.</Text>
        ) : (
          <View style={styles.Card}>
            {byProject.map((row) => (
              <View key={row.label} style={styles.CardRow}>
                <Text style={styles.CardName}>{row.label}</Text>
                <Text style={styles.CardHours}>{row.hours} hrs</Text>
              </View>
            ))}
          </View>
        )}

        <Text style={styles.SectionLabel}>Recent submissions</Text>
          </>
        }
        ListEmptyComponent={<Text style={styles.Empty}>Nothing submitted yet.</Text>}
        renderItem={({ item: entry }) => {
          const label =
            entry.projectName ||
            projects.find((project) => project.id === entry.projectId)?.name ||
            "Unposted project";

          return (
            <View style={styles.Card}>
              <View style={styles.CardRow}>
                <Text style={styles.CardName}>{label}</Text>
                <Text style={styles.CardHours}>{entry.hours} hrs</Text>
              </View>
              <Text style={styles.EntryMeta}>{loggedAtLabel(entry.createdAt)}</Text>
              {!!entry.notes && <Text style={styles.EntryNotes}>{entry.notes}</Text>}
            </View>
          );
        }}
        ListFooterComponent={
          <>
        <Text style={styles.SectionLabel}>Project coordinator</Text>

        <Text style={styles.SectionHint}>
          Choose which project {member.name} runs. A coordinator can edit that project, its
          opportunities and its join requests, and is added to the project if they are not in it
          already.
        </Text>

        {projects.map((project) => {
          const coordinates = isCoordinator(project.id);

          return (
            <View key={project.id} style={styles.ActionRow}>
              <Text style={styles.ActionLabel}>{project.name}</Text>

              <Pressable
                onPress={() => setCoordinator(project.id, member.id, !coordinates)}
                accessibilityRole="button"
                accessibilityState={{ selected: coordinates }}
                accessibilityLabel={
                  coordinates
                    ? `Remove ${member.name} as coordinator of ${project.name}`
                    : `Set ${member.name} as coordinator of ${project.name}`
                }
                style={({ pressed }) => [
                  styles.ToggleButton,
                  coordinates && styles.ToggleButtonOn,
                  pressed && { opacity: 0.8 },
                ]}
              >
                <Text style={[styles.ToggleText, coordinates && styles.ToggleTextOn]}>
                  {coordinates ? "Stop coordinating" : "Make coordinator"}
                </Text>
              </Pressable>
            </View>
          );
        })}

        <Text style={styles.SectionLabel}>Sign-in code</Text>

        <Text style={styles.SectionHint}>
          {isSelf
            ? "If you are signed out, make a code and keep it somewhere safe. It signs in only your account, works once, and expires an hour after it is made."
            : `If ${member.name} is signed out, make a code and show it to them to scan or type. It signs in only their account, works once, and expires an hour after it is made.`}
        </Text>

        {!!grantError && <Text style={styles.CodeError}>{grantError}</Text>}

        {!!grant && (
          <SignInCodeCard
            code={grant.code}
            personName={member.name}
            host={siteHost}
            meta="One use only · expires an hour after it was made"
            hint={
              isSelf
                ? "Type or scan it to sign in. Making another code replaces this one."
                : `Read it aloud or let ${member.name} scan the QR code. Making another code replaces this one.`
            }
          />
        )}

        <Pressable
          disabled={creatingGrant}
          onPress={createGrant}
          accessibilityRole="button"
          accessibilityLabel={
            grant
              ? `Create a new sign-in code for ${member.name}`
              : `Create a sign-in code for ${member.name}`
          }
          style={({ pressed }) => [
            styles.CreateCodeButton,
            creatingGrant && styles.CreateCodeButtonDisabled,
            pressed && { opacity: 0.85 },
          ]}
        >
          <Text style={styles.CreateCodeText}>
            {creatingGrant ? "Making a code…" : grant ? "Create a new code" : "Create sign-in code"}
          </Text>
        </Pressable>

        {!isSelf && (
          <>
            <Text style={styles.SectionLabel}>Access</Text>

            <View style={styles.ActionRow}>
              <Text style={styles.ActionLabel}>Administrator</Text>

              <Pressable
                onPress={() =>
                  setMemberRole(member.id, member.role === "admin" ? "member" : "admin")
                }
                accessibilityRole="button"
                accessibilityState={{ selected: member.role === "admin" }}
                accessibilityLabel={
                  member.role === "admin"
                    ? `Remove ${member.name} as administrator`
                    : `Make ${member.name} an administrator`
                }
                style={({ pressed }) => [
                  styles.ToggleButton,
                  member.role === "admin" && styles.ToggleButtonOn,
                  pressed && { opacity: 0.8 },
                ]}
              >
                <Text
                  style={[styles.ToggleText, member.role === "admin" && styles.ToggleTextOn]}
                >
                  {member.role === "admin" ? "Remove administrator" : "Make administrator"}
                </Text>
              </Pressable>
            </View>

            <Pressable
              onPress={() => setRemoveOpen(true)}
              accessibilityRole="button"
              accessibilityLabel={`Remove ${member.name} from the organization`}
              style={({ pressed }) => [styles.DangerRow, pressed && { opacity: 0.8 }]}
            >
              <Text style={styles.DangerText}>Remove from organization</Text>
            </Pressable>
          </>
        )}

        {isSelf && (
          <Text style={styles.Note}>
            This is your own record. Another administrator has to change your role or remove you
            from the organization.
          </Text>
        )}
          </>
        }
      />

      <Modal
        visible={removeOpen}
        transparent
        animationType="fade"
        onRequestClose={closeRemove}
      >
        <KeyboardAvoidingView
          style={styles.ModalRoot}
          behavior="padding"
          keyboardVerticalOffset={KEYBOARD_EXTRA_INSET}
        >
          <View style={styles.ModalBackdrop}>
          <View style={styles.ModalCard}>
            <Text style={styles.ModalTitle}>Remove from organization?</Text>
            <Text style={styles.ModalBody}>
              Are you sure you want to remove {member.name} from {organization.name}? Their hours
              and project memberships go with them.
            </Text>

            <Text style={styles.ModalFieldLabel}>Type Confirm to continue</Text>
            <TextInput
              value={confirmText}
              onChangeText={setConfirmText}
              onFocus={handleInputFocus}
              placeholder="Confirm"
              placeholderTextColor="#777"
              keyboardAppearance="dark"
              autoCapitalize="none"
              autoCorrect={false}
              accessibilityLabel="Type 'Confirm' to enable removing this member"
              style={styles.ModalInput}
            />

            {removeError && <Text style={styles.ModalError}>{removeError}</Text>}

            <Pressable
              disabled={!canRemove}
              onPress={async () => {
                const error = await removeMember(member.id);

                // Nothing was removed if the hours could not be: stay here so
                // the admin can try again, rather than going back to a roster
                // that still holds the member's hours.
                if (error) {
                  setRemoveError(error);
                  return;
                }

                closeRemove();
                navigation.goBack();
              }}
              accessibilityRole="button"
              accessibilityLabel={`Remove ${member.name} from ${organization.name}`}
              style={({ pressed }) => [
                styles.ModalButton,
                styles.ModalDangerButton,
                !canRemove && styles.ModalButtonDisabled,
                pressed && { opacity: 0.85 },
              ]}
            >
              <Text style={styles.ModalDangerText}>Remove</Text>
            </Pressable>

            <Pressable
              onPress={closeRemove}
              accessibilityRole="button"
              accessibilityLabel="Cancel removal and keep this member"
              style={({ pressed }) => [
                styles.ModalButton,
                styles.ModalCancelButton,
                pressed && { opacity: 0.85 },
              ]}
            >
              <Text style={styles.ModalCancelText}>Cancel</Text>
            </Pressable>
          </View>
          </View>
          <KeyboardDismissBar />
        </KeyboardAvoidingView>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  Screen: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  Content: {
    paddingHorizontal: 20,
    paddingTop: 64,
    paddingBottom: 48,
  },
  BackRow: {
    alignSelf: "flex-start",
    marginBottom: 18,
  },
  BackText: {
    color: Colors.secondaryText,
    fontSize: 15,
    fontWeight: "600",
  },
  Title: {
    color: Colors.text,
    fontSize: 28,
    fontWeight: "700",
    letterSpacing: -0.5,
  },
  Subtitle: {
    color: Colors.secondaryText,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 8,
  },
  HoursCard: {
    alignSelf: "flex-start",
    backgroundColor: Colors.card,
    borderRadius: 16,
    paddingHorizontal: 22,
    paddingVertical: 14,
    marginTop: 18,
  },
  HoursValue: {
    color: Colors.text,
    fontSize: 34,
    fontWeight: "700",
    letterSpacing: -0.5,
  },
  HoursLabel: {
    color: Colors.secondaryText,
    fontSize: 12,
    fontWeight: "600",
    letterSpacing: 0.6,
    textTransform: "uppercase",
    marginTop: 2,
  },
  SectionLabel: {
    color: Colors.secondaryText,
    fontSize: 12,
    fontWeight: "600",
    letterSpacing: 0.6,
    textTransform: "uppercase",
    marginTop: 28,
    marginBottom: 10,
  },
  Empty: {
    color: Colors.secondaryText,
    fontSize: 14,
    lineHeight: 20,
  },
  Card: {
    backgroundColor: Colors.card,
    borderRadius: 14,
    paddingHorizontal: 16,
    paddingVertical: 12,
    marginBottom: 10,
  },
  CardRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 5,
  },
  CardName: {
    color: Colors.text,
    fontSize: 14,
    flexShrink: 1,
    paddingRight: 12,
  },
  CardHours: {
    color: Colors.text,
    fontSize: 14,
    fontWeight: "600",
  },
  EntryMeta: {
    color: Colors.secondaryText,
    fontSize: 12,
    marginTop: 6,
  },
  EntryNotes: {
    color: Colors.secondaryText,
    fontSize: 13,
    lineHeight: 18,
    marginTop: 4,
  },
  ActionRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: Colors.card,
    borderRadius: 14,
    paddingVertical: 16,
    paddingHorizontal: 16,
    marginBottom: 10,
  },
  ActionLabel: {
    color: Colors.text,
    fontSize: 15,
    fontWeight: "500",
    flexShrink: 1,
    paddingRight: 12,
  },
  SectionHint: {
    color: Colors.secondaryText,
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 12,
  },
  ToggleButton: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.2)",
    backgroundColor: "rgba(255, 255, 255, 0.05)",
    paddingVertical: 9,
    paddingHorizontal: 14,
    flexShrink: 0,
  },
  ToggleButtonOn: {
    borderColor: "rgba(143, 208, 138, 0.6)",
    backgroundColor: "rgba(143, 208, 138, 0.14)",
  },
  ToggleText: {
    color: Colors.text,
    fontSize: 13,
    fontWeight: "600",
  },
  ToggleTextOn: {
    color: "#8FD08A",
  },
  CodeError: {
    color: "#F0B4B4",
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 10,
  },
  CreateCodeButton: {
    borderRadius: 14,
    backgroundColor: "rgba(255, 255, 255, 0.08)",
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.14)",
    paddingVertical: 14,
    alignItems: "center",
    marginBottom: 10,
    marginTop: 10,
  },
  CreateCodeButtonDisabled: {
    opacity: 0.5,
  },
  CreateCodeText: {
    color: Colors.text,
    fontSize: 15,
    fontWeight: "600",
  },
  ModalRoot: {
    flex: 1,
  },
  ModalBackdrop: {
    flex: 1,
    justifyContent: "center",
    backgroundColor: "rgba(0, 0, 0, 0.7)",
    padding: 20,
  },
  ModalCard: {
    backgroundColor: "#1F1F1F",
    borderRadius: 20,
    padding: 20,
  },
  ModalTitle: {
    color: Colors.text,
    fontSize: 20,
    fontWeight: "700",
  },
  ModalBody: {
    color: Colors.secondaryText,
    fontSize: 14,
    lineHeight: 20,
    marginTop: 10,
  },
  ModalFieldLabel: {
    color: Colors.secondaryText,
    fontSize: 12,
    fontWeight: "600",
    letterSpacing: 0.6,
    textTransform: "uppercase",
    marginTop: 18,
    marginBottom: 8,
  },
  ModalInput: {
    backgroundColor: Colors.card,
    color: Colors.text,
    fontSize: 15,
    paddingHorizontal: 16,
    paddingVertical: 14,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.08)",
  },
  ModalError: {
    color: "#F0B4B4",
    fontSize: 13,
    lineHeight: 18,
    marginTop: 12,
  },
  ModalButton: {
    paddingVertical: 14,
    borderRadius: 999,
    alignItems: "center",
    marginTop: 12,
  },
  ModalDangerButton: {
    backgroundColor: "#8E2F2F",
    marginTop: 16,
  },
  ModalButtonDisabled: {
    opacity: 0.4,
  },
  ModalCancelButton: {
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.14)",
  },
  ModalDangerText: {
    color: "#FFFFFF",
    fontSize: 15,
    fontWeight: "700",
  },
  ModalCancelText: {
    color: Colors.secondaryText,
    fontSize: 15,
    fontWeight: "600",
  },
  DangerRow: {
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "rgba(214, 92, 92, 0.5)",
    paddingVertical: 15,
    alignItems: "center",
    marginTop: 6,
  },
  DangerText: {
    color: "#F0B4B4",
    fontSize: 14,
    fontWeight: "600",
  },
  Note: {
    color: Colors.secondaryText,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 24,
  },
});
