import { StatusBar } from "expo-status-bar";

import ErrorBoundary from "./src/components/ErrorBoundary";
import { ToastProvider } from "./src/components/Toast";
import { AppStateProvider } from "./src/context/AppStateContext";
import { AuthProvider } from "./src/context/AuthContext";
import RootNavigation from "./src/navigation/RootNavigation";

/**
 * Root of the app: supplies the sign-in state and the shared organization
 * state, then hands off to the gate that decides between the auth screens and
 * the tab shell. Auth comes first because the app state reads the session to
 * know which member the tabs are acting as.
 */
export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <AppStateProvider>
          <ToastProvider>
            {/* The app is always dark, so keep the status-bar text light. */}
            <StatusBar style="light" />
            <RootNavigation />
          </ToastProvider>
        </AppStateProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
