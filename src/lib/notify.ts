import nodemailer from "nodemailer";
import { APP_NAME } from "@/config/app";
import { parseEnv } from "@/lib/env";

/** The only things we email about (Gmail allows about 500 a day, so match events only). */
export type MatchEvent =
  | { type: "REQUESTED"; to: { email: string; name: string }[] }
  | { type: "SUGGESTED"; to: { email: string; name: string }[] }
  | { type: "MUTUAL"; to: { email: string; name: string }[] }
  | { type: "CONFIRMED"; to: { email: string; name: string }[] }
  | { type: "CANCELLED"; to: { email: string; name: string }[] };

export type Notifier = (event: MatchEvent) => Promise<void>;

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/**
 * The wording never names the other student: before both accept, who asked is private. The email
 * says only that something is waiting and where to look.
 */
export function buildMatchEmail(event: MatchEvent["type"], name: string, appUrl: string) {
  const first = name.split(" ")[0] || "there";
  const link = `${appUrl.replace(/\/$/, "")}/requests`;
  const lines: Record<MatchEvent["type"], { subject: string; body: string }> = {
    REQUESTED: {
      subject: `A NUST student wants to carpool with you`,
      body: "A NUST student has asked to carpool with you. Their details stay private until you both accept. Log in to see an anonymous summary and answer.",
    },
    SUGGESTED: {
      subject: `You were suggested as a carpool match`,
      body: "You have been suggested as a potential carpool match with another NUST student. Their details stay private until you both accept. Log in to see an anonymous summary and answer.",
    },
    MUTUAL: {
      subject: `It's a match: you both accepted`,
      body: "You both accepted, so your full profiles are now visible to each other. Log in to see them and get in touch through your NUST emails.",
    },
    CONFIRMED: {
      subject: `Your carpool is confirmed`,
      body: "The student offering the ride has confirmed your carpool. Log in to see the details.",
    },
    CANCELLED: {
      subject: `A carpool was cancelled`,
      body: "One of your carpool matches was cancelled. Log in to see the current status.",
    },
  };
  const { subject, body } = lines[event];
  const text = `Hi ${first},\n\n${body}\n\n${link}\n\n${APP_NAME}`;
  const html =
    `<div style="font-family:system-ui,sans-serif;max-width:460px;margin:auto">` +
    `<h2 style="color:#1e3a8a">${APP_NAME}</h2><p>Hi ${escapeHtml(first)},</p><p>${body}</p>` +
    `<p><a href="${link}">Open your requests</a></p></div>`;
  return { subject: `${subject} · ${APP_NAME}`, text, html };
}

/**
 * Sends match emails through Gmail SMTP. Unlike the verification mailer this NEVER throws when
 * SMTP is not configured: the match action has already succeeded, so a missing mail setup must not
 * break it (it is logged instead).
 */
export function createNotifier(): Notifier {
  const env = parseEnv();
  const configured = env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS;
  if (!configured) {
    return async (event) => {
      console.log(
        `[notify skipped: SMTP not configured] ${event.type} x${event.to.length}`,
      );
    };
  }
  const port = env.SMTP_PORT ?? 465;
  const transport = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port,
    secure: port === 465,
    auth: { user: env.SMTP_USER, pass: env.SMTP_PASS },
  });
  const from = env.EMAIL_FROM ?? `${APP_NAME} <${env.SMTP_USER}>`;
  return async (event) => {
    for (const r of event.to) {
      const { subject, text, html } = buildMatchEmail(
        event.type,
        r.name,
        env.NEXT_PUBLIC_APP_URL,
      );
      await transport.sendMail({ from, to: r.email, subject, text, html });
    }
  };
}
