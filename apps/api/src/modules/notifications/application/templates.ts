import type { SupportedLocale, TempleRole } from "@mds/contracts";
import type { EmailMessage } from "./email-sender.js";

/**
 * Email copy catalogue, keyed by locale (CLAUDE.md: user-facing strings live in catalogues).
 * Hindi copy is added in M7 with review; until then every locale falls back to English.
 */
const ROLE_LABELS: Record<TempleRole, string> = {
  temple_admin: "Temple administrator",
  temple_manager: "Temple manager",
  ops_officer: "Operations officer",
  gate_staff: "Gate staff",
  content_editor: "Content editor",
  viewer: "Viewer",
};

const escapeHtml = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

const en = {
  signInOtp: (otp: string, minutes: number) => ({
    subject: `${otp} is your Mandir Darshan Seva sign-in code`,
    text: [
      `Your sign-in code is ${otp}.`,
      `It expires in ${minutes} minutes and can be used once.`,
      "If you did not try to sign in, you can ignore this email. Never share this code with anyone.",
    ].join("\n\n"),
  }),
  invitation: (p: {
    templeName: string;
    role: TempleRole;
    inviterName: string;
    link: string;
    days: number;
  }) => ({
    subject: `You're invited to manage ${p.templeName} on Mandir Darshan Seva`,
    text: [
      `${p.inviterName} invited you to join ${p.templeName} as ${ROLE_LABELS[p.role]}.`,
      `Accept the invitation: ${p.link}`,
      `Sign in with this email address to accept. The link expires in ${p.days} days.`,
      "If you were not expecting this invitation, you can ignore this email.",
    ].join("\n\n"),
    html: `<p>${escapeHtml(p.inviterName)} invited you to join <strong>${escapeHtml(p.templeName)}</strong> as ${ROLE_LABELS[p.role]}.</p><p><a href="${escapeHtml(p.link)}">Accept the invitation</a></p><p>Sign in with this email address to accept. The link expires in ${p.days} days.</p><p>If you were not expecting this invitation, you can ignore this email.</p>`,
  }),
};

const catalogue: Record<SupportedLocale, typeof en> = { en, hi: en };

export function signInOtpEmail(
  to: string,
  otp: string,
  minutes: number,
  locale: SupportedLocale = "en",
): EmailMessage {
  return { to, ...catalogue[locale].signInOtp(otp, minutes) };
}

export function invitationEmail(
  to: string,
  p: { templeName: string; role: TempleRole; inviterName: string; link: string; days: number },
  locale: SupportedLocale = "en",
): EmailMessage {
  return { to, ...catalogue[locale].invitation(p) };
}
