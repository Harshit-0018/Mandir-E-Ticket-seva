import { type Locale, LOCALE_NAMES } from "@mds/i18n";
import { router } from "expo-router";
import { useState } from "react";
import { Linking } from "react-native";
import { FamilyCard } from "@/components/family";
import { NotificationsCard } from "@/components/notifications-card";
import { Body, Button, Card, Choices, Field, Heading, Loading, Notice, Screen, Small } from "@/components/ui";
import { WEB_URL } from "@/lib/config";
import { useI18n } from "@/lib/i18n";
import { GATE_ROLES } from "@/lib/offline-check";
import { refreshPushLanguage } from "@/lib/push";
import { api, problemCode, useSession } from "@/lib/session";

const LANGS: Locale[] = ["en", "hi", "ta"];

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
      {session.status === "signed-in" && (
        <Card>
          <Body>{t("account.signedInAs", { email: session.email })}</Body>
          <Button kind="secondary" label={t("account.signOut")} onPress={() => void signOut()} />
        </Card>
      )}
      {session.status === "signed-in" && <FamilyCard />}
      {session.status === "signed-in" && <NotificationsCard />}
      {session.status === "signed-in" && session.memberships.some((m) => GATE_ROLES.includes(m.role)) && (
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

      <Card>
        <Button
          kind="secondary"
          label={t("footer.about")}
          onPress={() => void Linking.openURL(`${site}/about`)}
        />
        <Button
          kind="secondary"
          label={t("footer.privacy")}
          onPress={() => void Linking.openURL(`${site}/privacy`)}
        />
        <Button
          kind="secondary"
          label={t("footer.terms")}
          onPress={() => void Linking.openURL(`${site}/terms`)}
        />
      </Card>
    </Screen>
  );
}
