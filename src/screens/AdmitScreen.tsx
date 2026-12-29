import React, { useEffect, useState } from "react";
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import type { NativeStackScreenProps } from "@react-navigation/native-stack";
import QRCode from "react-native-qrcode-svg";

import ConfirmDialog from "../components/ConfirmDialog";
import KeyboardDismissBar from "../components/KeyboardDismissBar";
import SignInCodeCard from "../components/SignInCodeCard";
import { useToast } from "../components/Toast";
import { Colors } from "../constants/colors";
import { KEYBOARD_EXTRA_INSET } from "../constants/keyboard";
import MessageScreen from "./errors/MessageScreen";
import { useAppState } from "../context/AppStateContext";
import { draftRepository } from "../data/draftRepository";
import useScrollToFocusedInput from "../hooks/useScrollToFocusedInput";
import useUnsavedChangesGuard from "../hooks/useUnsavedChangesGuard";
import { useAuth } from "../context/AuthContext";
import type { EnrollmentGrant } from "../data/enrollmentGrantRepository";
import { isAdmin } from "../domain/access";
import { formatCode } from "../domain/codes";
import type { RosterStackParamList } from "../navigation/RosterStack";

type Props = NativeStackScreenProps<RosterStackParamList, "Admit">;

const DURATIONS = [
  { minutes: 60, label: "1 hour" },
  { minutes: 240, label: "4 hours" },
  { minutes: 24 * 60, label: "24 hours" },
];

const DEFAULT_MINUTES = DURATIONS[0].minutes;
const DEFAULT_PLACES = "20";

type AdmitDraft = {
  minutes: number;
  placesInput: string;
};

/** Reads a saved room-code draft, ignoring anything that is not a valid form. */
function parseAdmitDraft(value: unknown): AdmitDraft | null {
  if (!value || typeof value !== "object") {
    return null;
  }

  const draft = value as Partial<AdmitDraft>;
  const minutesValid = DURATIONS.some((duration) => duration.minutes === draft.minutes);

  if (
    !minutesValid ||
    typeof draft.placesInput !== "string" ||
    draft.placesInput.length > 6
  ) {
    return null;
  }

  return { minutes: draft.minutes as number, placesInput: draft.placesInput };
}

/**
 * The door, in one place: a room code anyone can register with, the accounts
 * waiting on that code, and a single-use code for one person who is signed out.
 * There is no server here, so the code lives on this phone and the room admits
 * people on this phone only.
 */
export default function AdmitScreen({ navigation }: Props) {
  const {
    members,
    viewerId,
    viewerRole,
    addMember,
  } = useAppState();
  const {
    host,
    session,
    roomCode,
    makeRoomCode,
    closeRoomCode,
    waiting,
    refreshWaiting,
    decideRegistration,
    issueEnrollmentGrant,
  } = useAuth();
  const { showToast } = useToast();
  const { scrollRef, handleInputFocus } = useScrollToFocusedInput();

  const [minutes, setMinutes] = useState(DEFAULT_MINUTES);
  const [placesInput, setPlacesInput] = useState(DEFAULT_PLACES);

  const draftKey = `admit:${viewerId}`;

  useEffect(() => {
    let cancelled = false;

    draftRepository
      .load(draftKey, parseAdmitDraft)
      .then((draft) => {
        if (cancelled || !draft) {
          return;
        }

        setMinutes(draft.minutes);
        setPlacesInput(draft.placesInput);
      })
      .catch(() => undefined);

    return () => {
      cancelled = true;
    };
  }, [draftKey]);

  const { allowLeave, guard } = useUnsavedChangesGuard({
    dirty:
      !roomCode &&
      (minutes !== DEFAULT_MINUTES || placesInput !== DEFAULT_PLACES),
    title: "Unsaved room code settings",
    message:
      "The room code settings have changes that are not saved yet. Save a draft to keep them for later, discard them, or stay.",
    onSaveDraft: async () => {
      await draftRepository.save(draftKey, { minutes, placesInput });
      return null;
    },
    onDiscard: () => draftRepository.clear(draftKey),
  });
  const [makingRoom, setMakingRoom] = useState(false);
  const [roomError, setRoomError] = useState<string | null>(null);
  const [decidingId, setDecidingId] = useState<string | null>(null);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [grant, setGrant] = useState<EnrollmentGrant | null>(null);
  const [grantName, setGrantName] = useState("");
  const [grantError, setGrantError] = useState<string | null>(null);
  const [makingGrant, setMakingGrant] = useState(false);
  const [now, setNow] = useState(Date.now());
  const [decision, setDecision] = useState<{
    request: (typeof waiting)[number];
    status: "approved" | "denied";
  } | null>(null);
  const [deactivateOpen, setDeactivateOpen] = useState(false);

  // Someone can ask to join while this screen is open, so the list is read
  // again on a timer instead of only when the screen mounts. The timer runs
  // only while the screen has focus, so a screen behind another one is quiet.
  useEffect(() => {
    let tick: ReturnType<typeof setInterval> | null = null;

    const start = () => {
      stop();
      void refreshWaiting();
      tick = setInterval(() => void refreshWaiting(), 10_000);
    };

    const stop = () => {
      if (tick) {
        clearInterval(tick);
        tick = null;
      }
    };

    if (navigation.isFocused()) {
      start();
    }

    const unsubscribeFocus = navigation.addListener("focus", start);
    const unsubscribeBlur = navigation.addListener("blur", stop);

    return () => {
      unsubscribeFocus();
      unsubscribeBlur();
      stop();
    };
  }, [navigation, refreshWaiting]);

  // The room closes by itself; the countdown only has to stay roughly right.
  useEffect(() => {
    const tick = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(tick);
  }, []);

  if (!isAdmin(viewerRole)) {
    return (
      <MessageScreen
        title="Admins only"
        message="Only organization admins can make codes and admit people."
      />
    );
  }

  const places = Number(placesInput);
  const placesValid = Number.isInteger(places) && places > 0 && places <= 500;
  const siteHost = session?.host ?? host ?? "";
  const organizationName = session?.organization.name ?? "this organization";
  const minutesLeft = roomCode ? Math.max(0, Math.ceil((roomCode.expiresAt - now) / 60_000)) : 0;

  const makeRoom = async () => {
    if (!placesValid || makingRoom) {
      return;
    }

    setMakingRoom(true);
    setRoomError(null);

    try {
      const issued = await makeRoomCode(minutes, places);

      if (!issued) {
        setRoomError("Connect to a server before making a room code.");
        return;
      }

      setNow(Date.now());
      void draftRepository.clear(draftKey).catch(() => undefined);
      showToast("Room code generated. Show it at the door");
    } catch {
      setRoomError("The room code couldn't be generated. Try again.");
    } finally {
      setMakingRoom(false);
    }
  };

  const closeRoom = async () => {
    try {
      await closeRoomCode();
      showToast("Room code deactivated. This room is closed");
    } catch {
      showToast("The room code couldn't be deactivated. Try again", "error");
    }
  };

  const decide = async (request: (typeof waiting)[number], status: "approved" | "denied") => {
    if (decidingId) {
      return;
    }

    setDecidingId(request.id);

    try {
      // The roster is saved before the request is decided. A save that fails
      // leaves the request in the waiting list, so approving again retries it
      // instead of dropping someone the roster never kept.
      if (status === "approved") {
        const error = await addMember({
          id: request.userId,
          name: request.displayName,
          role: "member",
        });

        if (error) {
          showToast(`${request.displayName} was not added. ${error}`, "error");
          return;
        }
      }

      const decided = await decideRegistration(request.id, status);

      if (!decided) {
        showToast("That request is no longer waiting", "error");
        return;
      }

      if (status === "approved") {
        showToast(`${decided.displayName} is on the roster`);
      } else {
        showToast(`${decided.displayName}'s request was denied`);
      }
    } catch {
      showToast("That request couldn't be updated. Try again", "error");
    } finally {
      setDecidingId(null);
    }
  };

  const createGrant = async (member: (typeof members)[number]) => {
    setPickerOpen(false);
    setMakingGrant(true);
    setGrantError(null);

    try {
      const issued = await issueEnrollmentGrant({
        userId: member.id,
        displayName: member.name,
        role: member.role,
      });

      setGrant(issued);
      setGrantName(member.name);
      showToast(`Sign-in code made for ${member.name}`);
    } catch {
      setGrantError("The code couldn't be made. Try again.");
    } finally {
      setMakingGrant(false);
    }
  };

  return (
    <KeyboardAvoidingView
      style={styles.Screen}
      behavior="padding"
      keyboardVerticalOffset={KEYBOARD_EXTRA_INSET}
    >
      <ScrollView
        ref={scrollRef}
        style={{ flex: 1 }}
        contentContainerStyle={styles.Content}
        keyboardDismissMode="on-drag"
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
      >
        <Pressable
          onPress={() => navigation.goBack()}
          accessibilityRole="button"
          accessibilityLabel="Return to the roster"
          hitSlop={12}
          style={({ pressed }) => [styles.BackRow, pressed && { opacity: 0.7 }]}
        >
          <Text style={styles.BackText}>‹ Roster</Text>
        </Pressable>

        <Text style={styles.Title}>Admission</Text>
        <Text style={styles.Subtitle}>
          A room code lets someone register. A person code signs in one account that is already on
          the roster.
        </Text>

        <Text style={styles.SectionLabel}>Room code</Text>

        {!roomCode ? (
          <>
            <Text style={styles.SectionHint}>
              Anyone with this code can register. It cannot sign in an account that already exists.
            </Text>

            <Text style={styles.FieldLabel}>Open for</Text>
            <View style={styles.PillRow}>
              {DURATIONS.map((duration) => (
                <Pressable
                  key={duration.minutes}
                  onPress={() => setMinutes(duration.minutes)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: minutes === duration.minutes }}
                  accessibilityLabel={`Set room code duration to ${duration.label}`}
                  style={({ pressed }) => [
                    styles.Pill,
                    minutes === duration.minutes && styles.PillActive,
                    pressed && { opacity: 0.8 },
                  ]}
                >
                  <Text
                    style={[
                      styles.PillText,
                      minutes === duration.minutes && styles.PillTextActive,
                    ]}
                  >
                    {duration.label}
                  </Text>
                </Pressable>
              ))}
            </View>

            <Text style={styles.FieldLabel}>Places</Text>
            <TextInput
              value={placesInput}
              onChangeText={setPlacesInput}
              onFocus={handleInputFocus}
              placeholder="20"
              placeholderTextColor="#777"
              keyboardAppearance="dark"
              keyboardType="numeric"
              accessibilityLabel="Enter the number of places in this room"
              style={styles.FieldInput}
            />

            {!!roomError && <Text style={styles.Error}>{roomError}</Text>}

            <Pressable
              disabled={!placesValid || makingRoom || !siteHost}
              onPress={makeRoom}
              accessibilityRole="button"
              accessibilityLabel="Create a room code"
              style={({ pressed }) => [
                styles.PrimaryButton,
                (!placesValid || makingRoom || !siteHost) && styles.ButtonDisabled,
                pressed && { opacity: 0.85 },
              ]}
            >
              <Text style={styles.PrimaryButtonText}>
                {makingRoom ? "Making a code…" : "Make room code"}
              </Text>
            </Pressable>

            {!siteHost && (
              <Text style={styles.Hint}>Connect to an organization before making a room code.</Text>
            )}
          </>
        ) : (
          <View style={styles.CodeCard}>
            <View style={styles.QRWrap}>
              <QRCode
                value={`hourly-join:1?code=${roomCode.code}&host=${encodeURIComponent(siteHost)}`}
                size={168}
                backgroundColor="#ffffff"
                color="#000000"
              />
            </View>

            <Text style={styles.RoomCodeValue}>{formatCode(roomCode.code)}</Text>
            <Text style={styles.CodeMeta}>
              {minutesLeft > 0
                ? `Closes in ${minutesLeft} ${minutesLeft === 1 ? "minute" : "minutes"} · ${roomCode.places} ${roomCode.places === 1 ? "place" : "places"}`
                : `This code has closed · ${roomCode.places} ${roomCode.places === 1 ? "place" : "places"}`}
            </Text>
            <Text style={styles.CodeHint}>
              Show this code and QR code to whoever you want to register for {organizationName}.
              Both the QR code and the typed code can be used to register.
            </Text>

            <Pressable
              disabled={makingRoom}
              onPress={makeRoom}
              accessibilityRole="button"
              accessibilityLabel="Replace the room code with a new code"
              style={({ pressed }) => [
                styles.PrimaryButton,
                makingRoom && styles.ButtonDisabled,
                pressed && { opacity: 0.85 },
              ]}
            >
              <Text style={styles.PrimaryButtonText}>
                {makingRoom ? "Making a code…" : "Make a new code"}
              </Text>
            </Pressable>

            <Pressable
              onPress={() => setDeactivateOpen(true)}
              accessibilityRole="button"
              accessibilityLabel="Deactivate the current room code"
              style={({ pressed }) => [styles.GhostButton, pressed && { opacity: 0.8 }]}
            >
              <Text style={styles.GhostButtonText}>Deactivate this code</Text>
            </Pressable>
          </View>
        )}

        <Text style={styles.SectionLabel}>Waiting on you</Text>

        {waiting.length === 0 ? (
          <Text style={styles.SectionHint}>No one is waiting.</Text>
        ) : (
          waiting.map((request) => (
            <View key={request.id} style={styles.RequestRow}>
              <View style={styles.RequestMain}>
                <Text style={styles.RequestName}>{request.displayName}</Text>
                <Text style={styles.RequestMeta}>
                  {request.deviceLabel} · asked {waitingLabel(request.requestedAt)}
                </Text>
              </View>

              <View style={styles.RequestActions}>
                <Pressable
                  disabled={decidingId !== null}
                  onPress={() => setDecision({ request, status: "approved" })}
                  accessibilityRole="button"
                  accessibilityLabel={`Approve ${request.displayName}'s registration request`}
                  style={({ pressed }) => [
                    styles.ApproveButton,
                    decidingId !== null && styles.ButtonDisabled,
                    pressed && { opacity: 0.85 },
                  ]}
                >
                  {decidingId === request.id ? (
                    <ActivityIndicator color={Colors.text} />
                  ) : (
                    <Text style={styles.ApproveText}>Approve</Text>
                  )}
                </Pressable>

                <Pressable
                  disabled={decidingId !== null}
                  onPress={() => setDecision({ request, status: "denied" })}
                  accessibilityRole="button"
                  accessibilityLabel={`Deny ${request.displayName}'s registration request`}
                  style={({ pressed }) => [
                    styles.DenyButton,
                    decidingId !== null && styles.ButtonDisabled,
                    pressed && { opacity: 0.8 },
                  ]}
                >
                  <Text style={styles.DenyText}>Deny</Text>
                </Pressable>
              </View>
            </View>
          ))
        )}

        <Text style={styles.SectionLabel}>Sign-in code for one person</Text>
        <Text style={styles.SectionHint}>
          Use this when someone is signed out. It signs in only their account, works once, and
          expires an hour after it is made.
        </Text>

        {!!grantError && <Text style={styles.Error}>{grantError}</Text>}

        {!!grant && (
          <SignInCodeCard
            code={grant.code}
            personName={grantName}
            host={siteHost}
            meta="One use only · expires an hour after it was made"
            hint={`Read it aloud to ${grantName} or let them scan the QR code. Making another code replaces this one.`}
          />
        )}

        <Pressable
          disabled={makingGrant}
          onPress={() => setPickerOpen(true)}
          accessibilityRole="button"
          accessibilityLabel="Open the sign-in code recipient picker"
          style={({ pressed }) => [
            styles.PrimaryButton,
            makingGrant && styles.ButtonDisabled,
            pressed && { opacity: 0.85 },
          ]}
        >
          <Text style={styles.PrimaryButtonText}>
            {makingGrant ? "Making a code…" : grant ? "Make a code for someone else" : "Choose a person"}
          </Text>
        </Pressable>
      </ScrollView>
      <KeyboardDismissBar />
      {guard}

      <ConfirmDialog
        visible={decision !== null}
        title={decision?.status === "approved" ? "Approve registration?" : "Deny registration?"}
        message={
          decision
            ? decision.status === "approved"
              ? `Add ${decision.request.displayName} to ${organizationName}'s roster and approve their registration?`
              : `Deny ${decision.request.displayName}'s request to join ${organizationName}? They will not be admitted with this request.`
            : ""
        }
        confirmLabel={decision?.status === "approved" ? "Approve" : "Deny"}
        destructive={decision?.status === "denied"}
        onCancel={() => setDecision(null)}
        onConfirm={() => {
          const pending = decision;
          setDecision(null);

          if (pending) {
            void decide(pending.request, pending.status);
          }
        }}
      />

      <ConfirmDialog
        visible={deactivateOpen}
        title="Deactivate this code?"
        message="The room closes at once. Nobody new can register with this code."
        confirmLabel="Deactivate"
        destructive
        onCancel={() => setDeactivateOpen(false)}
        onConfirm={() => {
          setDeactivateOpen(false);
          void closeRoom();
        }}
      />

      <Modal
        visible={pickerOpen}
        transparent
        animationType="slide"
        onRequestClose={() => setPickerOpen(false)}
      >
        <Pressable style={styles.Backdrop} onPress={() => setPickerOpen(false)}>
          <Pressable style={styles.Sheet} onPress={() => undefined}>
            <Text style={styles.SheetTitle}>Sign in which person?</Text>

            <ScrollView style={styles.SheetList} showsVerticalScrollIndicator={false}>
              {members.map((member) => (
                <Pressable
                  key={member.id}
                  onPress={() => createGrant(member)}
                  accessibilityRole="button"
                  accessibilityLabel={`Create a sign-in code for ${member.name}`}
                  style={({ pressed }) => [styles.MemberRow, pressed && { opacity: 0.75 }]}
                >
                  <Text style={styles.MemberName}>{member.name}</Text>
                  <Text style={styles.MemberRole}>
                    {member.role === "admin" ? "Administrator" : "Member"}
                  </Text>
                </Pressable>
              ))}
            </ScrollView>

            <Pressable
              onPress={() => setPickerOpen(false)}
              accessibilityRole="button"
              accessibilityLabel="Cancel and close the recipient picker"
              style={({ pressed }) => [styles.GhostButton, pressed && { opacity: 0.8 }]}
            >
              <Text style={styles.GhostButtonText}>Cancel</Text>
            </Pressable>
          </Pressable>
        </Pressable>
      </Modal>
    </KeyboardAvoidingView>
  );
}

/** "12 min ago" — how long a request has been at the door. */
function waitingLabel(requestedAt: number): string {
  const minutes = Math.max(0, Math.round((Date.now() - requestedAt) / 60_000));

  if (minutes < 1) {
    return "just now";
  }

  if (minutes < 60) {
    return `${minutes} min ago`;
  }

  const hours = Math.round(minutes / 60);
  return `${hours} ${hours === 1 ? "hour" : "hours"} ago`;
}

const styles = StyleSheet.create({
  Screen: {
    flex: 1,
    backgroundColor: Colors.background,
  },
  Content: {
    paddingHorizontal: 20,
    paddingTop: 100,
    paddingBottom: 60,
  },
  BackRow: {
    marginBottom: 12,
  },
  BackText: {
    color: Colors.secondaryText,
    fontSize: 15,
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
  SectionLabel: {
    color: Colors.text,
    fontSize: 17,
    fontWeight: "700",
    marginTop: 28,
  },
  SectionHint: {
    color: Colors.secondaryText,
    fontSize: 13,
    lineHeight: 19,
    marginTop: 8,
  },
  FieldLabel: {
    color: Colors.secondaryText,
    fontSize: 13,
    marginTop: 16,
    marginBottom: 8,
  },
  FieldInput: {
    backgroundColor: "#1f1f1f",
    borderWidth: 1,
    borderColor: "#3a3a3a",
    borderRadius: 10,
    color: Colors.text,
    fontSize: 16,
    paddingHorizontal: 14,
    paddingVertical: 12,
  },
  PillRow: {
    flexDirection: "row",
    gap: 8,
  },
  Pill: {
    borderRadius: 999,
    borderWidth: 1,
    borderColor: "#3a3a3a",
    paddingHorizontal: 14,
    paddingVertical: 8,
  },
  PillActive: {
    backgroundColor: Colors.primary,
    borderColor: Colors.primary,
  },
  PillText: {
    color: Colors.secondaryText,
    fontSize: 13,
  },
  PillTextActive: {
    color: Colors.text,
    fontWeight: "600",
  },
  Error: {
    color: "#e28888",
    fontSize: 13,
    marginTop: 12,
  },
  Hint: {
    color: Colors.secondaryText,
    fontSize: 12,
    marginTop: 10,
  },
  PrimaryButton: {
    backgroundColor: Colors.primary,
    borderRadius: 10,
    alignItems: "center",
    paddingVertical: 14,
    paddingHorizontal: 20,
    marginTop: 16,
  },
  PrimaryButtonText: {
    color: Colors.text,
    fontSize: 15,
    fontWeight: "600",
  },
  ButtonDisabled: {
    opacity: 0.4,
  },
  GhostButton: {
    alignItems: "center",
    paddingVertical: 13,
    marginTop: 4,
  },
  GhostButtonText: {
    color: Colors.secondaryText,
    fontSize: 14,
  },
  CodeCard: {
    backgroundColor: Colors.card,
    borderRadius: 16,
    padding: 18,
    marginTop: 12,
    alignItems: "center",
  },
  QRWrap: {
    backgroundColor: "#ffffff",
    padding: 12,
    borderRadius: 12,
  },
  RoomCodeValue: {
    color: Colors.text,
    fontSize: 22,
    fontWeight: "700",
    letterSpacing: 2,
    marginTop: 16,
  },
  CodeMeta: {
    color: Colors.secondaryText,
    fontSize: 13,
    marginTop: 6,
    textAlign: "center",
  },
  CodeHint: {
    color: Colors.secondaryText,
    fontSize: 12,
    lineHeight: 18,
    marginTop: 10,
    textAlign: "center",
  },
  RequestRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: Colors.card,
    borderRadius: 12,
    padding: 14,
    marginTop: 10,
    gap: 12,
  },
  RequestMain: {
    flex: 1,
  },
  RequestName: {
    color: Colors.text,
    fontSize: 16,
    fontWeight: "600",
  },
  RequestMeta: {
    color: Colors.secondaryText,
    fontSize: 12,
    marginTop: 4,
  },
  RequestActions: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
  },
  ApproveButton: {
    backgroundColor: Colors.primary,
    borderRadius: 8,
    paddingHorizontal: 14,
    paddingVertical: 9,
    minWidth: 82,
    alignItems: "center",
  },
  ApproveText: {
    color: Colors.text,
    fontSize: 13,
    fontWeight: "600",
  },
  DenyButton: {
    borderWidth: 1,
    borderColor: "#4a4a4a",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  DenyText: {
    color: Colors.secondaryText,
    fontSize: 13,
  },
  Backdrop: {
    flex: 1,
    justifyContent: "flex-end",
    backgroundColor: "rgba(0, 0, 0, 0.6)",
  },
  Sheet: {
    backgroundColor: "#1b1b1b",
    borderTopLeftRadius: 18,
    borderTopRightRadius: 18,
    paddingHorizontal: 20,
    paddingTop: 20,
    paddingBottom: 28,
    maxHeight: "75%",
  },
  SheetTitle: {
    color: Colors.text,
    fontSize: 18,
    fontWeight: "700",
  },
  SheetList: {
    marginTop: 12,
  },
  MemberRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#2b2b2b",
  },
  MemberName: {
    color: Colors.text,
    fontSize: 15,
  },
  MemberRole: {
    color: Colors.secondaryText,
    fontSize: 12,
  },
});
