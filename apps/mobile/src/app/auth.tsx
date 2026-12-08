import { router } from "expo-router";
import { useEffect } from "react";
import { Loading } from "@/components/ui";
import { useI18n } from "@/lib/i18n";

/**
 * Google sign-in returns to the app at mandirdarshan://auth (ADR-045). The sign-in screen finishes the sign-in;
 * this route only steps out of the way so the person stays where they were.
 */
export default function AuthReturn() {
  const { t } = useI18n();
  useEffect(() => {
    if (router.canGoBack()) router.back();
    else router.replace("/");
  }, []);
  return <Loading label={t("common.loading")} />;
}
