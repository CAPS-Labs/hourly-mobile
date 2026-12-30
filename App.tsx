import { StatusBar } from "expo-status-bar";
import { Dimensions, Platform } from "react-native";
import {
  SafeAreaProvider,
  initialWindowMetrics,
} from "react-native-safe-area-context";

import ErrorBoundary from "./src/components/ErrorBoundary";
import { ToastProvider } from "./src/components/Toast";
import { AppStateProvider } from "./src/context/AppStateContext";
import { AuthProvider } from "./src/context/AuthContext";
import { YearGoalProvider } from "./src/context/YearGoalContext";
import RootNavigation from "./src/navigation/RootNavigation";

/**
 * Root of the app: supplies the sign-in state and the shared organization
 * state, then hands off to the gate that decides between the auth screens and
 * the tab shell. Auth comes first because the app state reads the session to
 * know which member the tabs are acting as.
 */
// Web has no native window metrics, so start with zero insets (the same
// fallback React Navigation uses) and let the provider update them.
const fallbackMetrics = {
  frame: {
    x: 0,
    y: 0,
    width: Dimensions.get("window").width,
    height: Dimensions.get("window").height,
  },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

export default function App() {
  return (
    <ErrorBoundary>
      <SafeAreaProvider
        initialMetrics={
          Platform.OS === "web" || initialWindowMetrics == null
            ? fallbackMetrics
            : initialWindowMetrics
        }
      >
        <AuthProvider>
          <AppStateProvider>
            <YearGoalProvider>
              <ToastProvider>
                {/* The app is always dark, so keep the status-bar text light. */}
                <StatusBar style="light" />
                <RootNavigation />
              </ToastProvider>
            </YearGoalProvider>
          </AppStateProvider>
        </AuthProvider>
      </SafeAreaProvider>
    </ErrorBoundary>
  );
}
