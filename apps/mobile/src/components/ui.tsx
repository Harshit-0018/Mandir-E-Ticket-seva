import { selection, useReducedMotion } from "@/lib/motion";
import type { MessageKey } from "@mds/i18n";
import { type ComponentRef, type ReactNode, type RefObject, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  type DimensionValue,
  Platform,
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
import { useI18n } from "@/lib/i18n";
import { focusedInputBottom, useKeyboardOverlap, useKeyboardTop } from "@/lib/keyboard";
import { cardShadow, radius, space, TOUCH, useColors, withFont } from "@/lib/theme";

/** Text in the app's body font (Hind), with the weight picked from the style. */
export function Text({ style, ...rest }: TextProps) {
  return <RNText {...rest} style={withFont(style as TextStyle)} />;
}

/** Screen opening, as on the website: a short brass rule, serif title and muted subtitle (no dark band). */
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
    <View
      style={{
        borderBottomColor: c.border,
        borderBottomWidth: StyleSheet.hairlineWidth,
        paddingBottom: space.lg,
        gap: space.sm,
      }}
    >
      <View style={{ width: 28, height: 1, backgroundColor: c.accent }} />
      <RNText
        accessibilityRole="header"
        style={withFont({ color: c.text, fontSize: 30, lineHeight: 37, fontWeight: "700" }, "display")}
      >
        {title}
      </RNText>
      {subtitle ? <Text style={{ color: c.textMuted, fontSize: 16, lineHeight: 23 }}>{subtitle}</Text> : null}
      {children}
    </View>
  );
}

/**
 * Scrollable page with the app background, safe-area padding and optional pull-to-refresh. When the keyboard
 * opens it adds room below the content and scrolls the focused field into view, so typing is never hidden.
 */
export function Screen({
  children,
  onRefresh,
  refreshing = false,
  testID,
  footer,
  onScrollY,
  scrollRef,
  topInset = false,
}: {
  children: ReactNode;
  onRefresh?: () => void;
  refreshing?: boolean;
  testID?: string;
  /** Pinned below the scrolling content (e.g. the temple page's Book button). */
  footer?: ReactNode;
  onScrollY?: (y: number) => void;
  scrollRef?: RefObject<ComponentRef<typeof ScrollView> | null>;
  /** Pad for the status bar (screens without a title bar). */
  topInset?: boolean;
}) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  const frame = useRef<ComponentRef<typeof View>>(null);
  const ownScroller = useRef<ComponentRef<typeof ScrollView>>(null);
  const scroller = scrollRef ?? ownScroller;
  const offset = useRef(0);
  const keyboardTop = useKeyboardTop();
  const overlap = useKeyboardOverlap(frame);

  useEffect(() => {
    if (keyboardTop === null || overlap === 0) return;
    // Wait a frame for the extra room to be laid out, then lift the focused field above the keyboard.
    const timer = setTimeout(() => {
      void focusedInputBottom().then((bottom) => {
        if (bottom === null) return;
        const hidden = bottom + space.xl - keyboardTop;
        if (hidden > 0) scroller.current?.scrollTo({ y: offset.current + hidden, animated: true });
      });
    }, 60);
    return () => clearTimeout(timer);
  }, [keyboardTop, overlap, scroller]);

  return (
    <View
      ref={frame}
      style={{ flex: 1, backgroundColor: c.background, paddingTop: topInset ? insets.top : 0 }}
    >
      <ScrollView
        ref={scroller}
        testID={testID}
        style={{ backgroundColor: c.background }}
        contentContainerStyle={{
          padding: space.lg,
          paddingBottom: (footer ? space.lg : space.xxl + insets.bottom) + overlap,
          gap: space.lg,
        }}
        keyboardShouldPersistTaps="handled"
        scrollEventThrottle={32}
        onScroll={(e) => {
          offset.current = e.nativeEvent.contentOffset.y;
          onScrollY?.(offset.current);
        }}
        refreshControl={
          onRefresh ? <RefreshControl refreshing={refreshing} onRefresh={onRefresh} /> : undefined
        }
      >
        {children}
      </ScrollView>
      {footer && overlap === 0 ? (
        <View
          style={{
            paddingHorizontal: space.lg,
            paddingTop: space.md,
            paddingBottom: space.md + insets.bottom,
            backgroundColor: c.surface,
            borderTopWidth: StyleSheet.hairlineWidth,
            borderColor: c.border,
          }}
        >
          {footer}
        </View>
      ) : null}
    </View>
  );
}

/** Grey placeholder blocks shown while something loads, shaped like what is coming. */
export function Skeleton({ label, kind = "cards" }: { label: string; kind?: "cards" | "page" | "rows" }) {
  const c = useColors();
  const reduced = useReducedMotion();
  const pulse = useRef(new Animated.Value(0.55)).current;
  useEffect(() => {
    if (reduced) {
      pulse.setValue(1);
      return;
    }
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1, duration: 700, useNativeDriver: Platform.OS !== "web" }),
        Animated.timing(pulse, { toValue: 0.55, duration: 700, useNativeDriver: Platform.OS !== "web" }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [pulse, reduced]);
  const block = (h: number, w: DimensionValue = "100%", r: number = radius.md) => (
    <View style={{ height: h, width: w, borderRadius: r, backgroundColor: c.surfaceMuted }} />
  );
  return (
    <Animated.View
      accessibilityRole="progressbar"
      accessibilityLabel={label}
      style={{ opacity: pulse, gap: space.lg }}
    >
      {kind === "page" && (
        <>
          {block(220, "100%", radius.lg)}
          {block(30, "80%")}
          {block(16, "45%")}
          {block(52)}
          {block(120, "100%", radius.lg)}
        </>
      )}
      {kind === "cards" &&
        [0, 1].map((i) => (
          <View
            key={i}
            style={{
              gap: space.sm,
              backgroundColor: c.surface,
              borderRadius: radius.lg,
              paddingBottom: space.lg,
            }}
          >
            {block(170, "100%", radius.lg)}
            <View style={{ paddingHorizontal: space.lg, gap: space.sm }}>
              {block(22, "70%")}
              {block(14, "40%")}
              {block(14, "90%")}
            </View>
          </View>
        ))}
      {kind === "rows" &&
        [0, 1, 2].map((i) => (
          <View
            key={i}
            style={{
              flexDirection: "row",
              gap: space.md,
              backgroundColor: c.surface,
              borderRadius: radius.lg,
              padding: space.md,
            }}
          >
            {block(64, 56)}
            <View style={{ flex: 1, gap: space.sm }}>
              {block(14, "35%")}
              {block(20, "80%")}
              {block(14, "50%")}
            </View>
          </View>
        ))}
    </Animated.View>
  );
}

export function Heading({ children, level = 1, ...rest }: TextProps & { level?: 1 | 2 | 3 }) {
  const c = useColors();
  const size = level === 1 ? 26 : level === 2 ? 22 : 18;
  return (
    <RNText
      accessibilityRole="header"
      {...rest}
      style={withFont(
        [
          {
            color: c.text,
            fontSize: size,
            lineHeight: Math.round(size * 1.25),
            fontWeight: "700",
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

/**
 * A list of plain navigation rows (label + arrow) inside one bordered box, as on the website's quick
 * actions: for second-level actions, instead of a grid of equal buttons whose labels wrap unevenly.
 */
export function ActionList({
  items,
}: {
  items: { label: string; onPress: () => void; hint?: string; role?: "link" | "button" }[];
}) {
  const c = useColors();
  return (
    <View
      style={{
        borderColor: c.border,
        borderWidth: StyleSheet.hairlineWidth,
        borderRadius: radius.lg,
        backgroundColor: c.surface,
        overflow: "hidden",
      }}
    >
      {items.map((it, i) => (
        <Pressable
          key={it.label}
          accessibilityRole={it.role ?? "button"}
          accessibilityHint={it.hint}
          onPress={it.onPress}
          style={({ pressed }) => ({
            minHeight: TOUCH + 4,
            paddingHorizontal: space.md,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "space-between",
            gap: space.sm,
            borderTopColor: c.border,
            borderTopWidth: i === 0 ? 0 : StyleSheet.hairlineWidth,
            backgroundColor: pressed ? c.surfaceMuted : "transparent",
          })}
        >
          <Text style={{ color: c.text, fontSize: 16, fontWeight: "600", flexShrink: 1 }}>{it.label}</Text>
          <Text
            style={{ color: c.primary, fontSize: 18 }}
            accessibilityElementsHidden
            importantForAccessibility="no"
          >
            →
          </Text>
        </Pressable>
      ))}
    </View>
  );
}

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
    <View style={[styles.badge, { backgroundColor: soft(color) }]}>
      <Text style={{ color, fontSize: 12, fontWeight: "600" }}>{label}</Text>
    </View>
  );
}

/** A faint tint of a token colour, for calm badge backgrounds. */
function soft(hex: string): string {
  return /^#[0-9a-f]{6}$/i.test(hex) ? `${hex}1F` : "transparent";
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
              aria-checked={on}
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

/** After this long, say why: the free server may be starting up (ADR-056). */
const SLOW_MS = 6000;

export function Loading({ label }: { label: string }) {
  const c = useColors();
  const { t } = useI18n();
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const id = setTimeout(() => setSlow(true), SLOW_MS);
    return () => clearTimeout(id);
  }, []);
  return (
    <View accessibilityLabel={label} style={{ padding: space.xl, alignItems: "center", gap: space.sm }}>
      <ActivityIndicator color={c.primary} />
      <Small>{label}</Small>
      {slow && (
        <Small style={{ textAlign: "center" }} accessibilityLiveRegion="polite">
          {t("app.slowStart")}
        </Small>
      )}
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
    borderRadius: 999,
    paddingHorizontal: space.sm + 2,
    paddingVertical: 3,
  },
  input: {
    minHeight: 52,
    borderWidth: 1,
    borderRadius: radius.md,
    paddingHorizontal: space.md,
    fontSize: 16,
  },
  wrap: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  chip: {
    minHeight: 48,
    minWidth: 48,
    paddingHorizontal: space.md,
    borderWidth: 2,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
  },
});

/** A row of section buttons that scrolls sideways (temple sections, months); the chosen one is filled. */
export function SegmentTabs<T extends string | number>({
  label,
  items,
  value,
  onChange,
  grid = false,
  wrap = false,
}: {
  label: string;
  items: readonly { key: T; label: string; hint?: string }[];
  value: T;
  onChange: (v: T) => void;
  /** Lay the options out on as many lines as needed, so every one is visible (no sideways scrolling). */
  grid?: boolean;
  wrap?: boolean;
}) {
  const c = useColors();
  const ref = useRef<ComponentRef<typeof ScrollView>>(null);
  const xs = useRef(new Map<string, number>());
  // Keep the chosen item in view (e.g. December when the year opens on the current month).
  useEffect(() => {
    const x = xs.current.get(String(value));
    if (x !== undefined) ref.current?.scrollTo({ x: Math.max(0, x - 24), animated: true });
  }, [value]);
  const options = items.map((it) => {
    const on = it.key === value;
    return (
      <Pressable
        key={String(it.key)}
        accessibilityRole="tab"
        aria-selected={on}
        accessibilityState={{ selected: on }}
        onPress={() => {
          if (!on) selection();
          onChange(it.key);
        }}
        onLayout={(e) => {
          xs.current.set(String(it.key), e.nativeEvent.layout.x);
          if (it.key === value)
            ref.current?.scrollTo({ x: Math.max(0, e.nativeEvent.layout.x - 24), animated: false });
        }}
        style={{
          ...(grid ? { flexBasis: "46%" as const, flexGrow: 1 } : {}),
          minHeight: 48,
          paddingHorizontal: space.lg,
          borderRadius: radius.md,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: on ? c.primary : c.surface,
          borderWidth: on ? 0 : 1,
          borderColor: c.border,
        }}
      >
        <Text style={{ color: on ? c.onPrimary : c.text, fontWeight: "600", fontSize: 15 }}>{it.label}</Text>
        {it.hint ? (
          <Text style={{ color: on ? c.onPrimary : c.textMuted, fontSize: 12 }}>{it.hint}</Text>
        ) : null}
      </Pressable>
    );
  });
  if (wrap)
    return (
      <View
        accessibilityRole="tablist"
        accessibilityLabel={label}
        style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}
      >
        {options}
      </View>
    );
  return (
    <ScrollView
      ref={ref}
      horizontal
      showsHorizontalScrollIndicator={false}
      accessibilityRole="tablist"
      accessibilityLabel={label}
      contentContainerStyle={{ gap: space.sm, paddingVertical: 2 }}
    >
      {options}
    </ScrollView>
  );
}

/** A card that folds open when tapped, so long pages stay short. */
export function Collapsible({
  title,
  initiallyOpen = false,
  children,
}: {
  title: string;
  initiallyOpen?: boolean;
  children: ReactNode;
}) {
  const c = useColors();
  const [open, setOpen] = useState(initiallyOpen);
  return (
    <View
      style={[
        {
          backgroundColor: c.surface,
          borderRadius: radius.lg,
          borderWidth: StyleSheet.hairlineWidth,
          borderColor: c.border,
        },
        cardShadow,
      ]}
    >
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={() => setOpen((o) => !o)}
        style={{
          minHeight: 56,
          paddingHorizontal: space.lg,
          flexDirection: "row",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <RNText style={withFont({ color: c.text, fontSize: 20, fontWeight: "700" }, "display")}>
          {title}
        </RNText>
        <Text style={{ color: c.textMuted, fontSize: 18 }}>{open ? "▴" : "▾"}</Text>
      </Pressable>
      {open ? (
        <View style={{ paddingHorizontal: space.lg, paddingBottom: space.lg, gap: space.sm }}>
          {children}
        </View>
      ) : null}
    </View>
  );
}

/** People → Names → Your pass. */
export function StepBar({ current, labels }: { current: 1 | 2 | 3; labels: [string, string, string] }) {
  const c = useColors();
  return (
    <View
      accessibilityRole="progressbar"
      accessibilityValue={{ min: 1, max: 3, now: current }}
      style={{ flexDirection: "row", gap: space.sm }}
    >
      {labels.map((l, i) => {
        const n = i + 1;
        const reached = n <= current;
        return (
          <View key={l} style={{ flex: 1, gap: 6 }}>
            <View style={{ height: 6, borderRadius: 3, backgroundColor: reached ? c.primary : c.border }} />
            <Text
              style={{
                fontSize: 13,
                fontWeight: n === current ? "700" : "500",
                color: n === current ? c.text : c.textMuted,
              }}
            >
              {n < current ? "✓ " : `${n}. `}
              {l}
            </Text>
          </View>
        );
      })}
    </View>
  );
}

/** Number of people with big − / + buttons. */
export function Stepper({
  label,
  value,
  min = 1,
  max,
  onChange,
  fewerLabel,
  moreLabel,
}: {
  label: string;
  value: number;
  min?: number;
  max: number;
  onChange: (n: number) => void;
  fewerLabel: string;
  moreLabel: string;
}) {
  const c = useColors();
  const btn = (txt: string, a11y: string, next: number, filled: boolean) => (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={a11y}
      accessibilityState={{ disabled: next < min || next > max }}
      disabled={next < min || next > max}
      onPress={() => onChange(next)}
      style={{
        width: 56,
        height: 56,
        borderRadius: radius.md,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: filled ? c.accent : c.surface,
        borderWidth: filled ? 0 : 2,
        borderColor: c.border,
        opacity: next < min || next > max ? 0.4 : 1,
      }}
    >
      <Text style={{ fontSize: 26, fontWeight: "600", color: filled ? c.onAccent : c.text }}>{txt}</Text>
    </Pressable>
  );
  return (
    <View style={{ gap: space.xs }}>
      <Text style={{ color: c.text, fontSize: 15, fontWeight: "600" }}>{label}</Text>
      <View
        style={[
          {
            flexDirection: "row",
            alignItems: "center",
            gap: space.md,
            backgroundColor: c.surface,
            borderRadius: radius.lg,
            padding: space.sm,
          },
          cardShadow,
        ]}
      >
        {btn("−", fewerLabel, value - 1, false)}
        <RNText
          accessibilityLiveRegion="polite"
          accessibilityLabel={`${label}: ${value}`}
          style={withFont(
            { flex: 1, textAlign: "center", fontSize: 34, fontWeight: "800", color: c.text },
            "display",
          )}
        >
          {value}
        </RNText>
        {btn("+", moreLabel, value + 1, true)}
      </View>
    </View>
  );
}

/** "2 d 3 h", "1 h 20 min", "45 min" until a time; null once it has passed. */
export function untilText(
  t: (k: MessageKey, p?: Record<string, string | number>) => string,
  iso: string,
  now: number,
) {
  const mins = Math.floor((new Date(iso).getTime() - now) / 60_000);
  if (mins < 0) return null;
  if (mins >= 1440)
    return t("bookings.dur.days", { days: Math.floor(mins / 1440), hours: Math.floor((mins % 1440) / 60) });
  if (mins >= 60) return t("bookings.dur.hours", { hours: Math.floor(mins / 60), minutes: mins % 60 });
  return t("bookings.dur.minutes", { minutes: mins });
}

/** Calendar block for a ticket: month, day number, weekday. */
export function DateBlock({ localDate, locale }: { localDate: string; locale: string }) {
  const c = useColors();
  const d = new Date(`${localDate}T00:00:00Z`);
  const tag = locale === "hi" ? "hi-IN" : locale === "ta" ? "ta-IN" : locale === "te" ? "te-IN" : "en-IN";
  const part = (o: Intl.DateTimeFormatOptions) =>
    new Intl.DateTimeFormat(tag, { ...o, timeZone: "UTC" }).format(d);
  return (
    <View
      importantForAccessibility="no-hide-descendants"
      accessibilityElementsHidden
      style={{
        width: 68,
        borderRadius: radius.md,
        backgroundColor: c.surfaceMuted,
        borderColor: c.border,
        borderWidth: StyleSheet.hairlineWidth,
        alignItems: "center",
        justifyContent: "center",
        paddingVertical: space.sm,
      }}
    >
      <Text style={{ color: c.primary, fontSize: 12, fontWeight: "700" }}>{part({ month: "short" })}</Text>
      <RNText style={withFont({ color: c.text, fontSize: 28, lineHeight: 32, fontWeight: "700" }, "display")}>
        {part({ day: "numeric" })}
      </RNText>
      <Text style={{ color: c.textMuted, fontSize: 12 }}>{part({ weekday: "short" })}</Text>
    </View>
  );
}
