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

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await getAdministratorContext();
  if (!admin) {
    return NextResponse.json({ error: "Administrator access required" }, { status: 401 });
  }

  const { id } = await context.params;
  const { data: examination, error: examinationError } = await admin.supabase
    .from("examinations")
    .select("id,name,display_id")
    .eq("id", id)
    .single();

  if (examinationError || !examination) {
    return NextResponse.json({ error: examinationError?.message ?? "Examination not found" }, { status: 404 });
  }

  const [{ count: allocationCount, error: allocationError }, { count: scheduleCount, error: scheduleError }] =
    await Promise.all([
      admin.supabase
        .from("allocations")
        .select("id", { count: "exact", head: true })
        .eq("examination_id", id),
      admin.supabase
        .from("examination_invigilation_schedules")
        .select("id", { count: "exact", head: true })
        .eq("examination_id", id),
    ]);

  if (allocationError || scheduleError) {
    return NextResponse.json(
      { error: allocationError?.message ?? scheduleError?.message ?? "Could not validate examination dependencies" },
      { status: 500 }
    );
  }
  if ((allocationCount ?? 0) > 0 || (scheduleCount ?? 0) > 0) {
    return NextResponse.json(
      { error: "This examination cannot be deleted because it has allocation or invigilation records. Historical records must be preserved." },
      { status: 409 }
    );
  }

  await admin.supabase.from("audit_logs").insert({
    actor_id: admin.userId,
    entity_type: "examination",
    entity_id: id,
    action: "delete",
    details: {
      name: examination.name,
      display_id: examination.display_id,
    },
  });

  const { error: deleteError } = await admin.supabase
    .from("examinations")
    .delete()
    .eq("id", id);

  if (deleteError) {
    return NextResponse.json({ error: deleteError.message }, { status: 409 });
  }

  return NextResponse.json({ success: true });
}
