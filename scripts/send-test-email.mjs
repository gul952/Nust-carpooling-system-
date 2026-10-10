// Sends one test email through the configured Gmail SMTP account, to verify the app password.
import nodemailer from "nodemailer";

const { SMTP_USER, SMTP_PASS } = process.env;
if (!SMTP_USER || !SMTP_PASS) {
  console.error("SMTP_USER and SMTP_PASS secrets are not set.");
  process.exit(1);
}
const to = process.env.TEST_TO || SMTP_USER;
const transport = nodemailer.createTransport({
  host: "smtp.gmail.com",
  port: 465,
  secure: true,
  auth: { user: SMTP_USER, pass: SMTP_PASS },
});

try {
  await transport.verify();
  console.log("SMTP login OK");
  const info = await transport.sendMail({
    from: `NUST Carpool <${SMTP_USER}>`,
    to,
    subject: "NUST Carpool: SMTP test",
    text: "If you can read this, verification emails will work.",
  });
  console.log("accepted:", info.accepted.length, "rejected:", info.rejected.length);
  console.log("SEND OK");
} catch (err) {
  console.error("SEND FAILED:", err.code ?? "", String(err.message).slice(0, 300));
  process.exit(1);
}
