import { apiRoute, jsonOk, parseBody } from "@/lib/auth/http";
import { getAuthDeps } from "@/lib/auth/deps";
import { resendVerificationCode } from "@/lib/auth/service";
import { resendSchema } from "@/lib/auth/validation";

// Always answers ok, whether or not the email has an unverified account.
export const POST = apiRoute(async (request) => {
  const { email } = await parseBody(request, resendSchema);
  await resendVerificationCode(getAuthDeps(), email);
  return jsonOk();
});
