import { router } from "expo-router";
import { useEffect } from "react";
import { Loading } from "@/components/ui";
import { useI18n } from "@/lib/i18n";

/**
 * The payment page returns to the app at mandirdarshan://payment (ADR-047). The booking screen reads the result;
 * this route only steps out of the way so the person stays where they were.
 */
export default function PaymentReturn() {
  const { t } = useI18n();
  useEffect(() => {
    if (router.canGoBack()) router.back();
    else router.replace("/");
  }, []);
  return <Loading label={t("common.loading")} />;
}
