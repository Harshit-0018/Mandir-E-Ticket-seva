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
  bookingConfirmed: (p: BookingEmail) => {
    const when = `${formatDate(p.localDate)}, ${p.localStart}–${p.localEnd} IST`;
    const people = `${p.pax} ${p.pax === 1 ? "person" : "people"}`;
    const demo = p.demo
      ? "This is a DEMONSTRATION booking for a fictional temple. It does not admit anyone anywhere."
      : null;
    return {
      subject: `${p.demo ? "[Demo] " : ""}Booking confirmed: ${p.darshanName}, ${p.templeName} (${p.ref})`,
      text: [
        demo,
        `Your booking ${p.ref} is confirmed.`,
        `${p.darshanName} at ${p.templeName}\n${when}\n${people}`,
        p.hasPass
          ? `Show the attached QR pass at the gate (or your booking reference ${p.ref}). Gates open 30 minutes before your slot.`
          : null,
        `View or cancel your booking: ${p.link}`,
      ]
        .filter(Boolean)
        .join("\n\n"),
      html: `${demo ? `<p><strong>${escapeHtml(demo)}</strong></p>` : ""}<p>Your booking <strong>${escapeHtml(p.ref)}</strong> is confirmed.</p><p>${escapeHtml(p.darshanName)} at ${escapeHtml(p.templeName)}<br>${escapeHtml(when)}<br>${people}</p>${p.hasPass ? `<p>Show this pass at the gate:</p><p><img src="cid:pass-qr" alt="Entry pass QR code for booking ${escapeHtml(p.ref)}" width="240" height="240"></p>` : ""}<p><a href="${escapeHtml(p.link)}">View or cancel your booking</a></p>`,
    };
  },
  bookingCancelled: (p: BookingEmail) => ({
    subject: `${p.demo ? "[Demo] " : ""}Booking cancelled: ${p.darshanName}, ${p.templeName} (${p.ref})`,
    text: [
      `Your booking ${p.ref} for ${p.darshanName} at ${p.templeName} on ${formatDate(p.localDate)}, ${p.localStart} IST has been cancelled.`,
      "The places have been released for other devotees.",
      `Details: ${p.link}`,
    ].join("\n\n"),
  }),
  waitlistOffer: (p: WaitlistOfferEmail) => {
    const when = `${formatDate(p.localDate)}, ${p.localStart}–${p.localEnd} IST`;
    const people = `${p.pax} ${p.pax === 1 ? "person" : "people"}`;
    const demo = p.demo
      ? "This is a DEMONSTRATION temple. A booking here is fictional and does not admit anyone anywhere."
      : null;
    return {
      subject: `${p.demo ? "[Demo] " : ""}Places are held for you: ${p.darshanName}, ${p.templeName}`,
      text: [
        demo,
        `Places opened up for the slot you were waiting for, and we are holding them for you until ${p.deadline}.`,
        `${p.darshanName} at ${p.templeName}\n${when}\n${people}`,
        `Finish your booking: ${p.link}`,
        "If you no longer need them, do nothing: the places go to the next person when the hold ends.",
      ]
        .filter(Boolean)
        .join("\n\n"),
      html: `${demo ? `<p><strong>${escapeHtml(demo)}</strong></p>` : ""}<p>Places opened up for the slot you were waiting for, and we are holding them for you until <strong>${escapeHtml(p.deadline)}</strong>.</p><p>${escapeHtml(p.darshanName)} at ${escapeHtml(p.templeName)}<br>${escapeHtml(when)}<br>${people}</p><p><a href="${escapeHtml(p.link)}">Finish your booking</a></p><p>If you no longer need them, do nothing: the places go to the next person when the hold ends.</p>`,
    };
  },
};

export interface WaitlistOfferEmail {
  templeName: string;
  darshanName: string;
  localDate: string;
  localStart: string;
  localEnd: string;
  pax: number;
  demo: boolean;
  link: string;
  /** When the hold ends, already formatted in IST (e.g. "4:35 pm IST"). */
  deadline: string;
}

export interface BookingEmail {
  ref: string;
  templeName: string;
  darshanName: string;
  localDate: string;
  localStart: string;
  localEnd: string;
  pax: number;
  demo: boolean;
  link: string;
  /** Confirmation emails carry the QR pass as an inline image (cid:pass-qr). */
  hasPass?: boolean;
}

const dateFmt = new Intl.DateTimeFormat("en-IN", {
  weekday: "long",
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});
const formatDate = (iso: string) => dateFmt.format(new Date(`${iso}T00:00:00Z`));

// Hindi, Tamil and Telugu emails are drafted later with native-speaker review; until then they use English.
const catalogue: Record<SupportedLocale, typeof en> = { en, hi: en, ta: en, te: en };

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

export function bookingConfirmedEmail(
  to: string,
  p: BookingEmail,
  locale: SupportedLocale = "en",
): EmailMessage {
  return { to, ...catalogue[locale].bookingConfirmed(p) };
}

export function bookingCancelledEmail(
  to: string,
  p: BookingEmail,
  locale: SupportedLocale = "en",
): EmailMessage {
  return { to, ...catalogue[locale].bookingCancelled(p) };
}

export function waitlistOfferEmail(
  to: string,
  p: WaitlistOfferEmail,
  locale: SupportedLocale = "en",
): EmailMessage {
  return { to, ...catalogue[locale].waitlistOffer(p) };
}
