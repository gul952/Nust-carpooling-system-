import { apiGet, jsonError } from "@/lib/auth/http";
import { enforce } from "@/lib/auth/rate-guard";
import { getCurrentStudent } from "@/lib/auth/session-cookie";
import { getDb } from "@/lib/db";
import { RULES, clientIp } from "@/lib/rate-limit";

// apiGet marks every answer (401 included) private, no-store.
export const GET = apiGet(async (request) => {
  await enforce(getDb(), RULES.openIp, clientIp(request));
  const s = await getCurrentStudent();
  if (!s) return jsonError(401, "UNAUTHENTICATED", "Not signed in.");
  // Own profile only; never exposes password hash or internal fields.
  return Response.json({
    ok: true,
    student: {
      id: s.id,
      name: s.name,
      email: s.email,
      department: s.departmentCode,
      batch: s.batch,
      degreeLevel: s.degreeLevel,
      gender: s.gender,
      role: s.role,
      mode: s.mode,
      accountStatus: s.accountStatus,
      emailVerified: true,
    },
  });
});
