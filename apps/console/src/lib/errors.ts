import type { MessageKey } from "@mds/i18n";
import { t } from "./i18n";

interface ProblemLike {
  code?: string;
  detail?: string;
  title?: string;
}

const byCode: Partial<Record<string, MessageKey>> = {
  FORBIDDEN: "errors.forbidden",
  NOT_FOUND: "errors.notFound",
  CONFLICT: "errors.conflict",
  RATE_LIMITED: "signIn.tooManyRequests",
};

/** Human message for an API problem (prefers the server's detail, which is written for people). */
export function problemMessage(error: unknown): string {
  const p = (error ?? {}) as ProblemLike;
  if (p.detail) return p.detail;
  const key = p.code ? byCode[p.code] : undefined;
  return key ? t(key) : t("common.genericError");
}
