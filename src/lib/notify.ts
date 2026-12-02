import nodemailer from "nodemailer";
import { APP_NAME } from "@/config/app";
import { parseEnv } from "@/lib/env";

/** The only things we email about (Gmail allows about 500 a day, so match events only). */
export type MatchEvent =
  | { type: "REQUESTED"; to: { email: string; name: string }[] }
  | { type: "STRONG_MATCH"; to: { email: string; name: string }[] }
  | { type: "SUGGESTED"; to: { email: string; name: string }[] }
  | { type: "CONFIRMED"; to: { email: string; name: string }[] }
  | { type: "CANCELLED"; to: { email: string; name: string }[]; by?: string };

export type Notifier = (event: MatchEvent) => Promise<void>;

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/**
 * The wording never names the other student: before both accept, who asked is private. The email
 * says only that something is waiting and where to look.
 */
export function buildMatchEmail(
  event: MatchEvent["type"],
  name: string,
  appUrl: string,
  by?: string,
) {
  const first = name.split(" ")[0] || "there";
  const link = `${appUrl.replace(/\/$/, "")}/${event === "STRONG_MATCH" ? "matches" : "requests"}`;
  const lines: Record<MatchEvent["type"], { subject: string; body: string }> = {
    REQUESTED: {
      subject: `A NUST student wants to carpool with you`,
      body: "A NUST student has asked to carpool with you. Their details stay private until you both accept. Log in to see an anonymous summary and answer.",
    },
    STRONG_MATCH: {
      subject: `A strong carpool match is waiting`,
      body: "A new strong match appeared for one of your trips. Log in to see an anonymous summary. You can turn these emails off in your profile.",
    },
    SUGGESTED: {
      subject: `You were suggested as a carpool match`,
      body: "You have been suggested as a potential carpool match with another NUST student. Their details stay private until you both accept. Log in to see an anonymous summary and answer.",
    },
    CONFIRMED: {
      subject: `It's a match: your carpool is confirmed`,
      body: "You both accepted, so your carpool is confirmed and your full profiles are now visible to each other. Log in to see them and get in touch through your NUST emails.",
    },
    CANCELLED: {
      subject: `A carpool was cancelled`,
      body: by
        ? `${by} has withdrawn from your carpool, so it is cancelled and the seat is free again. Log in to see the current status.`
        : "One of your carpool matches was cancelled. Log in to see the current status.",
    },
  };
  const { subject, body } = lines[event];
  const text = `Hi ${first},\n\n${body}\n\n${link}\n\n${APP_NAME}`;
  const html =
    `<div style="font-family:system-ui,sans-serif;max-width:460px;margin:auto">` +
    `<h2 style="color:#1e3a8a">${APP_NAME}</h2><p>Hi ${escapeHtml(first)},</p><p>${escapeHtml(body)}</p>` +
    `<p><a href="${link}">Open ${event === "STRONG_MATCH" ? "your matches" : "your requests"}</a></p></div>`;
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
        event.type === "CANCELLED" ? event.by : undefined,
      );
      await transport.sendMail({ from, to: r.email, subject, text, html });
    }
  };
}
