import React, { useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";

import { Colors } from "../constants/colors";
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

const CARD_IN_MS = 150;
const CARD_OUT_MS = 120;
const AVATAR_OUT_MS = 100;
const AVATAR_IN_MS = 180;
const useNativeDriver = Platform.OS !== "web";

/**
 * The account control for the signed-in shell: initials fixed in the corner of
 * every screen, opening the session details and the way out. Without it the
 * tabs have no route back to the connect and sign-in screens.
 */
export default function AccountMenu() {
  const { session, signOut } = useAuth();
  const { viewerRole } = useAppState();
  const [modalVisible, setModalVisible] = useState(false);
  const [reduceMotion, setReduceMotion] = useState(false);
  const closing = useRef(false);

  const avatarOpacity = useRef(new Animated.Value(1)).current;
  const avatarScale = useRef(new Animated.Value(1)).current;
  const backdropOpacity = useRef(new Animated.Value(0)).current;
  const cardOpacity = useRef(new Animated.Value(0)).current;
  const cardScale = useRef(new Animated.Value(0.96)).current;

  useEffect(() => {
    let active = true;

    AccessibilityInfo.isReduceMotionEnabled().then((enabled) => {
      if (active) {
        setReduceMotion(enabled);
      }
    });

    const subscription = AccessibilityInfo.addEventListener(
      "reduceMotionChanged",
      setReduceMotion
    );

    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  if (!session) {
    return null;
  }

  const hideAvatar = () => {
    if (reduceMotion) {
      avatarOpacity.setValue(0);
      avatarScale.setValue(1);
      return;
    }

    Animated.parallel([
      Animated.timing(avatarOpacity, {
        toValue: 0,
        duration: AVATAR_OUT_MS,
        easing: Easing.out(Easing.quad),
        useNativeDriver,
      }),
      Animated.timing(avatarScale, {
        toValue: 0.9,
        duration: AVATAR_OUT_MS,
        easing: Easing.out(Easing.quad),
        useNativeDriver,
      }),
    ]).start();
  };

  const showAvatar = () => {
    if (reduceMotion) {
      avatarOpacity.setValue(1);
      avatarScale.setValue(1);
      return;
    }

    Animated.parallel([
      Animated.timing(avatarOpacity, {
        toValue: 1,
        duration: AVATAR_IN_MS,
        easing: Easing.out(Easing.cubic),
        useNativeDriver,
      }),
      Animated.timing(avatarScale, {
        toValue: 1,
        duration: AVATAR_IN_MS,
        easing: Easing.out(Easing.cubic),
        useNativeDriver,
      }),
    ]).start();
  };

  const openMenu = () => {
    if (modalVisible) {
      return;
    }

    closing.current = false;
    backdropOpacity.setValue(0);
    cardOpacity.setValue(0);
    cardScale.setValue(reduceMotion ? 1 : 0.96);
    hideAvatar();
    setModalVisible(true);
  };

  const animateCardIn = () => {
    if (reduceMotion) {
      backdropOpacity.setValue(1);
      cardOpacity.setValue(1);
      cardScale.setValue(1);
      return;
    }

    Animated.parallel([
      Animated.timing(backdropOpacity, {
        toValue: 1,
        duration: CARD_IN_MS,
        easing: Easing.out(Easing.quad),
        useNativeDriver,
      }),
      Animated.timing(cardOpacity, {
        toValue: 1,
        duration: CARD_IN_MS,
        easing: Easing.out(Easing.quad),
        useNativeDriver,
      }),
      Animated.timing(cardScale, {
        toValue: 1,
        duration: CARD_IN_MS,
        easing: Easing.out(Easing.cubic),
        useNativeDriver,
      }),
    ]).start();
  };

  const closeMenu = () => {
    if (closing.current) {
      return;
    }

    closing.current = true;

    if (reduceMotion) {
      setModalVisible(false);
      closing.current = false;
      showAvatar();
      return;
    }

    Animated.parallel([
      Animated.timing(backdropOpacity, {
        toValue: 0,
        duration: CARD_OUT_MS,
        easing: Easing.in(Easing.quad),
        useNativeDriver,
      }),
      Animated.timing(cardOpacity, {
        toValue: 0,
        duration: CARD_OUT_MS,
        easing: Easing.in(Easing.quad),
        useNativeDriver,
      }),
      Animated.timing(cardScale, {
        toValue: 0.98,
        duration: CARD_OUT_MS,
        easing: Easing.in(Easing.quad),
        useNativeDriver,
      }),
    ]).start(() => {
      setModalVisible(false);
      closing.current = false;
      showAvatar();
    });
  };

  return (
    <>
      <Animated.View
        pointerEvents={modalVisible ? "none" : "auto"}
        accessibilityElementsHidden={modalVisible}
        importantForAccessibility={modalVisible ? "no-hide-descendants" : "auto"}
        style={[
          styles.AvatarWrap,
          { opacity: avatarOpacity, transform: [{ scale: avatarScale }] },
        ]}
      >
        <Pressable
          onPress={openMenu}
          accessibilityRole="button"
          accessibilityLabel={`Open account menu for ${session.displayName}`}
          hitSlop={8}
          style={({ pressed }) => [styles.Avatar, pressed && { opacity: 0.8 }]}
        >
          <Text style={styles.AvatarText}>{initialsFor(session.displayName)}</Text>
        </Pressable>
      </Animated.View>

      <Modal
        visible={modalVisible}
        transparent
        animationType="none"
        onShow={animateCardIn}
        onRequestClose={closeMenu}
      >
        <View style={styles.ModalRoot}>
          <Animated.View
            pointerEvents="none"
            style={[StyleSheet.absoluteFill, styles.BackdropFill, { opacity: backdropOpacity }]}
          />
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={closeMenu}
            accessibilityRole="button"
            accessibilityLabel="Close account menu"
          />

          <Animated.View
            accessibilityViewIsModal
            style={[
              styles.Card,
              { opacity: cardOpacity, transform: [{ scale: cardScale }] },
            ]}
          >
            <Text style={styles.CardLabel}>Signed in as</Text>
            <Text style={styles.Name}>{session.displayName}</Text>
            <Text style={styles.Meta}>
              {viewerRole === "admin" ? "Administrator" : "Member"}
            </Text>
            <Text style={styles.Meta}>at {session.host}</Text>

            <View style={styles.Divider} />
            <Text style={styles.Meta}>{session.deviceLabel}</Text>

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
              onPress={closeMenu}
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
          </Animated.View>
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  AvatarWrap: {
    position: "absolute",
    top: 56,
    right: 20,
    width: 40,
    height: 40,
    zIndex: 10,
  },
  Avatar: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: "rgba(255, 255, 255, 0.12)",
    alignItems: "center",
    justifyContent: "center",
  },
  AvatarText: {
    color: Colors.text,
    fontSize: 13,
    fontWeight: "700",
    letterSpacing: 0.5,
  },
  ModalRoot: {
    flex: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  BackdropFill: {
    backgroundColor: "rgba(0, 0, 0, 0.65)",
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
