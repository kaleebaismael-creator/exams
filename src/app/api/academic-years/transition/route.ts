import { NextRequest, NextResponse } from "next/server";
import { getAdministratorContext } from "@/lib/admin-api";
import { academicYearTransitionSchema } from "@/lib/examination";

export async function POST(request: NextRequest) {
  const context = await getAdministratorContext();
  if (!context) {
    return NextResponse.json({ error: "Administrator access required" }, { status: 401 });
  }

  const parsed = academicYearTransitionSchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid academic year transition request" }, { status: 400 });
  }

  const { data, error } = await context.supabase.rpc("transition_active_academic_year", {
    p_expected_active_academic_year_id: parsed.data.expectedActiveAcademicYearId,
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 409 });
  return NextResponse.json({ transition: data });
}
