import { after } from "next/server";
import { getDb } from "@/lib/db";
import { alertStrongMatches } from "@/lib/matching/alerts";
import { createNotifier, type Notifier } from "./notify";

/**
 * The notifier the API routes use: the email is sent after the response has gone out, so pressing
 * Accept never waits for the mail server (a slow SMTP connection used to hold the button for seconds).
 * The platform keeps the request alive until the mail is handed over. A failure is only logged, as
 * before: the match action has already succeeded.
 */
export function createDeferredNotifier(): Notifier {
  const send = createNotifier();
  return async (event) => {
    after(async () => {
      try {
        await send(event);
      } catch (e) {
        console.error("match notification failed", e instanceof Error ? e.message : e);
      }
    });
  };
}

/**
 * After a trip goes live or is changed: email the opted-in students it matches strongly. Runs after
 * the response, never throws, and never makes the save wait.
 */
export function alertStrongMatchesAfter(ownerId: string, tripId: string): void {
  after(async () => {
    try {
      await alertStrongMatches(getDb(), createNotifier(), ownerId, tripId);
    } catch (e) {
      console.error("strong-match alert failed", e instanceof Error ? e.message : e);
    }
  });
}
