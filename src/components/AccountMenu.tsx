import React, { useState } from "react";
import { Modal, Platform, Pressable, StyleSheet, Switch, Text, View } from "react-native";

import TimeField from "./TimeField";
import { Colors } from "../constants/colors";
import { requestReminderPermission } from "../services/hourReminderNotifications";
import { useAuth } from "../context/AuthContext";
import { useAppState } from "../context/AppStateContext";

/** "Dee Okafor" becomes "DO"; a single word gives its first two letters. */
function initialsFor(name: string) {
  const parts = name.trim().split(/\s+/).filter(Boolean);

  if (parts.length === 0) {
    return "?";
  }

  if (parts.length === 1) {
    return parts[0].slice(0, 2).toUpperCase();
  }

  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

type AccountMenuProps = {
  /**
   * Home renders the avatar in its own scrolling header: a fixed control would
   * sit over the calendar's last column and swallow taps meant for a day.
   */
  inline?: boolean;
  /** Used by the tab shell while the Home tab, which draws its own, is focused. */
  hidden?: boolean;
};

/**
 * The account control for the signed-in shell: initials in the corner of every
 * tab, opening the session details and the way out. Without it the tabs have
 * no route back to the connect and sign-in screens.
 */
export default function AccountMenu({ inline = false, hidden = false }: AccountMenuProps) {
  const { session, signOut } = useAuth();
  const { viewerRole, reminderSettings, updateReminderSettings } = useAppState();
  const [open, setOpen] = useState(false);
  const [reminderMessage, setReminderMessage] = useState<string | null>(null);
  const [savingReminder, setSavingReminder] = useState(false);

  const openMenu = () => {
    setReminderMessage(null);
    setOpen(true);
  };

  // Permission is asked only when the member turns reminders on. A refusal
  // leaves the switch off and explains how to change it, and the app keeps
  // working as before.
  const toggleReminders = async (next: boolean) => {
    if (savingReminder) {
      return;
    }

    setReminderMessage(null);

    if (next) {
      setSavingReminder(true);
      const granted = await requestReminderPermission();
      setSavingReminder(false);

      if (!granted) {
        setReminderMessage(
          "Notifications are off for Hourly. Turn them on in your phone settings to get reminders."
        );
        return;
      }
    }

    setSavingReminder(true);
    const error = await updateReminderSettings({ ...reminderSettings, enabled: next });
    setSavingReminder(false);
    setReminderMessage(error);
  };

  const changeReminderTime = async (time: { hour: number; minute: number }) => {
    if (savingReminder) {
      return;
    }

    setSavingReminder(true);
    const error = await updateReminderSettings({
      ...reminderSettings,
      hour: time.hour,
      minute: time.minute,
    });
    setSavingReminder(false);
    setReminderMessage(error);
  };

  if (!session || hidden) {
    return null;
  }

  return (
    <>
      <Pressable
        onPress={openMenu}
        accessibilityRole="button"
        accessibilityLabel={`Open account menu for ${session.displayName}`}
        hitSlop={8}
        style={({ pressed }) => [
          styles.Avatar,
          inline && styles.AvatarInline,
          pressed && { opacity: 0.8 },
        ]}
      >
        <Text style={styles.AvatarText}>{initialsFor(session.displayName)}</Text>
      </Pressable>

      <Modal
        visible={open}
        transparent
        animationType="fade"
        onRequestClose={() => setOpen(false)}
      >
        <View style={styles.Backdrop}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => setOpen(false)}
            accessibilityRole="button"
            accessibilityLabel="Close account menu"
          />

          <View style={styles.Card} accessibilityViewIsModal>
            <Text style={styles.CardLabel}>Signed in as</Text>
            <Text style={styles.Name}>{session.displayName}</Text>
            <Text style={styles.Meta}>
              {viewerRole === "admin" ? "Administrator" : "Member"}
            </Text>
            <Text style={styles.Meta}>at {session.host}</Text>

            <View style={styles.Divider} />
            <Text style={styles.Meta}>{session.deviceLabel}</Text>

            <View style={styles.Divider} />
            <Text style={styles.CardLabel}>Log your hours reminder</Text>

            {Platform.OS === "web" ? (
              <Text style={styles.Meta}>
                Reminders work on phones. Open Hourly in Expo Go or the app on your phone.
              </Text>
            ) : (
              <>
                <View style={styles.SettingRow}>
                  <View style={styles.SettingText}>
                    <Text style={styles.SettingLabel}>Remind me</Text>
                    <Text style={styles.SettingHint}>
                      Only while you are behind, before the period ends.
                    </Text>
                  </View>
                  <Switch
                    value={reminderSettings.enabled}
                    onValueChange={toggleReminders}
                    disabled={savingReminder}
                    trackColor={{ false: "#3a3a3a", true: Colors.primary }}
                    thumbColor={reminderSettings.enabled ? Colors.text : "#d0d0d0"}
                    accessibilityRole="switch"
                    accessibilityLabel="Hour log reminders"
                    accessibilityState={{ checked: reminderSettings.enabled }}
                  />
                </View>

                {reminderSettings.enabled && (
                  <View style={styles.TimeRow}>
                    <Text style={styles.SettingLabel}>Time of day</Text>
                    <TimeField
                      value={{ hour: reminderSettings.hour, minute: reminderSettings.minute }}
                      onChange={changeReminderTime}
                      label="Reminder time"
                    />
                  </View>
                )}
              </>
            )}

            {!!reminderMessage && (
              <Text style={styles.ReminderMessage} accessibilityLiveRegion="polite">
                {reminderMessage}
              </Text>
            )}

            <Pressable
              onPress={signOut}
              accessibilityRole="button"
              accessibilityLabel="Sign out of Hourly"
              style={({ pressed }) => [
                styles.Button,
                styles.SignOutButton,
                pressed && { opacity: 0.85 },
              ]}
            >
              <Text style={styles.SignOutText}>Sign out</Text>
            </Pressable>

            <Pressable
              onPress={() => setOpen(false)}
              accessibilityRole="button"
              accessibilityLabel="Close account menu"
              style={({ pressed }) => [
                styles.Button,
                styles.CancelButton,
                pressed && { opacity: 0.85 },
              ]}
            >
              <Text style={styles.CancelText}>Cancel</Text>
            </Pressable>
          </View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  Avatar: {
    position: "absolute",
    top: 56,
    right: 20,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.12)",
    alignItems: "center",
    justifyContent: "center",
    zIndex: 10,
  },
  /** In flow, so the page scrolls the avatar away instead of under it. */
  AvatarInline: {
    position: "relative",
    top: 0,
    right: 0,
  },
  AvatarText: {
    color: Colors.text,
    fontSize: 13,
    fontWeight: "700",
    letterSpacing: 0.5,
  },
  Backdrop: {
    flex: 1,
    backgroundColor: "rgba(0, 0, 0, 0.65)",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  Card: {
    width: "100%",
    maxWidth: 340,
    backgroundColor: "#211F1F",
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.08)",
    padding: 22,
  },
  CardLabel: {
    color: Colors.secondaryText,
    fontSize: 11,
    fontWeight: "600",
    letterSpacing: 0.6,
    textTransform: "uppercase",
  },
  Name: {
    color: Colors.text,
    fontSize: 24,
    fontWeight: "700",
    letterSpacing: -0.4,
    marginTop: 6,
  },
  Meta: {
    color: Colors.secondaryText,
    fontSize: 13,
    marginTop: 4,
  },
  Divider: {
    height: 1,
    backgroundColor: "rgba(255, 255, 255, 0.08)",
    marginVertical: 16,
  },
  SettingRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    marginTop: 10,
  },
  SettingText: {
    flex: 1,
  },
  SettingLabel: {
    color: Colors.text,
    fontSize: 15,
    fontWeight: "600",
  },
  SettingHint: {
    color: Colors.secondaryText,
    fontSize: 12,
    lineHeight: 17,
    marginTop: 4,
  },
  TimeRow: {
    marginTop: 14,
    gap: 8,
  },
  ReminderMessage: {
    color: "#F0B4B4",
    fontSize: 12,
    lineHeight: 17,
    marginTop: 12,
  },
  Button: {
    paddingVertical: 14,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
  SignOutButton: {
    marginTop: 20,
    borderWidth: 1,
    borderColor: "rgba(214, 92, 92, 0.5)",
    backgroundColor: "rgba(214, 92, 92, 0.12)",
  },
  SignOutText: {
    color: "#F0B4B4",
    fontSize: 16,
    fontWeight: "600",
    letterSpacing: 0.3,
  },
  CancelButton: {
    marginTop: 10,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.14)",
  },
  CancelText: {
    color: Colors.secondaryText,
    fontSize: 16,
    fontWeight: "600",
    letterSpacing: 0.3,
  },
});
