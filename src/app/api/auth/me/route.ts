import { jsonError } from "@/lib/auth/http";
import { getCurrentStudent } from "@/lib/auth/session-cookie";

export async function GET() {
  const s = await getCurrentStudent();
  const headers = { "Cache-Control": "private, no-store" };
  if (!s) {
    const res = jsonError(401, "UNAUTHENTICATED", "Not signed in.");
    res.headers.set("Cache-Control", headers["Cache-Control"]);
    return res;
  }
  // Own profile only; never exposes password hash or internal fields.
  return Response.json(
    {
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
    },
    { headers },
  );
}
