import { TAB_TOP_SPACING } from "../constants/layout";

/**
 * Top padding for the root tab screens, matching the fixed top offset used by
 * stack and auth screens so every screen starts its first content at the same
 * distance from the top.
 */
export function useTabTopPadding(): number {
  return TAB_TOP_SPACING;
}
