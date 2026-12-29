import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  Animated,
  Easing,
  LayoutChangeEvent,
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Switch,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { useIsFocused } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useReducedMotion } from "react-native-reanimated";

import { Colors } from "../constants/colors";
import {
  FLOATING_ACCOUNT_TOP_SPACING,
  TAB_TOP_SPACING,
} from "../constants/layout";
import SquishyPressable from "./SquishyPressable";
import TimeField from "./TimeField";
import { useAuth } from "../context/AuthContext";
import { useAppState } from "../context/AppStateContext";
import { requestReminderPermission } from "../services/hourReminderNotifications";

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

type Rect = { x: number; y: number; width: number; height: number };
type Stage = "closed" | "measuring" | "open" | "closing";

const AVATAR_SIZE = 40;
const CARD_MAX_WIDTH = 340;
const CARD_MARGIN = 24;
const CARD_RADIUS = 20;
const CARD_BORDER = 1;
const CARD_PADDING = 22;

/** Firm open spring for the morph: a small overshoot, then a quick settle. */
const MORPH_SPRING = { damping: 24, stiffness: 360, mass: 0.65 };
const MORPH_CLOSE_MS = 200;

/**
 * Root tab screens render an inline account icon; that icon reports when it is
 * focused so the tab shell hides its floating copy on those screens and keeps
 * it for stack screens.
 */
export const InlineAccountPresenceContext = createContext<
  React.Dispatch<React.SetStateAction<boolean>> | null
>(null);

function InlineAccountPresence() {
  const isFocused = useIsFocused();
  const setInlineVisible = useContext(InlineAccountPresenceContext);

  useLayoutEffect(() => {
    if (!isFocused || !setInlineVisible) {
      return;
    }

    setInlineVisible(true);
    return () => setInlineVisible(false);
  }, [isFocused, setInlineVisible]);

  return null;
}

type AccountMenuProps = {
  /**
   * Home renders the avatar in its own scrolling header: a fixed control would
   * sit over the calendar's last column and swallow taps meant for a day.
   */
  inline?: boolean;
  /** Used by the tab shell while a root tab draws its own inline account icon. */
  hidden?: boolean;
};

/**
 * The account control for the signed-in shell: initials in the corner of every
 * tab, opening the session details and the way out. Without it the tabs have
 * no route back to the connect and sign-in screens.
 *
 * Tapping the icon morphs the avatar itself into the account card: the same
 * 20px rounded shape grows from the icon's measured position to the card's
 * centered size while the backdrop fades in. Closing plays the shape back to
 * the icon. Reduced motion snaps to the end state.
 */
export default function AccountMenu({ inline = false, hidden = false }: AccountMenuProps) {
  const { session, signOut } = useAuth();
  const { viewerRole, reminderSettings, updateReminderSettings } = useAppState();
  const reduceMotion = useReducedMotion();
  const [reminderMessage, setReminderMessage] = useState<string | null>(null);
  const [savingReminder, setSavingReminder] = useState(false);
  const insets = useSafeAreaInsets();
  const { width: windowWidth, height: windowHeight } = useWindowDimensions();

  const [stage, setStageState] = useState<Stage>("closed");
  const stageRef = useRef<Stage>("closed");
  const setStage = useCallback((next: Stage) => {
    stageRef.current = next;
    setStageState(next);
  }, []);

  const iconRef = useRef<React.ComponentRef<typeof View>>(null);
  const sourceRef = useRef<Rect | null>(null);
  const pendingMeasureRef = useRef(false);
  const measureDoneRef = useRef(false);
  const measureTokenRef = useRef(0);
  const cardContentHeightRef = useRef<number | null>(null);
  const mountedRef = useRef(true);
  const animationRef = useRef<Animated.CompositeAnimation | null>(null);
  const lastWindowRef = useRef({ width: windowWidth, height: windowHeight });

  const left = useRef(new Animated.Value(0)).current;
  const top = useRef(new Animated.Value(0)).current;
  const width = useRef(new Animated.Value(AVATAR_SIZE)).current;
  const height = useRef(new Animated.Value(AVATAR_SIZE)).current;
  const progress = useRef(new Animated.Value(0)).current;
  const backdropOpacity = useRef(new Animated.Value(0)).current;
  const contentOpacity = useRef(new Animated.Value(0)).current;
  const initialsOpacity = useRef(new Animated.Value(1)).current;

  const cardWidth = Math.min(CARD_MAX_WIDTH, windowWidth - CARD_MARGIN * 2);
  const contentWidth = Math.max(1, cardWidth - CARD_BORDER * 2);

  const fallbackSource = useCallback((): Rect => {
    const anchorTop = inline
      ? insets.top + TAB_TOP_SPACING
      : insets.top + FLOATING_ACCOUNT_TOP_SPACING;

    return {
      x: windowWidth - 20 - AVATAR_SIZE,
      y: anchorTop,
      width: AVATAR_SIZE,
      height: AVATAR_SIZE,
    };
  }, [inline, insets.top, windowWidth]);

  const stopAnimations = useCallback(() => {
    animationRef.current?.stop();
    animationRef.current = null;
    left.stopAnimation();
    top.stopAnimation();
    width.stopAnimation();
    height.stopAnimation();
    progress.stopAnimation();
    backdropOpacity.stopAnimation();
    contentOpacity.stopAnimation();
    initialsOpacity.stopAnimation();
  }, [
    backdropOpacity,
    contentOpacity,
    height,
    initialsOpacity,
    left,
    progress,
    top,
    width,
  ]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      stopAnimations();
    };
  }, [stopAnimations]);

  useEffect(() => {
    if (!hidden && session) {
      return;
    }

    // Any measurement still in flight belongs to a menu that is now hidden.
    measureTokenRef.current += 1;
    pendingMeasureRef.current = false;

    if (stageRef.current !== "closed") {
      stopAnimations();
      setStage("closed");
    }
  }, [hidden, session, setStage, stopAnimations]);

  // Permission is asked only when the member turns reminders on. A refusal
  // keeps the switch off and explains how to change it; the app keeps working.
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

  // The open card is sized to its content. Growing or shrinking it (showing
  // the time picker, or a message) re-centers the card instead of clipping.
  const handleOpenContentLayout = (event: LayoutChangeEvent) => {
    if (stageRef.current !== "open") {
      return;
    }

    const contentHeight = event.nativeEvent.layout.height;

    if (cardContentHeightRef.current === contentHeight) {
      return;
    }

    cardContentHeightRef.current = contentHeight;
    const outerHeight = contentHeight + CARD_BORDER * 2;
    const targetTop = Math.max(0, (windowHeight - outerHeight) / 2);

    if (reduceMotion) {
      top.setValue(targetTop);
      height.setValue(outerHeight);
      return;
    }

    Animated.parallel([
      Animated.spring(top, {
        toValue: targetTop,
        ...MORPH_SPRING,
        useNativeDriver: false,
      }),
      Animated.spring(height, {
        toValue: outerHeight,
        ...MORPH_SPRING,
        useNativeDriver: false,
      }),
    ]).start();
  };

  const openMorph = () => {
    if (stageRef.current !== "closed" || pendingMeasureRef.current) {
      return;
    }

    setReminderMessage(null);
    pendingMeasureRef.current = true;
    const token = measureTokenRef.current + 1;
    measureTokenRef.current = token;

    const finishMeasurement = (rect?: Rect) => {
      if (!mountedRef.current || token !== measureTokenRef.current) {
        return;
      }

      pendingMeasureRef.current = false;

      if (stageRef.current !== "closed") {
        return;
      }

      const measured =
        rect && rect.width > 0 && rect.height > 0 ? rect : fallbackSource();

      sourceRef.current = measured;
      measureDoneRef.current = false;
      setStage("measuring");
    };

    let settled = false;
    let timer: ReturnType<typeof setTimeout> | null = setTimeout(() => {
      if (settled) {
        return;
      }
      settled = true;
      finishMeasurement();
    }, 100);

    const finish = (rect?: Rect) => {
      if (settled) {
        return;
      }
      settled = true;
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      finishMeasurement(rect);
    };

    const node = iconRef.current as unknown as {
      measureInWindow?: (
        callback: (x: number, y: number, width: number, height: number) => void
      ) => void;
      getBoundingClientRect?: () => {
        left: number;
        top: number;
        width: number;
        height: number;
      };
    } | null;

    try {
      if (node?.measureInWindow) {
        node.measureInWindow((x, y, w, h) => {
          finish({ x, y, width: w, height: h });
        });
      } else if (node?.getBoundingClientRect) {
        const rect = node.getBoundingClientRect();
        finish({
          x: rect.left,
          y: rect.top,
          width: rect.width,
          height: rect.height,
        });
      } else {
        finish();
      }
    } catch {
      finish();
    }
  };

  const handleMeasure = (event: LayoutChangeEvent) => {
    if (stageRef.current !== "measuring" || measureDoneRef.current) {
      return;
    }

    measureDoneRef.current = true;

    const source = sourceRef.current ?? fallbackSource();
    const contentHeight = event.nativeEvent.layout.height;
    cardContentHeightRef.current = contentHeight;
    const outerHeight = contentHeight + CARD_BORDER * 2;
    const target: Rect = {
      x: (windowWidth - cardWidth) / 2,
      y: (windowHeight - outerHeight) / 2,
      width: cardWidth,
      height: outerHeight,
    };

    stopAnimations();

    left.setValue(source.x);
    top.setValue(source.y);
    width.setValue(source.width);
    height.setValue(source.height);

    if (reduceMotion) {
      left.setValue(target.x);
      top.setValue(target.y);
      width.setValue(target.width);
      height.setValue(target.height);
      progress.setValue(1);
      backdropOpacity.setValue(1);
      contentOpacity.setValue(1);
      initialsOpacity.setValue(0);
      setStage("open");
      return;
    }

    progress.setValue(0);
    backdropOpacity.setValue(0);
    contentOpacity.setValue(0);
    initialsOpacity.setValue(1);
    setStage("open");

    const animation = Animated.parallel([
      Animated.timing(backdropOpacity, {
        toValue: 1,
        duration: 190,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }),
      Animated.spring(left, {
        toValue: target.x,
        ...MORPH_SPRING,
        useNativeDriver: false,
      }),
      Animated.spring(top, {
        toValue: target.y,
        ...MORPH_SPRING,
        useNativeDriver: false,
      }),
      Animated.spring(width, {
        toValue: target.width,
        ...MORPH_SPRING,
        useNativeDriver: false,
      }),
      Animated.spring(height, {
        toValue: target.height,
        ...MORPH_SPRING,
        useNativeDriver: false,
      }),
      Animated.timing(progress, {
        toValue: 1,
        duration: 220,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }),
      Animated.timing(contentOpacity, {
        toValue: 1,
        duration: 170,
        delay: 90,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }),
      Animated.timing(initialsOpacity, {
        toValue: 0,
        duration: 100,
        easing: Easing.out(Easing.quad),
        useNativeDriver: false,
      }),
    ]);

    animationRef.current = animation;
    animation.start(() => {
      if (animationRef.current === animation) {
        animationRef.current = null;
      }
    });
  };

  // Keep the open card centered when the window or screen changes size.
  useEffect(() => {
    const previous = lastWindowRef.current;
    lastWindowRef.current = { width: windowWidth, height: windowHeight };

    if (
      previous.width === windowWidth &&
      previous.height === windowHeight
    ) {
      return;
    }

    const contentHeight = cardContentHeightRef.current;

    if (stageRef.current !== "open" || contentHeight == null) {
      return;
    }

    const outerHeight = contentHeight + CARD_BORDER * 2;
    left.setValue((windowWidth - cardWidth) / 2);
    top.setValue((windowHeight - outerHeight) / 2);
    width.setValue(cardWidth);
    height.setValue(outerHeight);
  }, [windowWidth, windowHeight, cardWidth, left, top, width, height]);

  const closeMorph = () => {
    if (stageRef.current === "closed" || stageRef.current === "closing") {
      return;
    }

    if (stageRef.current === "measuring") {
      measureTokenRef.current += 1;
      pendingMeasureRef.current = false;
      setStage("closed");
      return;
    }

    stopAnimations();

    if (reduceMotion) {
      setStage("closed");
      return;
    }

    setStage("closing");

    const source = sourceRef.current ?? fallbackSource();

    const animation = Animated.parallel([
      Animated.timing(backdropOpacity, {
        toValue: 0,
        duration: 160,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: false,
      }),
      Animated.timing(left, {
        toValue: source.x,
        duration: MORPH_CLOSE_MS,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: false,
      }),
      Animated.timing(top, {
        toValue: source.y,
        duration: MORPH_CLOSE_MS,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: false,
      }),
      Animated.timing(width, {
        toValue: source.width,
        duration: MORPH_CLOSE_MS,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: false,
      }),
      Animated.timing(height, {
        toValue: source.height,
        duration: MORPH_CLOSE_MS,
        easing: Easing.inOut(Easing.cubic),
        useNativeDriver: false,
      }),
      Animated.timing(progress, {
        toValue: 0,
        duration: 180,
        easing: Easing.in(Easing.cubic),
        useNativeDriver: false,
      }),
      Animated.timing(contentOpacity, {
        toValue: 0,
        duration: 110,
        easing: Easing.in(Easing.quad),
        useNativeDriver: false,
      }),
      Animated.timing(initialsOpacity, {
        toValue: 1,
        duration: 150,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: false,
      }),
    ]);

    animationRef.current = animation;
    animation.start(({ finished }) => {
      if (animationRef.current === animation) {
        animationRef.current = null;
      }
      if (finished && mountedRef.current) {
        setStage("closed");
      }
    });
  };

  if (!session || hidden) {
    return null;
  }

  const initials = initialsFor(session.displayName);
  const anchorTop = inline
    ? insets.top + TAB_TOP_SPACING
    : insets.top + FLOATING_ACCOUNT_TOP_SPACING;

  const cardBackground = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [Colors.card, Colors.surfaceMenu],
  });
  const cardBorder = progress.interpolate({
    inputRange: [0, 1],
    outputRange: [Colors.borderLight, Colors.borderSubtle],
  });

  const cardContent = (
    <>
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
              trackColor={{ false: Colors.border, true: Colors.primary }}
              thumbColor={reminderSettings.enabled ? Colors.text : Colors.secondaryText}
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

      <SquishyPressable
        onPress={signOut}
        accessibilityRole="button"
        accessibilityLabel="Sign out of Hourly"
        style={[styles.Button, styles.SignOutButton]}
      >
        <Text style={styles.SignOutText}>Sign out</Text>
      </SquishyPressable>

      <SquishyPressable
        onPress={closeMorph}
        accessibilityRole="button"
        accessibilityLabel="Close account menu"
        style={[styles.Button, styles.CancelButton]}
      >
        <Text style={styles.CancelText}>Cancel</Text>
      </SquishyPressable>
    </>
  );

  const visible = stage !== "closed";
  const avatarHidden = stage === "open" || stage === "closing";

  return (
    <>
      {inline && <InlineAccountPresence />}

      <View
        ref={iconRef}
        collapsable={false}
        pointerEvents={avatarHidden ? "none" : "auto"}
        accessibilityElementsHidden={avatarHidden}
        importantForAccessibility={avatarHidden ? "no-hide-descendants" : "auto"}
        aria-hidden={avatarHidden}
        style={[
          styles.AvatarAnchor,
          { top: anchorTop },
          inline && styles.AvatarAnchorInline,
          avatarHidden && styles.AvatarHidden,
        ]}
      >
        <SquishyPressable
          onPress={openMorph}
          accessibilityRole="button"
          accessibilityLabel={`Open account menu for ${session.displayName}`}
          hitSlop={8}
          style={styles.Avatar}
          pressedScale={0.92}
        >
          <Text style={styles.AvatarText}>{initials}</Text>
        </SquishyPressable>
      </View>

      <Modal
        visible={visible}
        transparent
        animationType="none"
        onRequestClose={closeMorph}
      >
        <View
          pointerEvents={stage === "closing" ? "none" : "box-none"}
          style={styles.MorphRoot}
        >
          {stage === "measuring" && (
            <View
              pointerEvents="none"
              aria-hidden
              importantForAccessibility="no-hide-descendants"
              style={styles.MeasureBox}
            >
              <View
                style={[styles.CardContent, { width: contentWidth }]}
                onLayout={handleMeasure}
              >
                {cardContent}
              </View>
            </View>
          )}

          {(stage === "open" || stage === "closing") && (
            <>
              <Animated.View
                pointerEvents="none"
                style={[
                  StyleSheet.absoluteFill,
                  styles.Backdrop,
                  { opacity: backdropOpacity },
                ]}
              />

              <Pressable
                style={StyleSheet.absoluteFill}
                onPress={closeMorph}
                disabled={stage === "closing"}
                accessibilityRole="button"
                accessibilityLabel="Close account menu"
              />

              <Animated.View
                accessibilityViewIsModal
                style={[
                  styles.MorphCard,
                  {
                    left,
                    top,
                    width,
                    height,
                    backgroundColor: cardBackground,
                    borderColor: cardBorder,
                  },
                ]}
              >
                <Animated.View
                  pointerEvents={stage === "closing" ? "none" : "auto"}
                  onLayout={handleOpenContentLayout}
                  style={[
                    styles.CardContent,
                    { width: contentWidth, opacity: contentOpacity },
                  ]}
                >
                  {cardContent}
                </Animated.View>

                <Animated.View
                  pointerEvents="none"
                  style={[
                    StyleSheet.absoluteFill,
                    styles.InitialsOverlay,
                    { opacity: initialsOpacity },
                  ]}
                >
                  <Text style={styles.AvatarText}>{initials}</Text>
                </Animated.View>
              </Animated.View>
            </>
          )}
        </View>
      </Modal>
    </>
  );
}

const styles = StyleSheet.create({
  AvatarAnchor: {
    position: "absolute",
    right: 20,
    width: AVATAR_SIZE,
    height: AVATAR_SIZE,
    zIndex: 10,
  },
  /** In flow, so the header lays out around the avatar. */
  AvatarAnchorInline: {
    position: "relative",
    top: 0,
    right: 0,
  },
  /** The morph card is the avatar while it is open or shrinking back. */
  AvatarHidden: {
    opacity: 0,
  },
  Avatar: {
    width: AVATAR_SIZE,
    height: AVATAR_SIZE,
    borderRadius: CARD_RADIUS,
    backgroundColor: Colors.card,
    borderWidth: 1,
    borderColor: Colors.borderLight,
    alignItems: "center",
    justifyContent: "center",
  },
  AvatarText: {
    color: Colors.text,
    fontSize: 13,
    fontWeight: "700",
    letterSpacing: 0.5,
  },
  MorphRoot: {
    flex: 1,
  },
  MeasureBox: {
    position: "absolute",
    left: 0,
    top: 0,
    opacity: 0,
  },
  Backdrop: {
    backgroundColor: Colors.backdropStrong,
  },
  MorphCard: {
    position: "absolute",
    borderRadius: CARD_RADIUS,
    borderWidth: CARD_BORDER,
    overflow: "hidden",
  },
  CardContent: {
    padding: CARD_PADDING,
  },
  InitialsOverlay: {
    alignItems: "center",
    justifyContent: "center",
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
    backgroundColor: Colors.surfaceBold,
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
    color: Colors.danger,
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
    borderColor: Colors.dangerBorder,
    backgroundColor: Colors.dangerSoftFaint,
  },
  SignOutText: {
    color: Colors.danger,
    fontSize: 16,
    fontWeight: "600",
    letterSpacing: 0.3,
  },
  CancelButton: {
    marginTop: 10,
    borderWidth: 1,
    borderColor: Colors.border,
  },
  CancelText: {
    color: Colors.secondaryText,
    fontSize: 16,
    fontWeight: "600",
    letterSpacing: 0.3,
  },
});
