import { type Locale, LOCALE_NAMES } from "@mds/i18n";
import { router } from "expo-router";
import { useState } from "react";
import { Linking, Text, View } from "react-native";
import { FamilyCard } from "@/components/family";
import { NotificationsCard } from "@/components/notifications-card";
import { RemindersCard } from "@/components/reminders-card";
import {
  ActionList,
  Body,
  Button,
  Card,
  Choices,
  Field,
  Heading,
  Loading,
  Notice,
  Screen,
  Small,
} from "@/components/ui";
import { WEB_URL } from "@/lib/config";
import { useI18n } from "@/lib/i18n";
import { templeRoleAllows, maskAccountEmail } from "@mds/contracts";
import { firstName } from "@/lib/format";
import { refreshPushLanguage } from "@/lib/push";
import { space, useColors, withFont } from "@/lib/theme";
import { api, problemCode, useSession } from "@/lib/session";

const LANGS: Locale[] = ["en", "hi", "ta", "te"];

/** Top of the account tab: a round initial, "Namaste, <first name>" and the email underneath. */
function ProfileHeader({ name, email }: { name: string; email: string }) {
  const c = useColors();
  const { t } = useI18n();
  const first = firstName(name);
  const initial = (first || email).charAt(0).toUpperCase();
  return (
    <View testID="profile-header" style={{ flexDirection: "row", alignItems: "center", gap: space.md }}>
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={{
          width: 64,
          height: 64,
          borderRadius: 32,
          backgroundColor: c.primary,
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <Text style={withFont({ color: c.onPrimary, fontSize: 28, fontWeight: "700" }, "display")}>
          {initial}
        </Text>
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Heading level={2} numberOfLines={2} style={{ fontSize: 26, lineHeight: 32 }}>
          {first ? t("account.greeting", { name: first }) : t("account.greetingPlain")}
        </Heading>
        <Small numberOfLines={1}>{maskAccountEmail(email)}</Small>
      </View>
    </View>
  );
}

export default function AccountScreen() {
  const { t, locale, setLocale } = useI18n();
  const { session, signOut } = useSession();
  const [confirmText, setConfirmText] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "info" | "error"; text: string } | null>(null);
  const site = `${WEB_URL}${locale === "en" ? "" : `/${locale}`}`;

  async function deleteAccount() {
    setBusy(true);
    setMessage(null);
    try {
      const { response, error } = await api.DELETE("/v1/me", { body: { confirm: "DELETE" } });
      if (response.status === 204) {
        await signOut();
        setMessage({ tone: "info", text: t("account.deleted") });
      } else
        setMessage({
          tone: "error",
          text:
            problemCode(error) === "ACCOUNT_HAS_STAFF_ACCESS"
              ? t("account.deleteBlocked")
              : t("signin.failed"),
        });
    } catch {
      setMessage({ tone: "error", text: t("web.apiUnavailable") });
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen testID="account-screen">
      {message && <Notice tone={message.tone}>{message.text}</Notice>}
      {session.status === "loading" && <Loading label={t("bookings.loading")} />}
      {session.status === "signed-out" && (
        <Card>
          <Body>{t("account.signInToSee")}</Body>
          <Button label={t("account.signIn")} onPress={() => router.push("/sign-in")} />
        </Card>
      )}
      {session.status === "signed-in" && <ProfileHeader name={session.name} email={session.email} />}
      {session.status === "signed-in" && (
        <Button label={t("circle.title")} onPress={() => router.push("/circle")} />
      )}
      {session.status === "signed-in" && <FamilyCard />}
      {session.status === "signed-in" && <RemindersCard />}
      {session.status === "signed-in" && <NotificationsCard />}
      {session.status === "signed-in" &&
        session.memberships.some((m) => templeRoleAllows(m.role, "checkin.perform")) && (
          <Card>
            <Heading level={2}>{t("scanner.staffTitle")}</Heading>
            <Small>{t("scanner.staffHelp")}</Small>
            <Button label={t("scanner.open")} onPress={() => router.push("/scanner")} />
          </Card>
        )}

      <Card>
        <Choices
          label={t("web.language")}
          options={LANGS}
          value={locale}
          onChange={(l) => {
            setLocale(l);
            void refreshPushLanguage(l);
          }}
          render={(l) => LOCALE_NAMES[l]}
        />
      </Card>

      {session.status === "signed-in" && (
        <Card>
          <Heading level={2}>{t("account.dataTitle")}</Heading>
          <Small>{t("app.dataOnWebsite")}</Small>
          <Button
            kind="secondary"
            label={t("account.download")}
            onPress={() => void Linking.openURL(`${site}/account`)}
          />
          <Heading level={2}>{t("account.deleteTitle")}</Heading>
          <Small>{t("account.deleteBody")}</Small>
          <Field
            label={t("account.deleteConfirmLabel")}
            value={confirmText}
            onChangeText={setConfirmText}
            autoCapitalize="characters"
            autoCorrect={false}
          />
          <Button
            kind="danger"
            label={busy ? t("account.deleting") : t("account.deleteButton")}
            busy={busy}
            disabled={confirmText !== "DELETE"}
            onPress={() => void deleteAccount()}
          />
        </Card>
      )}

      <ActionList
        items={[
          { label: t("footer.about"), role: "link", onPress: () => void Linking.openURL(`${site}/about`) },
          {
            label: t("footer.privacy"),
            role: "link",
            onPress: () => void Linking.openURL(`${site}/privacy`),
          },
          { label: t("footer.terms"), role: "link", onPress: () => void Linking.openURL(`${site}/terms`) },
        ]}
      />

      {session.status === "signed-in" && (
        <Button kind="secondary" label={t("account.signOut")} onPress={() => void signOut()} />
      )}
    </Screen>
  );
}
