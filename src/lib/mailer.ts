import nodemailer from "nodemailer";
import { APP_NAME } from "@/config/app";
import type { Mailer } from "@/lib/auth/service";
import { parseEnv } from "@/lib/env";

function escapeHtml(s: string): string {
  return s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
}

export function buildVerificationEmail(args: {
  name: string;
  code: string;
  expiresInMinutes: number;
}) {
  const first = args.name.split(" ")[0] || "there";
  const text =
    `Hi ${first},\n\nYour ${APP_NAME} verification code is ${args.code}.\n` +
    `It expires in ${args.expiresInMinutes} minutes. If you did not sign up, ignore this email.\n`;
  const html =
    `<div style="font-family:system-ui,sans-serif;max-width:420px;margin:auto">` +
    `<h2 style="color:#1e3a8a">${APP_NAME}</h2><p>Hi ${escapeHtml(first)},</p>` +
    `<p>Your verification code is</p>` +
    `<p style="font-size:32px;letter-spacing:6px;font-weight:700;margin:12px 0">${args.code}</p>` +
    `<p style="color:#64748b">It expires in ${args.expiresInMinutes} minutes. If you did not sign up, ignore this email.</p></div>`;
  return { subject: `${args.code} is your ${APP_NAME} code`, text, html };
}

export function buildPasswordResetEmail(args: {
  name: string;
  code: string;
  expiresInMinutes: number;
}) {
  const first = args.name.split(" ")[0] || "there";
  const text =
    `Hi ${first},\n\nYour ${APP_NAME} password reset code is ${args.code}.\n` +
    `It expires in ${args.expiresInMinutes} minutes. If you did not ask to reset your password, ` +
    `ignore this email: your password has not changed.\n`;
  const html =
    `<div style="font-family:system-ui,sans-serif;max-width:420px;margin:auto">` +
    `<h2 style="color:#1e3a8a">${APP_NAME}</h2><p>Hi ${escapeHtml(first)},</p>` +
    `<p>Your password reset code is</p>` +
    `<p style="font-size:32px;letter-spacing:6px;font-weight:700;margin:12px 0">${args.code}</p>` +
    `<p style="color:#64748b">It expires in ${args.expiresInMinutes} minutes. If you did not ask to reset your password, ignore this email: your password has not changed.</p></div>`;
  return { subject: `${args.code} is your ${APP_NAME} password reset code`, text, html };
}

export function buildPasswordChangedEmail(args: { name: string }) {
  const first = args.name.split(" ")[0] || "there";
  const text =
    `Hi ${first},\n\nYour ${APP_NAME} password was just changed and you were signed out everywhere.\n` +
    `If this was you, nothing more to do. If it was not, reset your password again right away.\n`;
  const html =
    `<div style="font-family:system-ui,sans-serif;max-width:420px;margin:auto">` +
    `<h2 style="color:#1e3a8a">${APP_NAME}</h2><p>Hi ${escapeHtml(first)},</p>` +
    `<p>Your password was just changed and you were signed out everywhere.</p>` +
    `<p style="color:#64748b">If this was you, nothing more to do. If it was not, reset your password again right away.</p></div>`;
  return { subject: `Your ${APP_NAME} password was changed`, text, html };
}

/** Real mailer (Gmail SMTP). In development without SMTP settings, codes are printed to the server log. */
export function createMailer(): Mailer {
  const env = parseEnv();
  const configured = env.SMTP_HOST && env.SMTP_USER && env.SMTP_PASS;

  if (!configured) {
    if (process.env.NODE_ENV === "production") {
      throw new Error("SMTP_HOST, SMTP_USER and SMTP_PASS must be set in production.");
    }
    return {
      async sendVerificationCode({ to, code }) {
        console.log(`[dev mailer] verification code for ${to}: ${code}`);
      },
      async sendPasswordResetCode({ to, code }) {
        console.log(`[dev mailer] password reset code for ${to}: ${code}`);
      },
      async sendPasswordChangedNotice({ to }) {
        console.log(`[dev mailer] password changed notice for ${to}`);
      },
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

  return {
    async sendVerificationCode({ to, name, code, expiresInMinutes }) {
      const { subject, text, html } = buildVerificationEmail({
        name,
        code,
        expiresInMinutes,
      });
      await transport.sendMail({ from, to, subject, text, html });
    },
    async sendPasswordResetCode({ to, name, code, expiresInMinutes }) {
      const { subject, text, html } = buildPasswordResetEmail({
        name,
        code,
        expiresInMinutes,
      });
      await transport.sendMail({ from, to, subject, text, html });
    },
    async sendPasswordChangedNotice({ to, name }) {
      const { subject, text, html } = buildPasswordChangedEmail({ name });
      await transport.sendMail({ from, to, subject, text, html });
    },
  };
}
