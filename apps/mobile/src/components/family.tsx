import type { AgeBand, SavedAttendee } from "@mds/contracts";
import type { MessageKey } from "@mds/i18n";
import { useCallback, useEffect, useState } from "react";
import { Pressable, View } from "react-native";
import { TrashIcon } from "@/components/icons";
import { Body, Button, Card, Choices, Field, Heading, Notice, Small, Text } from "@/components/ui";
import { useI18n } from "@/lib/i18n";
import { api } from "@/lib/session";
import { radius, space, useColors } from "@/lib/theme";

const AGES: AgeBand[] = ["ADULT", "SENIOR", "CHILD"];

/** The signed-in person's saved family members (name and age group only). */
export function useFamily(enabled = true) {
  const [items, setItems] = useState<SavedAttendee[]>([]);
  const [max, setMax] = useState(12);
  const [loaded, setLoaded] = useState(false);
  const reload = useCallback(async () => {
    const { data } = await api.GET("/v1/me/attendees").catch(() => ({ data: undefined }));
    if (data) {
      setItems(data.items);
      setMax(data.max);
    }
    setLoaded(true);
  }, []);
  useEffect(() => {
    if (enabled) void reload();
  }, [enabled, reload]);
  return { items, max, loaded, reload };
}

/** Booking screen: one tap puts a saved person into the next empty row; another tap takes them off. */
export function FamilyPicker({
  items,
  picked,
  room,
  onToggle,
}: {
  items: SavedAttendee[];
  picked: (name: string) => boolean;
  room: boolean;
  onToggle: (p: SavedAttendee) => void;
}) {
  const { t } = useI18n();
  const c = useColors();
  if (items.length === 0) return null;
  return (
    <View
      style={{ gap: space.xs, backgroundColor: c.surfaceMuted, borderRadius: radius.md, padding: space.md }}
    >
      <Text style={{ color: c.text, fontWeight: "600", fontSize: 15 }}>{t("book.fromFamily")}</Text>
      <Small>{t("book.fromFamilyHelp")}</Small>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: space.sm }}>
        {items.map((f) => {
          const on = picked(f.displayName);
          const disabled = !on && !room;
          return (
            <Pressable
              key={f.id}
              accessibilityRole="button"
              accessibilityState={{ selected: on, disabled }}
              accessibilityLabel={`${f.displayName}, ${t(`book.age.${f.ageBand}` as MessageKey)}`}
              disabled={disabled}
              onPress={() => onToggle(f)}
              style={{
                minHeight: 44,
                justifyContent: "center",
                paddingHorizontal: space.md,
                borderRadius: 999,
                borderWidth: 1,
                borderColor: on ? c.primary : c.border,
                backgroundColor: on ? c.primary : c.surface,
                opacity: disabled ? 0.5 : 1,
              }}
            >
              <Text style={{ color: on ? c.onPrimary : c.text, fontWeight: "600" }}>
                {on ? "✓ " : "+ "}
                {f.displayName}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

/** A checkbox row that works with screen readers. */
export function Check({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  const c = useColors();
  return (
    <Pressable
      accessibilityRole="checkbox"
      accessibilityState={{ checked: value }}
      onPress={() => onChange(!value)}
      style={{ flexDirection: "row", alignItems: "center", gap: space.sm, minHeight: 44 }}
    >
      <View
        style={{
          width: 24,
          height: 24,
          borderRadius: 4,
          borderWidth: 2,
          borderColor: value ? c.primary : c.border,
          backgroundColor: value ? c.primary : c.surface,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        {value && <Text style={{ color: c.onPrimary, fontWeight: "700" }}>✓</Text>}
      </View>
      <Text style={{ color: c.text, fontSize: 15, flexShrink: 1 }}>{label}</Text>
    </Pressable>
  );
}

/** Account screen: add and remove family members. */
export function FamilyCard() {
  const { t } = useI18n();
  const c = useColors();
  const { items, max, loaded, reload } = useFamily();
  const [name, setName] = useState("");
  const [age, setAge] = useState<AgeBand>("ADULT");
  const [busy, setBusy] = useState(false);
  const [confirm, setConfirm] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const full = items.length >= max;

  async function add() {
    if (!name.trim()) return;
    setBusy(true);
    setError(null);
    const res = await api
      .POST("/v1/me/attendees", { body: { displayName: name.trim(), ageBand: age } })
      .catch(() => null);
    setBusy(false);
    if (!res?.data) {
      return setError(res?.response.status === 409 ? t("family.duplicate") : t("web.apiUnavailable"));
    }
    setName("");
    setAge("ADULT");
    await reload();
  }

  async function remove(id: string) {
    setBusy(true);
    await api
      .DELETE("/v1/me/attendees/{attendeeId}", { params: { path: { attendeeId: id } } })
      .catch(() => null);
    setBusy(false);
    setConfirm(null);
    await reload();
  }

  return (
    <Card>
      <Heading level={2}>{t("family.title")}</Heading>
      <Small>{t("family.help")}</Small>
      {error && <Notice tone="error">{error}</Notice>}
      {loaded && <Small>{t("family.count", { n: items.length, max })}</Small>}
      {loaded && items.length === 0 && <Body muted>{t("family.none")}</Body>}
      {items.map((p) =>
        confirm === p.id ? (
          <View key={p.id} style={{ gap: space.sm }}>
            <Body>{t("family.removeConfirm", { name: p.displayName })}</Body>
            <Button label={t("family.confirmRemove")} busy={busy} onPress={() => void remove(p.id)} />
            <Button kind="secondary" label={t("family.cancel")} onPress={() => setConfirm(null)} />
          </View>
        ) : (
          <View
            key={p.id}
            style={{
              flexDirection: "row",
              alignItems: "center",
              justifyContent: "space-between",
              gap: space.sm,
            }}
          >
            <Body style={{ flexShrink: 1 }}>
              {p.displayName} · {t(`book.age.${p.ageBand}` as MessageKey)}
            </Body>
            <Pressable
              accessibilityRole="button"
              accessibilityLabel={t("family.remove", { name: p.displayName })}
              onPress={() => setConfirm(p.id)}
              hitSlop={6}
              style={({ pressed }) => ({
                width: 44,
                height: 44,
                borderRadius: 22,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: pressed ? c.surfaceMuted : "transparent",
              })}
            >
              <TrashIcon color={c.textMuted} />
            </Pressable>
          </View>
        ),
      )}
      {loaded && !full && (
        <View style={{ gap: space.sm }}>
          <Field label={t("family.name")} value={name} maxLength={80} onChangeText={setName} />
          <Choices
            label={t("family.ageBand")}
            options={AGES}
            value={age}
            onChange={setAge}
            render={(a) => t(`book.age.${a}` as MessageKey)}
          />
          <Button
            kind="secondary"
            label={t("family.add")}
            busy={busy}
            disabled={!name.trim()}
            onPress={() => void add()}
          />
        </View>
      )}
      {loaded && full && <Small>{t("family.full")}</Small>}
    </Card>
  );
}
