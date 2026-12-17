import { useSafeAreaInsets } from "react-native-safe-area-context";

import { TAB_TOP_SPACING } from "../constants/layout";

/**
 * Top padding for the root tab screens: the safe-area inset plus the shared
 * tab gap, so every tab starts its first content at the same place and never
 * slides under the status bar.
 */
export function useTabTopPadding(): number {
  const insets = useSafeAreaInsets();
  return insets.top + TAB_TOP_SPACING;
}
