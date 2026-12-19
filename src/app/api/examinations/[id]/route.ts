import { NextResponse } from "next/server";
import { getAdministratorContext } from "@/lib/admin-api";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await getAdministratorContext();
  if (!admin) {
    return NextResponse.json({ error: "Administrator access required" }, { status: 401 });
  }

  const { id } = await context.params;
  const { data: examination, error } = await admin.supabase
    .from("examinations")
    .select(`
      *,
      year_record:academic_years(id,label,start_year),
      term_record:terms(id,name,term_number)
    `)
    .eq("id", id)
    .single();

  if (error || !examination) {
    return NextResponse.json({ error: error?.message ?? "Examination not found" }, { status: 404 });
  }

  const { data: allocations, error: allocationError } = await admin.supabase
    .from("allocations")
    .select("id,display_id,version,status,total_students,allocated_students,unallocated_students,total_rooms_used,random_seed,created_at,is_current")
    .eq("examination_id", id)
    .order("version", { ascending: false });

  if (allocationError) {
    return NextResponse.json({ error: allocationError.message }, { status: 500 });
  }

  return NextResponse.json({ examination, allocations: allocations ?? [] });
}
