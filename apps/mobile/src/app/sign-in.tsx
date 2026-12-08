import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Platform } from "react-native";
import { Button, Field, Heading, Notice, Screen, Small } from "@/components/ui";
import { useI18n } from "@/lib/i18n";
import { api, useSession } from "@/lib/session";

/** Email code sign-in (no passwords). Closes itself and returns to where the person was. */
export default function SignInScreen() {
  const { t } = useI18n();
  const { sendCode, verify, google } = useSession();
  const [googleStart, setGoogleStart] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fail = (status: number) =>
    setError(
      status === 429
        ? t("signin.tooMany")
        : status === 400 || status === 401
          ? t("signin.badCode")
          : t("signin.failed"),
    );

  // "Continue with Google" appears only when the server has Google keys (ADR-045).
  useEffect(() => {
    if (Platform.OS === "web") return;
    let live = true;
    api
      .GET("/v1/sign-in/options")
      .then(({ data }) => {
        if (live && data?.google && data.googleMobileStartUrl) setGoogleStart(data.googleMobileStartUrl);
      })
      .catch(() => undefined);
    return () => {
      live = false;
    };
  }, []);

  const done = () => {
    if (router.canGoBack()) router.back();
    else router.replace("/");
  };

  async function withGoogle() {
    if (!googleStart) return;
    setBusy(true);
    setError(null);
    try {
      const r = await google(googleStart);
      if (r === "ok") done();
      else if (r === "failed") setError(t("signin.googleFailed"));
    } catch {
      setError(t("web.apiUnavailable"));
    } finally {
      setBusy(false);
    }
  }

  async function send() {
    setBusy(true);
    setError(null);
    try {
      const status = await sendCode(email.trim().toLowerCase());
      if (status === 200) setSent(true);
      else fail(status === 400 ? 0 : status);
    } catch {
      setError(t("web.apiUnavailable"));
    } finally {
      setBusy(false);
    }
  }

  async function signIn() {
    setBusy(true);
    setError(null);
    try {
      const status = await verify(email.trim().toLowerCase(), otp.trim());
      if (status === 200) done();
      else fail(status);
    } catch {
      setError(t("web.apiUnavailable"));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Screen testID="sign-in-screen">
      <Heading>{t("signin.title")}</Heading>
      <Small>{t("signin.subtitle")}</Small>
      {error && <Notice tone="error">{error}</Notice>}
      {!sent ? (
        <>
          {googleStart && (
            <>
              <Button
                kind="secondary"
                label={t("signin.google")}
                disabled={busy}
                onPress={() => void withGoogle()}
                testID="google-sign-in"
              />
              <Small>{t("signin.or")}</Small>
            </>
          )}
          <Field
            label={t("signin.email")}
            value={email}
            onChangeText={setEmail}
            autoCapitalize="none"
            autoComplete="email"
            keyboardType="email-address"
            inputMode="email"
            textContentType="emailAddress"
            onSubmitEditing={() => void send()}
          />
          <Button
            label={t("signin.sendCode")}
            busy={busy}
            disabled={!email.includes("@")}
            onPress={() => void send()}
          />
        </>
      ) : (
        <>
          <Notice>{t("signin.codeSent", { email: email.trim() })}</Notice>
          <Field
            label={t("signin.code")}
            value={otp}
            onChangeText={(v) => setOtp(v.replace(/\D/g, "").slice(0, 6))}
            keyboardType="number-pad"
            inputMode="numeric"
            autoComplete="one-time-code"
            textContentType="oneTimeCode"
            onSubmitEditing={() => void signIn()}
          />
          <Button
            label={t("signin.verify")}
            busy={busy}
            disabled={otp.length !== 6}
            onPress={() => void signIn()}
          />
          <Button kind="secondary" label={t("signin.resend")} disabled={busy} onPress={() => void send()} />
          <Button
            kind="secondary"
            label={t("signin.changeEmail")}
            onPress={() => {
              setSent(false);
              setOtp("");
            }}
          />
        </>
      )}
      <Small>{t("signin.privacy")}</Small>
    </Screen>
  );
}
