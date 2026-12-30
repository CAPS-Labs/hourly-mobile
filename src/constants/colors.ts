/**
 * The app's dark theme: every colour in the screens and components comes from
 * here, with the spacing and type scale new UI should use.
 */
export const Colors = {
  // Core palette.
  background: "rgb(22, 22, 22)",
  backgroundClear: "rgba(22, 22, 22, 0)",
  card: "#312d2d",
  primary: "rgb(54, 95, 49)",
  primaryClear: "rgba(54, 95, 49, 0)",
  text: "#FFFFFF",
  secondaryText: "#B0B0B0",

  // Text variants.
  textMuted: "#777",
  tabInactive: "#686868",
  success: "#8FD08A",
  successBright: "#9BD89B",
  danger: "#F0B4B4",
  dangerStrong: "#e28888",
  dangerInput: "#ff9e9e",

  // Accents.
  accentBlue: "#4A90E2",
  accentBlueSoft: "rgba(74, 144, 226, 0.18)",

  // Raised surfaces.
  surfaceRaised: "#1F1F1F",
  surfaceMenu: "#211F1F",
  surfaceSheet: "#1b1b1b",
  surfaceField: "#1f1f1f",
  fieldBorder: "#3a3a3a",
  fieldBorderMuted: "#4a4a4a",
  divider: "#2b2b2b",
  buttonNeutral: "#333",
  cardGradientEnd: "#292b30e8",

  // Translucent white fills.
  surfaceTint: "rgba(255, 255, 255, 0.03)",
  surfaceFaint: "rgba(255, 255, 255, 0.04)",
  surfaceSoft: "rgba(255, 255, 255, 0.05)",
  surfaceSubtle: "rgba(255, 255, 255, 0.06)",
  surfaceTrack: "rgba(255, 255, 255, 0.07)",
  surfaceBold: "rgba(255, 255, 255, 0.08)",

  // Translucent white borders.
  borderFaint: "rgba(255, 255, 255, 0.06)",
  borderSubtle: "rgba(255, 255, 255, 0.08)",
  borderLight: "rgba(255, 255, 255, 0.12)",
  border: "rgba(255, 255, 255, 0.14)",
  borderMedium: "rgba(255, 255, 255, 0.16)",
  borderStrong: "rgba(255, 255, 255, 0.2)",
  borderBold: "rgba(255, 255, 255, 0.24)",
  borderMuted: "rgba(176, 176, 176, 0.35)",

  // Success and notice surfaces.
  successSoft: "rgba(143, 208, 138, 0.14)",
  successBorderSoft: "rgba(143, 208, 138, 0.45)",
  successBorder: "rgba(143, 208, 138, 0.6)",
  successNotice: "rgba(143, 208, 138, 0.10)",
  successNoticeBorder: "rgba(143, 208, 138, 0.28)",

  // Danger and error surfaces.
  dangerSoft: "rgba(214, 92, 92, 0.14)",
  dangerSoftFaint: "rgba(214, 92, 92, 0.12)",
  dangerSoftBorder: "rgba(214, 92, 92, 0.35)",
  dangerBorder: "rgba(214, 92, 92, 0.5)",
  dangerBorderSoft: "rgba(240, 180, 180, 0.35)",
  dangerButton: "#7A2F2F",
  dangerButtonStrong: "#8E2F2F",
  toastSuccess: "#22301f",
  toastError: "#3a1f1f",
  toastErrorBorder: "#a04a4a",
  // Neutral toasts for outcomes that are neither a success nor an error, such
  // as a denied request or a removed member.
  toastNeutral: "#2a2a2a",
  toastNeutralBorder: "rgba(255, 255, 255, 0.24)",
  toastNeutralAction: "#FFFFFF",

  // Overlays and neutrals.
  backdrop: "rgba(0, 0, 0, 0.6)",
  backdropStrong: "rgba(0, 0, 0, 0.65)",
  backdropHeavy: "rgba(0, 0, 0, 0.7)",
  scannerOverlay: "rgba(22, 22, 22, 0.92)",
  shadow: "#000",
  black: "#000000",
  white: "#ffffff",
  calendarDot: "#E4E4E4",
};

/** The success colour with a variable opacity, for animated glows. */
export function successAlpha(opacity: number): string {
  return `rgba(143, 208, 138, ${opacity})`;
}

/** Spacing steps for padding, gaps and margins. */
export const Spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  xxxl: 32,
};

/** Type scale for text, from captions to page titles. */
export const FontSize = {
  caption: 11,
  small: 12,
  label: 13,
  body: 14,
  callout: 15,
  input: 16,
  title: 18,
  heading: 20,
  display: 28,
};
