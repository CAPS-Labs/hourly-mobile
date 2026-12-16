import React, { useCallback, useEffect, useRef, useState } from "react";
import {
  AccessibilityInfo,
  Animated,
  Easing,
  Image,
  Platform,
  StyleSheet,
  View,
  useWindowDimensions,
} from "react-native";

import { Colors } from "../constants/colors";

/** The loading animation picked on web with ?loading=1 or ?loading=2. */
export type LoadingVariant = 1 | 2;

/** Variant 2 is the default; on web, ?loading=1 still picks variant 1. */
const DEFAULT_LOADING_VARIANT: LoadingVariant = 2;

/** Minimum time the screen stays up, and the cap that ends it if something stalls. */
const MIN_VISIBLE_MS = 1300;
const EXIT_MS = 280;
const MAX_VISIBLE_MS = 2800;

/** Reduced motion skips the animation and shows the static logo briefly. */
const REDUCED_MIN_MS = 600;
const REDUCED_EXIT_MS = 180;

/** The light logo layers keep the source banner's 893 x 294 layout. */
const SOURCE_WIDTH = 893;
const SOURCE_HEIGHT = 294;
const HANDS_BOX = { left: 198, top: 55, size: 200 };
const LOGO_CENTER_X = SOURCE_WIDTH / 2;
const CLOCK_CENTER_X = 299.5;

const ASSETS = {
  fullLogo: require("../../assets/Hourly-Logo-Banner-Light.png"),
  baseLogo: require("../../assets/Hourly-Loading-Logo-Light.png"),
  clockFace: require("../../assets/Hourly-Loading-Clock-Light.png"),
  wordmark: require("../../assets/Hourly-Loading-Wordmark-Light.png"),
  hands: require("../../assets/Hourly-Loading-Hands.png"),
};

function variantFromQuery(): LoadingVariant {
  if (Platform.OS === "web" && typeof window !== "undefined") {
    const query = new URLSearchParams(window.location.search).get("loading");
    if (query === "1") {
      return 1;
    }
    if (query === "2") {
      return 2;
    }
  }

  return DEFAULT_LOADING_VARIANT;
}

type LoadingScreenProps = {
  /** True once the stored session has been read and the app gate can render. */
  ready: boolean;
  /** Removes the overlay once the screen has finished. */
  onDone: () => void;
};

export default function LoadingScreen({ ready, onDone }: LoadingScreenProps) {
  const { width } = useWindowDimensions();
  const [variant] = useState<LoadingVariant>(variantFromQuery);
  // Null until the system setting is read, so the animation waits for it.
  const [reduceMotion, setReduceMotion] = useState<boolean | null>(null);
  const [animationDone, setAnimationDone] = useState(false);
  const [exiting, setExiting] = useState(false);

  // Values used by one or the other variant. Initial values match the first
  // frame each variant needs before its animation starts.
  const logoOpacity = useRef(new Animated.Value(variant === 1 ? 0 : 1)).current;
  const logoTranslateY = useRef(new Animated.Value(0)).current;
  const logoTranslateX = useRef(new Animated.Value(0)).current;
  const wordmarkOpacity = useRef(new Animated.Value(variant === 2 ? 0 : 1)).current;
  const handsRotation = useRef(new Animated.Value(variant === 2 ? -540 : -14)).current;
  const progress = useRef(new Animated.Value(0)).current;
  const exitOpacity = useRef(new Animated.Value(1)).current;
  const exitScale = useRef(new Animated.Value(1)).current;

  const startedAt = useRef(Date.now()).current;
  const doneRef = useRef(false);
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  const finish = useCallback(() => {
    if (doneRef.current) {
      return;
    }

    doneRef.current = true;
    onDoneRef.current();
  }, []);

  // Geometry is taken from the shared banner layout, so the hands stay on the
  // clock hub at every screen width.
  const logoWidth = Math.min(width * 0.7, 300);
  const logoHeight = (logoWidth * SOURCE_HEIGHT) / SOURCE_WIDTH;
  const scale = logoWidth / SOURCE_WIDTH;
  const handsSize = HANDS_BOX.size * scale;
  const clockShift = (LOGO_CENTER_X - CLOCK_CENTER_X) * scale;
  const progressWidth = Math.min(logoWidth * 0.58, 190);
  const useNativeDriver = Platform.OS !== "web";
  const exitMs = reduceMotion ? REDUCED_EXIT_MS : EXIT_MS;
  const minMs = reduceMotion ? REDUCED_MIN_MS : MIN_VISIBLE_MS;

  // Read the system motion preference before starting. A failed read keeps the
  // normal animation, which is better than blocking the screen.
  useEffect(() => {
    let active = true;

    AccessibilityInfo.isReduceMotionEnabled()
      .then((enabled) => {
        if (active) {
          setReduceMotion(enabled);
        }
      })
      .catch(() => {
        if (active) {
          setReduceMotion(false);
        }
      });

    return () => {
      active = false;
    };
  }, []);

  // Hard cap: even if the session read or an animation callback stalls, the
  // loading screen removes itself and never blocks the app.
  useEffect(() => {
    const timer = setTimeout(finish, MAX_VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [finish]);

  // Run the picked entrance animation once the motion preference is known.
  useEffect(() => {
    if (reduceMotion === null) {
      return;
    }

    if (reduceMotion) {
      logoOpacity.setValue(1);
      logoTranslateY.setValue(0);
      logoTranslateX.setValue(0);
      wordmarkOpacity.setValue(1);
      handsRotation.setValue(0);
      progress.setValue(1);
      setAnimationDone(true);
      return;
    }

    let animation: ReturnType<typeof Animated.parallel>;

    if (variant === 1) {
      logoOpacity.setValue(0);
      logoTranslateY.setValue(18);
      logoTranslateX.setValue(0);
      wordmarkOpacity.setValue(1);
      handsRotation.setValue(-14);
      progress.setValue(0);

      animation = Animated.parallel([
        Animated.timing(logoOpacity, {
          toValue: 1,
          duration: 420,
          easing: Easing.out(Easing.cubic),
          useNativeDriver,
        }),
        Animated.timing(logoTranslateY, {
          toValue: 0,
          duration: 420,
          easing: Easing.out(Easing.cubic),
          useNativeDriver,
        }),
        Animated.sequence([
          Animated.delay(520),
          Animated.timing(handsRotation, {
            toValue: -7,
            duration: 110,
            easing: Easing.out(Easing.quad),
            useNativeDriver,
          }),
          Animated.delay(70),
          Animated.timing(handsRotation, {
            toValue: 0,
            duration: 120,
            easing: Easing.out(Easing.quad),
            useNativeDriver,
          }),
        ]),
        Animated.sequence([
          Animated.delay(280),
          Animated.timing(progress, {
            toValue: 1,
            duration: 800,
            easing: Easing.inOut(Easing.quad),
            // Width is a layout property, so this part stays on the JS driver.
            useNativeDriver: false,
          }),
        ]),
      ]);
    } else {
      logoOpacity.setValue(1);
      logoTranslateY.setValue(0);
      logoTranslateX.setValue(clockShift);
      wordmarkOpacity.setValue(0);
      handsRotation.setValue(-540);
      progress.setValue(1);

      animation = Animated.parallel([
        Animated.timing(handsRotation, {
          toValue: 0,
          duration: 900,
          easing: Easing.out(Easing.cubic),
          useNativeDriver,
        }),
        Animated.sequence([
          Animated.delay(340),
          Animated.timing(wordmarkOpacity, {
            toValue: 1,
            duration: 420,
            easing: Easing.out(Easing.cubic),
            useNativeDriver,
          }),
        ]),
        Animated.sequence([
          Animated.delay(300),
          Animated.timing(logoTranslateX, {
            toValue: 0,
            duration: 520,
            easing: Easing.out(Easing.cubic),
            useNativeDriver,
          }),
        ]),
      ]);
    }

    animation.start(({ finished }) => {
      if (finished) {
        setAnimationDone(true);
      }
    });

    return () => animation.stop();
    // The values are stable refs; geometry only changes when the window does.
  }, [
    clockShift,
    handsRotation,
    logoOpacity,
    logoTranslateX,
    logoTranslateY,
    progress,
    reduceMotion,
    useNativeDriver,
    variant,
    wordmarkOpacity,
  ]);

  // Start the exit once the animation is done and the session is restored,
  // but not before the minimum display time has passed.
  useEffect(() => {
    if (!ready || !animationDone || exiting) {
      return;
    }

    const wait = Math.max(0, minMs - (Date.now() - startedAt));
    const timer = setTimeout(() => setExiting(true), wait);

    return () => clearTimeout(timer);
  }, [animationDone, exiting, minMs, ready, startedAt]);

  // Fade the overlay away. Variant 2 also scales the screen up slightly. A
  // fallback timer covers a missed animation callback.
  useEffect(() => {
    if (!exiting) {
      return;
    }

    const steps: ReturnType<typeof Animated.timing>[] = [
      Animated.timing(exitOpacity, {
        toValue: 0,
        duration: exitMs,
        easing: Easing.inOut(Easing.quad),
        useNativeDriver,
      }),
    ];

    if (variant === 2 && !reduceMotion) {
      steps.push(
        Animated.timing(exitScale, {
          toValue: 1.035,
          duration: exitMs,
          easing: Easing.out(Easing.quad),
          useNativeDriver,
        })
      );
    }

    const animation = Animated.parallel(steps);
    const fallback = setTimeout(finish, exitMs + 150);

    animation.start(({ finished }) => {
      if (finished) {
        finish();
      }
    });

    return () => {
      animation.stop();
      clearTimeout(fallback);
    };
  }, [exitMs, exitOpacity, exitScale, exiting, finish, reduceMotion, useNativeDriver, variant]);

  const rotateHands = handsRotation.interpolate({
    inputRange: [-720, 720],
    outputRange: ["-720deg", "720deg"],
  });

  const handsStyle = [
    styles.Hands,
    {
      width: handsSize,
      height: handsSize,
      left: HANDS_BOX.left * scale,
      top: HANDS_BOX.top * scale,
      transform: [{ rotate: rotateHands }],
    },
  ];

  return (
    <Animated.View
      accessibilityLabel="Hourly is loading"
      pointerEvents="auto"
      style={[
        styles.Screen,
        { opacity: exitOpacity },
        variant === 2 ? { transform: [{ scale: exitScale }] } : null,
      ]}
    >
      {reduceMotion ? (
        <Image
          source={ASSETS.fullLogo}
          resizeMode="contain"
          style={{ width: logoWidth, height: logoHeight }}
        />
      ) : variant === 1 ? (
        <View style={styles.Column}>
          <Animated.View
            style={{
              width: logoWidth,
              height: logoHeight,
              opacity: logoOpacity,
              transform: [{ translateY: logoTranslateY }],
            }}
          >
            <Image
              source={ASSETS.baseLogo}
              resizeMode="contain"
              style={{ width: logoWidth, height: logoHeight }}
            />
            <Animated.Image source={ASSETS.hands} resizeMode="contain" style={handsStyle} />
          </Animated.View>

          <View style={[styles.ProgressTrack, { width: progressWidth }]}>
            <Animated.View
              style={[
                styles.ProgressFill,
                {
                  width: progress.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0, progressWidth],
                  }),
                },
              ]}
            />
          </View>
        </View>
      ) : (
        <Animated.View
          style={[
            styles.LogoFrame,
            {
              width: logoWidth,
              height: logoHeight,
              transform: [{ translateX: logoTranslateX }],
            },
          ]}
        >
          <Image
            source={ASSETS.clockFace}
            resizeMode="contain"
            style={[styles.Layer, { width: logoWidth, height: logoHeight }]}
          />
          <Animated.Image
            source={ASSETS.wordmark}
            resizeMode="contain"
            style={[
              styles.Layer,
              { width: logoWidth, height: logoHeight, opacity: wordmarkOpacity },
            ]}
          />
          <Animated.Image source={ASSETS.hands} resizeMode="contain" style={handsStyle} />
        </Animated.View>
      )}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  Screen: {
    position: "absolute",
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    zIndex: 10,
    elevation: 10,
    backgroundColor: Colors.background,
    alignItems: "center",
    justifyContent: "center",
  },
  Column: {
    alignItems: "center",
    justifyContent: "center",
  },
  LogoFrame: {
    position: "relative",
  },
  Layer: {
    position: "absolute",
    left: 0,
    top: 0,
  },
  Hands: {
    position: "absolute",
  },
  ProgressTrack: {
    height: 2,
    borderRadius: 999,
    marginTop: 18,
    backgroundColor: "rgba(255, 255, 255, 0.12)",
    overflow: "hidden",
  },
  ProgressFill: {
    height: 2,
    borderRadius: 999,
    backgroundColor: Colors.primary,
  },
});
