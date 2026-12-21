import type { Booking, CircleAction, CircleState, CirclePlan, TempleSummary } from "@mds/contracts";
import { CameraView, useCameraPermissions } from "expo-camera";
import { useFocusEffect, useLocalSearchParams, router } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, Linking, Platform, Share, Switch, View } from "react-native";
import { api, useSession } from "@/lib/session";
import { useI18n } from "@/lib/i18n";
import { space, radius, useColors } from "@/lib/theme";
import { formatDateTime, formatDate, istDate } from "@/lib/format";
import { eligible } from "@/lib/alert-plan";
import { cataloguePages } from "@/lib/catalogue";
import { useDiscovery } from "@/components/discovery";
import {
  Badge,
  Button,
  Body,
  Card,
  Choices,
  Collapsible,
  Field,
  Heading,
  Notice,
  Screen,
  SegmentTabs,
  Skeleton,
  Small,
  Text,
} from "@/components/ui";
import { PersonIcon } from "@/components/icons";
import { Ghats } from "@/components/ghats";
import { QrCode } from "@/components/qr";
import { invitation, invitePrefix, groupTrip, visitAlert } from "@/lib/circle";
import {
  reminderRevision,
  wantsCircle,
  syncCircle,
  allowQueueAlert,
  queueAlert,
  remindersSupported,
} from "@/lib/reminders";
import { selection } from "@/lib/motion";

type Circle = NonNullable<CircleState>;
type Member = Circle["members"][number];
type Plan = NonNullable<CirclePlan>;
type Section = "plan" | "visit" | "safety" | "members";
type Command = Extract<CircleAction, { circle: string }>;
type WithoutId<T> = T extends Command ? Omit<T, "circle"> : never;
type Send = (cmd: WithoutId<Command>) => void;

export default function CircleScreen() {
  const { session } = useSession(),
    { t } = useI18n();
  if (session.status === "loading")
    return (
      <Screen>
        <Skeleton label={t("common.loading")} />
      </Screen>
    );
  if (session.status !== "signed-in")
    return (
      <Screen>
        <Notice>{t("account.signInToSee")}</Notice>
        <Button label={t("account.signIn")} onPress={() => router.push("/sign-in")} />
      </Screen>
    );
  return <Workspace key={session.email} />;
}

function Workspace() {
  const { locale, t } = useI18n();
  const {
    code: rawCode = "",
    to = "",
    temples = "",
    date = "",
  } = useLocalSearchParams<{ code?: string; temples?: string; date?: string; to?: string }>();
  const code = typeof rawCode === "string" ? rawCode.slice(0, 120) : "";
  const [alias, setAlias] = useState(""),
    [link, setLink] = useState(code);
  const [tab, setTab] = useState<Section>("plan");
  const [data, setData] = useState<CircleState>(),
    [error, setError] = useState(false),
    [busy, setBusy] = useState(false),
    [offline, setOffline] = useState(false);
  const [invite, setInvite] = useState<{ code: string; expires: string } | null>(null);
  const [draft, setDraft] = useState<Plan | null>(null);
  const [places, setPlaces] = useState<TempleSummary[]>([]);
  const [now, setNow] = useState(Date.now);
  const [elapsed, setElapsed] = useState(0);
  const sampled = useRef(Date.now());
  const active = useRef(false),
    seq = useRef(0),
    lock = useRef(false);
  const { setHandoff } = useDiscovery();
  const refresh = useCallback(async () => {
    const n = ++seq.current;
    const started = Date.now(),
      version = reminderRevision();
    try {
      const result = await api.GET("/v1/me/circle");
      if (!result.data) throw Error();
      if (n !== seq.current || !active.current) return;
      setOffline(false);
      setData(result.data.circle);
      if (remindersSupported()) void syncCircle(result.data.circle, t, version).catch(() => undefined);
      sampled.current = started;
      setElapsed(Math.max(0, Date.now() - started));
      setNow(result.data.circle ? Date.parse(result.data.circle.asOf) : Date.now());
    } catch {
      if (n === seq.current && active.current) {
        setOffline(true);
        setData(undefined);
        setInvite(null);
      }
    }
  }, [t]);
  useFocusEffect(
    useCallback(() => {
      active.current = true;
      const update = () => {
        if (!lock.current && active.current) void refresh();
      };
      update();
      const sub = AppState.addEventListener("change", (s) => {
        active.current = s === "active";
        if (active.current) update();
        else {
          seq.current++;
          setData((old) => (old === null ? null : undefined));
        }
      });
      const timer = setInterval(update, 20000);
      const tick = setInterval(() => {
        if (active.current) setElapsed(Math.max(0, Date.now() - sampled.current));
      }, 1000);
      return () => {
        clearInterval(timer);
        clearInterval(tick);
        sub.remove();
        active.current = false;
        setData(undefined);
        seq.current++;
      };
    }, [refresh]),
  );
  useEffect(() => {
    setLink(code);
  }, [code]);
  useEffect(() => {
    if (
      typeof temples === "string" &&
      typeof date === "string" &&
      temples &&
      /^\d{4}-\d{2}-\d{2}$/.test(date) &&
      Number.isFinite(Date.parse(date))
    ) {
      const list = temples
        .split(",")
        .filter((s) => /^[a-z0-9-]{1,120}$/.test(s))
        .slice(0, 5);
      if (list.length) {
        setDraft({
          temples: list,
          date,
          ...(typeof to === "string" && /^\d{4}-\d{2}-\d{2}$/.test(to) && Number.isFinite(Date.parse(to))
            ? { to }
            : {}),
        });
        setTab("plan");
      }
    }
  }, [temples, date, to]);
  useEffect(() => {
    let current = true;
    if (data?.id)
      void cataloguePages(locale, () => current)
        .then((items) => {
          if (current) setPlaces(items);
        })
        .catch(() => undefined);
    return () => {
      current = false;
    };
  }, [locale, data?.id]);
  async function act(action: CircleAction) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    setError(false);
    seq.current++;
    try {
      const res = await api.POST("/v1/me/circle", { body: action });
      if (!res.data) throw Error();
      if (res.data.invite || ["revoke", "leave", "transfer", "remove"].includes(action.action))
        setInvite(res.data.invite);
      if (action.action === "suggest" || action.action === "plan") setDraft(null);
      if (action.action === "leave" || action.action === "join" || action.action === "create") {
        setLink("");
        setAlias("");
        setTab("plan");
        if (action.action === "leave") setDraft(null);
      }
      selection();
    } catch {
      setError(true);
    } finally {
      await refresh();
      setBusy(false);
      lock.current = false;
    }
  }
  if (data === undefined)
    return (
      <Screen>
        {offline ? (
          <>
            <Notice>{t("web.apiUnavailable")}</Notice>
            <Button label={t("common.retry")} onPress={() => void refresh()} />
          </>
        ) : (
          <Skeleton label={t("common.loading")} />
        )}
      </Screen>
    );
  const banner = error ? <Notice tone="error">{t("circle.error")}</Notice> : null;
  if (!data)
    return (
      <Screen testID="circle-start">
        <Card>
          <View style={{ alignSelf: "center", width: 152, height: 114 }}>
            <Ghats />
          </View>
          <Heading level={2}>{t("circle.intro")}</Heading>
          <Body>{t("circle.privacy")}</Body>
          <Field label={t("circle.alias")} value={alias} maxLength={32} onChangeText={setAlias} />
          {banner}
          {!link && (
            <Button
              label={t("circle.create")}
              disabled={busy || !alias.trim()}
              onPress={() => void act({ action: "create", alias })}
            />
          )}
          {Platform.OS !== "web" && <InvitationCamera onCode={setLink} />}
          <Field
            label={t("circle.code")}
            autoCapitalize="none"
            autoCorrect={false}
            value={link}
            onChangeText={setLink}
          />
          <Button
            label={t("circle.join")}
            kind={link ? "primary" : "secondary"}
            disabled={busy || !alias.trim() || !invitation(link)}
            onPress={() => void act({ action: "join", alias, code: invitation(link) })}
          />
        </Card>
      </Screen>
    );
  const me = data.members.find((p) => p.me)!;
  const send: Send = (cmd) => void act({ ...cmd, circle: data.id });
  const going = data.members.filter((p) => p.answer === "going").length;
  const trip = groupTrip(data.members, data.plan);
  const name = (slug: string) => places.find((p) => p.slug === slug)?.name ?? slug;
  const describe = (p: Plan) =>
    p.temples.map(name).join(" · ") +
    "\n" +
    formatDate(p.date, locale) +
    (p.to ? " - " + formatDate(p.to, locale) : "");
  const publish = (p: Plan) => send({ action: me.organiser ? "plan" : "suggest", plan: p });
  const freshInvite =
    invite && data.inviteUntil === invite.expires && Date.parse(invite.expires) > now + elapsed
      ? invite
      : null;
  const invitationUrl = freshInvite ? invitePrefix + freshInvite.code : "";
  return (
    <Screen testID="circle-board" onRefresh={() => void refresh()} refreshing={busy}>
      <Summary circle={data} describe={describe} count={going} />
      <SegmentTabs
        grid
        wrap
        label={t("circle.title")}
        items={(["plan", "visit", "safety", "members"] as const).map((key) => ({
          key,
          label: t(`circle.${key}`),
        }))}
        value={tab}
        onChange={setTab}
      />
      {banner}
      {tab === "plan" && (
        <>
          {draft && (
            <Card>
              <Heading level={2}>{t("circle.sharePlan")}</Heading>
              <Body>{describe(draft)}</Body>
              {me.organiser && <Small>{t("circle.reset")}</Small>}
              <Button
                disabled={busy}
                label={t(me.organiser ? "circle.publish" : "circle.suggest")}
                onPress={() => publish(draft)}
              />
              <Button kind="secondary" label={t("common.cancel")} onPress={() => setDraft(null)} />
            </Card>
          )}
          {data.plan && (
            <Card>
              <Small>{t("circle.waiting")}</Small>
              <Choices
                label={t("circle.reply")}
                options={["going", "maybe", "away"] as const}
                value={me.answer}
                onChange={(answer) =>
                  send({ action: "respond", version: data.version, answer, rest: me.rest })
                }
                render={(x) => t(`circle.${x}`)}
              />
              <View
                style={{
                  flexDirection: "row",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: space.sm,
                  minHeight: 48,
                }}
              >
                <View style={{ flex: 1 }}>
                  <Body>{t("circle.rest")}</Body>
                </View>
                <Switch
                  accessibilityLabel={t("circle.rest")}
                  value={me.rest}
                  disabled={busy}
                  onValueChange={(rest) =>
                    send({ action: "respond", version: data.version, answer: me.answer, rest })
                  }
                />
              </View>
              {trip && trip.from >= istDate(0) && (
                <>
                  <Small>
                    {t("trip.smart.party")} · {going} · {t(`trip.smart.${trip.pace}`)}
                  </Small>
                  <Button
                    label={t("app.quickTrip")}
                    onPress={() =>
                      router.push({
                        pathname: "/trip",
                        params: {
                          temples: trip.temples.join(","),
                          from: trip.from,
                          ...(trip.to ? { to: trip.to } : {}),
                          party: String(going),
                          pace: trip.pace,
                        },
                      })
                    }
                  />
                  <Button
                    kind="secondary"
                    label={t("discover.ask")}
                    onPress={() => {
                      setHandoff({ trip, names: trip.temples.map(name) });
                      router.navigate("/narad");
                    }}
                  />
                </>
              )}
            </Card>
          )}
          <Button
            label={t("circle.new")}
            kind={data.plan ? "secondary" : "primary"}
            onPress={() =>
              router.push({
                pathname: "/trip",
                params: { party: String(Math.max(1, going)), pace: trip?.pace ?? "calm" },
              })
            }
          />
          {data.members.map(
            (p) =>
              p.suggestion && (
                <Card key={p.id}>
                  <Heading level={3}>{p.alias}</Heading>
                  <Body>{describe(p.suggestion)}</Body>
                  {me.organiser && (
                    <Button
                      kind="secondary"
                      label={t("circle.sharePlan")}
                      onPress={() => setDraft(p.suggestion)}
                    />
                  )}
                  {p.me && (
                    <Button
                      kind="secondary"
                      label={t("circle.withdraw")}
                      onPress={() => send({ action: "suggest", plan: null })}
                    />
                  )}
                </Card>
              ),
          )}
          {me.organiser && data.members.length === 1 && (
            <Button label={t("circle.invite")} kind="secondary" onPress={() => setTab("members")} />
          )}
        </>
      )}
      {tab === "members" && (
        <>
          {me.organiser && (
            <Card>
              <Button
                label={t("circle.invite")}
                disabled={busy || data.members.length >= 12}
                onPress={() => send({ action: "invite" })}
              />
              {freshInvite && (
                <>
                  <View style={{ alignItems: "center" }}>
                    <QrCode value={invitationUrl} size={196} label={t("circle.code")} />
                  </View>
                  <Text selectable style={{ fontSize: 14 }}>
                    {invitationUrl}
                  </Text>
                  <Small>{t("circle.expires", { time: formatDateTime(freshInvite.expires, locale) })}</Small>
                  {Platform.OS !== "web" && (
                    <Button
                      label={t("circle.link")}
                      onPress={() => void Share.share({ message: invitationUrl }).catch(() => setError(true))}
                    />
                  )}
                </>
              )}
              {data.inviteUntil && (
                <Button
                  kind="secondary"
                  label={t("circle.revoke")}
                  onPress={() => send({ action: "revoke" })}
                />
              )}
            </Card>
          )}
          {data.members.map((p) => (
            <Card key={p.id}>
              <MemberLabel member={p} />
              {me.organiser && !p.me && (
                <>
                  <Confirm
                    label={t("circle.transfer")}
                    onConfirm={() => send({ action: "transfer", member: p.id })}
                  />
                  <Confirm
                    label={t("circle.remove")}
                    onConfirm={() => send({ action: "remove", member: p.id })}
                  />
                </>
              )}
            </Card>
          ))}
          <Confirm
            label={t(me.organiser ? "circle.close" : "circle.leave")}
            onConfirm={() => send({ action: "leave" })}
          />
        </>
      )}
      {tab === "safety" && <Safety group={data} me={me} send={send} />}
      {tab === "visit" && <Visits group={data} me={me} now={now + elapsed} send={send} />}
      <Small>{t("circle.updated", { time: formatDateTime(new Date(now).toISOString(), locale) })}</Small>
      <Button kind="secondary" label={t("circle.refresh")} onPress={() => void refresh()} />
    </Screen>
  );
}

function Summary({
  circle,
  count,
  describe,
}: {
  circle: Circle;
  count: number;
  describe: (p: Plan) => string;
}) {
  const c = useColors(),
    { t } = useI18n();
  return (
    <View
      style={{ gap: space.md, padding: space.lg, borderRadius: radius.lg, backgroundColor: c.accentSoft }}
    >
      <View style={{ flexDirection: "row", alignItems: "center", gap: space.sm, flexWrap: "wrap" }}>
        <PersonIcon color={c.primary} />
        <Text style={{ fontWeight: "600", color: c.primary }}>
          {t("circle.count", { going: count, total: circle.members.length })}
        </Text>
      </View>
      <Heading level={2}>{circle.plan ? describe(circle.plan) : t("circle.intro")}</Heading>
      {circle.meeting !== "none" && (
        <Body>
          {t("circle.meeting")} · {t(`circle.${circle.meeting}`)}
        </Body>
      )}
    </View>
  );
}

function MemberLabel({ member: p }: { member: Member }) {
  const { t } = useI18n();
  return (
    <View style={{ gap: space.xs }}>
      <Heading level={3}>
        {p.alias}
        {p.me ? " · " + t("circle.me") : ""}
      </Heading>
      <Small>
        {[
          p.organiser ? t("circle.organiser") : null,
          t(`circle.${p.answer}`),
          p.rest ? t("circle.rest") : null,
        ]
          .filter(Boolean)
          .join(" · ")}
      </Small>
    </View>
  );
}

function Confirm({ label, onConfirm }: { label: string; onConfirm: () => void }) {
  const { t } = useI18n(),
    [open, set] = useState(false);
  return open ? (
    <Card>
      <Body>{label}</Body>
      <Button
        kind="danger"
        label={t("circle.confirm")}
        onPress={() => {
          set(false);
          onConfirm();
        }}
      />
      <Button label={t("common.cancel")} kind="secondary" onPress={() => set(false)} />
    </Card>
  ) : (
    <Button kind="secondary" label={label} onPress={() => set(true)} />
  );
}

type Panel = { group: Circle; me: Member; send: Send };
function Safety({ group, me, send }: Panel) {
  const { t, locale } = useI18n(),
    [phone, setPhone] = useState(""),
    [failed, setFailed] = useState(false);
  const number = phone.replace(/[ -]/g, "");
  return (
    <>
      <Card>
        <Heading level={2}>{t("circle.safety")}</Heading>
        <Small>{t("circle.manual")}</Small>
        {me.organiser && (
          <Choices
            label={t("circle.meeting")}
            options={["none", "gate", "desk", "parking"] as const}
            value={group.meeting}
            render={(x) => t(`circle.${x}`)}
            onChange={(meeting) => send({ action: "meeting", meeting })}
          />
        )}
        <Button label={t("circle.arrived")} onPress={() => send({ action: "signal", signal: "arrived" })} />
        <Button
          kind="secondary"
          label={t("circle.safe")}
          onPress={() => send({ action: "signal", signal: "safe" })}
        />
        {me.at && (
          <Button
            kind="secondary"
            label={t("journey.clear")}
            onPress={() => send({ action: "signal", signal: "none" })}
          />
        )}
      </Card>
      {group.members.map(
        (p) =>
          p.at && (
            <Card key={p.id}>
              <Heading level={3}>{p.alias}</Heading>
              <Body>{t(`circle.${p.signal}`)}</Body>
              <Small>{formatDateTime(p.at, locale)}</Small>
            </Card>
          ),
      )}
      {Platform.OS !== "web" && (
        <Collapsible title={t("circle.dial")}>
          <Field
            label={t("circle.contact")}
            value={phone}
            onChangeText={setPhone}
            keyboardType="phone-pad"
            maxLength={20}
            autoComplete="off"
          />
          <Button
            label={t("circle.dial")}
            disabled={!/^\+?\d{3,15}$/.test(number)}
            onPress={() => void Linking.openURL("tel:" + number).catch(() => setFailed(true))}
          />
          {failed && <Notice>{t("circle.error")}</Notice>}
        </Collapsible>
      )}
    </>
  );
}

function Visits({ group, me, now, send }: Panel & { now: number }) {
  const { locale, t } = useI18n();
  const [bookings, setBookings] = useState<Booking[]>(),
    [problem, setProblem] = useState(false),
    [alerts, setAlerts] = useState(false),
    [denied, setDenied] = useState(false);
  const sent = useRef(new Set<string>());
  const [alarm, setAlarm] = useState(false);
  useEffect(() => {
    void wantsCircle()
      .then(setAlarm)
      .catch(() => setDenied(true));
  }, []);
  useEffect(() => {
    let active = true;
    void api
      .GET("/v1/me/bookings", { params: { query: { when: "upcoming" } } })
      .then(({ data }) => {
        if (active) {
          setBookings(data?.items);
          setProblem(!data);
        }
      })
      .catch(() => {
        if (active) setProblem(true);
      });
    return () => {
      active = false;
    };
  }, []);
  useEffect(() => {
    if (!alerts || AppState.currentState !== "active") return;
    for (const p of group.members) {
      const event = visitAlert(p.visit, now);
      if (event !== "called") continue;
      const key = p.id + event + p.visit?.starts + (event === "called" ? p.visit?.deadline : "");
      if (sent.current.has(key)) continue;
      sent.current.add(key);
      void queueAlert(t("circle.title"), t(`circle.${event}`)).catch(() => setDenied(true));
    }
  }, [alerts, group, now, t]);
  return (
    <>
      <Card>
        <Heading level={2}>{t("circle.visit")}</Heading>
        <Small>{t("circle.private")}</Small>
        <Button label={t("bookings.title")} onPress={() => router.navigate("/bookings")} />
        {me.visit && (
          <Button
            kind="secondary"
            label={t("circle.stop")}
            onPress={() => send({ action: "share", ref: null })}
          />
        )}
        {remindersSupported() && (
          <>
            <View style={{ flexDirection: "row", gap: space.sm, alignItems: "center", minHeight: 48 }}>
              <View style={{ flex: 1 }}>
                <Body>{t("circle.alarms")}</Body>
              </View>
              <Switch
                accessibilityLabel={t("circle.alarms")}
                value={alarm}
                onValueChange={async (on) => {
                  const ok = await syncCircle(group, t, reminderRevision(), on).catch(() => false);
                  setAlarm(ok);
                  setDenied(on && !ok);
                }}
              />
            </View>
            <Small>{t("circle.sync")}</Small>
          </>
        )}
        {remindersSupported() && (
          <Button
            kind="secondary"
            label={alerts ? t("common.cancel") : t("circle.alerts")}
            onPress={async () => {
              if (alerts) return setAlerts(false);
              const ok = await allowQueueAlert(t).catch(() => false);
              setAlerts(ok);
              setDenied(!ok);
            }}
          />
        )}
        {denied && <Notice>{t("account.remindersDenied")}</Notice>}
      </Card>
      {group.members.map((p) => {
        const v = p.visit;
        if (!v || Date.parse(v.ends) <= now) return null;
        const alert = visitAlert(v, now);
        return (
          <Card key={p.id}>
            <MemberLabel member={p} />
            {v.demo && <Badge label={t("search.demoBadge")} tone="warning" />}
            <Heading level={3}>{v.name}</Heading>
            <Body>
              {formatDateTime(v.starts, locale)} ·{" "}
              {v.pax === 1 ? t("bookings.person") : t("bookings.people", { count: v.pax })}
            </Body>
            {v.queue === "WAITING" && (
              <Small>
                {t("trip.queue.ahead")} · {v.ahead}
              </Small>
            )}
            {v.queue === "PAUSED" && <Notice>{t("trip.queue.paused")}</Notice>}
            {alert && <Notice>{t(`circle.${alert}`)}</Notice>}
          </Card>
        );
      })}
      {problem ? (
        <Notice>{t("web.apiUnavailable")}</Notice>
      ) : !bookings ? (
        <Skeleton kind="rows" label={t("common.loading")} />
      ) : (
        bookings
          .filter((b) => eligible(b, now))
          .map((b) => (
            <Card key={b.ref}>
              <Heading level={3}>{b.slot.temple.name}</Heading>
              {b.slot.temple.bookingMode === "DEMO" && <Badge label={t("search.demoBadge")} tone="warning" />}
              <Small>{formatDateTime(b.slot.startsAt, locale)}</Small>
              <Button
                label={t("circle.share")}
                kind="secondary"
                onPress={() => send({ action: "share", ref: b.ref })}
              />
              <Button
                label={t("journey.open")}
                onPress={() => router.push({ pathname: "/bookings/[ref]", params: { ref: b.ref } })}
              />
            </Card>
          ))
      )}
    </>
  );
}

function InvitationCamera({ onCode }: { onCode: (s: string) => void }) {
  const { t } = useI18n();
  const [permission, request] = useCameraPermissions();
  const [scan, setScan] = useState(false),
    [error, setError] = useState(false);
  useFocusEffect(useCallback(() => () => setScan(false), []));
  return (
    <>
      {scan && permission?.granted && (
        <CameraView
          style={{ height: 230 }}
          facing="back"
          barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
          onMountError={() => {
            setError(true);
            setScan(false);
          }}
          onBarcodeScanned={({ data }) => {
            const value = invitation(data);
            setScan(false);
            setError(!value);
            if (value) onCode(value);
          }}
        />
      )}
      <Button
        kind="secondary"
        label={t(scan ? "scan.stopCamera" : "circle.scan")}
        onPress={async () => {
          if (scan) return setScan(false);
          setError(false);
          try {
            if (permission?.granted || (await request()).granted) setScan(true);
            else setError(true);
          } catch {
            setError(true);
          }
        }}
      />
      {error && <Notice>{t("circle.invalid")}</Notice>}
    </>
  );
}
