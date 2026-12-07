import type { ReactNode } from "react";
import {
  ActivityIndicator,
  Pressable,
  type PressableProps,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text as RNText,
  type TextProps,
  type TextStyle,
  TextInput,
  type TextInputProps,
  View,
  type ViewProps,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { cardShadow, radius, space, useColors, withFont } from "@/lib/theme";

/** Text in the app's body font (Hind), with the weight picked from the style. */
export function Text({ style, ...rest }: TextProps) {
  return <RNText {...rest} style={withFont(style as TextStyle)} />;
}

/** Brand band (deep brown, cream text) that opens a screen, as on the website. */
export function Hero({
  title,
  subtitle,
  children,
}: {
  title: string;
  subtitle?: string;
  children?: ReactNode;
}) {
  const c = useColors();
  return (
    <View style={{ backgroundColor: c.brand, borderRadius: radius.lg, padding: space.xl, gap: space.sm }}>
      <RNText
        accessibilityRole="header"
        style={withFont({ color: c.onBrand, fontSize: 30, lineHeight: 34, fontWeight: "800" }, "display")}
      >
        {title}
      </RNText>
      {subtitle ? (
        <Text style={{ color: c.onBrandMuted, fontSize: 16, lineHeight: 23 }}>{subtitle}</Text>
      ) : null}
      {children}
    </View>
  );
}

/** Scrollable page with the app background, safe-area padding and optional pull-to-refresh. */
export function Screen({
  children,
  onRefresh,
  refreshing = false,
  testID,
}: {
  children: ReactNode;
  onRefresh?: () => void;
  refreshing?: boolean;
  testID?: string;
}) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  return (
    <ScrollView
      testID={testID}
      style={{ backgroundColor: c.background }}
      contentContainerStyle={{ padding: space.lg, paddingBottom: space.xxl + insets.bottom, gap: space.lg }}
      keyboardShouldPersistTaps="handled"
      refreshControl={
        onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} /> : undefined
      }
    >
      {children}
    </ScrollView>
  );
}

export function Heading({ children, level = 1, ...rest }: TextProps & { level?: 1 | 2 | 3 }) {
  const c = useColors();
  const size = level === 1 ? 28 : level === 2 ? 21 : 18;
  return (
    <RNText
      accessibilityRole="header"
      {...rest}
      style={withFont(
        [
          {
            color: c.text,
            fontSize: size,
            lineHeight: Math.round(size * 1.2),
            fontWeight: level === 1 ? "800" : "700",
          },
          rest.style as TextStyle,
        ],
        "display",
      )}
    >
      {children}
    </RNText>
  );
}

export function Body({ children, muted, ...rest }: TextProps & { muted?: boolean }) {
  const c = useColors();
  return (
    <Text
      {...rest}
      style={[{ color: muted ? c.textMuted : c.text, fontSize: 16, lineHeight: 23 }, rest.style]}
    >
      {children}
    </Text>
  );
}

export function Small({ children, ...rest }: TextProps) {
  const c = useColors();
  return (
    <Text {...rest} style={[{ color: c.textMuted, fontSize: 14, lineHeight: 20 }, rest.style]}>
      {children}
    </Text>
  );
}

export function Button({
  label,
  kind = "primary",
  busy,
  disabled,
  ...rest
}: Omit<PressableProps, "children"> & {
  label: string;
  kind?: "primary" | "secondary" | "danger";
  busy?: boolean;
}) {
  const c = useColors();
  const off = disabled || busy;
  const bg = kind === "primary" ? c.primary : kind === "danger" ? c.danger : c.surface;
  const fg = kind === "secondary" ? c.text : c.onPrimary;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!off, busy: !!busy }}
      disabled={off}
      {...rest}
      style={({ pressed }) => [
        styles.button,
        {
          backgroundColor: bg,
          borderColor: kind === "secondary" ? c.border : bg,
          opacity: off ? 0.6 : pressed ? 0.85 : 1,
        },
      ]}
    >
      {busy ? <ActivityIndicator color={fg} /> : null}
      <Text style={{ color: fg, fontSize: 17, fontWeight: "600" }}>{label}</Text>
    </Pressable>
  );
}

export function Card({ children, style, ...rest }: ViewProps) {
  const c = useColors();
  return (
    <View
      {...rest}
      style={[
        {
          backgroundColor: c.surface,
          borderColor: c.border,
          borderWidth: StyleSheet.hairlineWidth,
          borderRadius: radius.lg,
        },
        cardShadow,
        { padding: space.lg, gap: space.sm },
        style,
      ]}
    >
      {children}
    </View>
  );
}

export type Tone = "neutral" | "success" | "warning" | "info" | "danger";

export function Badge({ label, tone = "neutral" }: { label: string; tone?: Tone }) {
  const c = useColors();
  const color =
    tone === "success"
      ? c.success
      : tone === "warning"
        ? c.warning
        : tone === "info"
          ? c.info
          : tone === "danger"
            ? c.danger
            : c.textMuted;
  return (
    <View style={[styles.badge, { borderColor: color }]}>
      <Text style={{ color, fontSize: 13, fontWeight: "600" }}>{label}</Text>
    </View>
  );
}

/** Inline message. Errors are announced to screen readers. */
export function Notice({ children, tone = "info" }: { children: ReactNode; tone?: "info" | "error" }) {
  const c = useColors();
  const color = tone === "error" ? c.danger : c.info;
  return (
    <View
      accessibilityRole={tone === "error" ? "alert" : undefined}
      accessibilityLiveRegion={tone === "error" ? "assertive" : "polite"}
      style={{ borderLeftWidth: 4, borderColor: color, backgroundColor: c.surfaceMuted, padding: space.md }}
    >
      <Text style={{ color: c.text, fontSize: 15, lineHeight: 21 }}>{children}</Text>
    </View>
  );
}

export function Field({ label, help, ...rest }: TextInputProps & { label: string; help?: string }) {
  const c = useColors();
  return (
    <View style={{ gap: space.xs }}>
      <Text style={{ color: c.text, fontSize: 15, fontWeight: "600" }}>{label}</Text>
      <TextInput
        accessibilityLabel={label}
        accessibilityHint={help}
        placeholderTextColor={c.textMuted}
        {...rest}
        style={[
          styles.input,
          { color: c.text, borderColor: c.border, backgroundColor: c.surface },
          rest.style,
        ]}
      />
      {help ? <Small>{help}</Small> : null}
    </View>
  );
}

/** A row of choices (e.g. number of people, a day); the chosen one is marked for screen readers. */
export function Choices<T extends string | number>({
  label,
  options,
  value,
  onChange,
  render = String,
}: {
  label: string;
  options: readonly T[];
  value: T;
  onChange: (v: T) => void;
  render?: (v: T) => string;
}) {
  const c = useColors();
  return (
    <View style={{ gap: space.xs }}>
      <Text style={{ color: c.text, fontSize: 15, fontWeight: "600" }}>{label}</Text>
      <View accessibilityRole="radiogroup" accessibilityLabel={label} style={styles.wrap}>
        {options.map((o) => {
          const on = o === value;
          return (
            <Pressable
              key={String(o)}
              accessibilityRole="radio"
              accessibilityState={{ checked: on }}
              onPress={() => onChange(o)}
              style={[
                styles.chip,
                { borderColor: on ? c.primary : c.border, backgroundColor: on ? c.accentSoft : c.surface },
              ]}
            >
              <Text style={{ color: c.text, fontWeight: on ? "700" : "400", fontSize: 15 }}>{render(o)}</Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

export function Loading({ label }: { label: string }) {
  const c = useColors();
  return (
    <View accessibilityLabel={label} style={{ padding: space.xl, alignItems: "center", gap: space.sm }}>
      <ActivityIndicator color={c.primary} />
      <Small>{label}</Small>
    </View>
  );
}

const styles = StyleSheet.create({
  button: {
    minHeight: 52,
    borderRadius: radius.md,
    borderWidth: 1,
    paddingHorizontal: space.xl,
    alignItems: "center",
    justifyContent: "center",
    flexDirection: "row",
    gap: space.sm,
  },
  badge: {
    alignSelf: "flex-start",
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: space.sm,
    paddingVertical: 2,
  },
  input: {
    minHeight: 52,
    borderWidth: 2,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    fontSize: 16,
  },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  chip: {
    minHeight: 44,
    minWidth: 48,
    paddingHorizontal: space.md,
    borderWidth: 2,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
});
