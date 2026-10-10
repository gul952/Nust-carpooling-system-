import { apiRoute, jsonOk, parseBody } from "@/lib/auth/http";
import { getAuthDeps } from "@/lib/auth/deps";
import { registerStudent } from "@/lib/auth/service";
import { registerSchema } from "@/lib/auth/validation";

export const POST = apiRoute(async (request) => {
  const input = await parseBody(request, registerSchema);
  const { email } = await registerStudent(getAuthDeps(), input);
  return jsonOk({ email });
});
