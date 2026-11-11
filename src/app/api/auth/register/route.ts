import { apiRoute, jsonOk, parseBody } from "@/lib/auth/http";
import { getAuthDeps } from "@/lib/auth/deps";
import { registerStudent } from "@/lib/auth/service";
import { registerSchema } from "@/lib/auth/validation";
import { enforce } from "@/lib/auth/rate-guard";
import { getDb } from "@/lib/db";
import { RULES, clientIp } from "@/lib/rate-limit";

export const POST = apiRoute(async (request) => {
  const input = await parseBody(request, registerSchema);
  await enforce(getDb(), RULES.register, clientIp(request));
  const { email } = await registerStudent(getAuthDeps(), input);
  return jsonOk({ email });
});
