import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { studentUpdateSchema } from "@/lib/student-registry";

async function requireAdministrator() {
  const supabase = await createClient();
  const { data: authData, error } = await supabase.auth.getUser();
  if (error || !authData.user) return { supabase, authorized: false as const };
  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", authData.user.id)
    .single();
  return { supabase, authorized: profile?.role === "administrator", actorId: authData.user.id };
}

export async function PATCH(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { supabase, authorized, actorId } = await requireAdministrator();
  if (!authorized) return NextResponse.json({ error: "Administrator access required" }, { status: 401 });

  const { id } = await context.params;
  const parsed = studentUpdateSchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid student data", issues: parsed.error.flatten().fieldErrors }, { status: 400 });
  }

  const data = parsed.data;
  const pendingId = !data.studentId;

  if (data.studentId) {
    const { data: duplicate } = await supabase
      .from("students")
      .select("id")
      .eq("student_id", data.studentId)
      .neq("id", id)
      .limit(1);
    if (duplicate?.length) {
      return NextResponse.json({ error: "Student ID already exists" }, { status: 409 });
    }
  }

  const { error } = await supabase
    .from("students")
    .update({
      student_id: data.studentId || null,
      pending_id: pendingId,
      first_name: data.firstName,
      last_name: data.lastName,
      full_name: `${data.firstName} ${data.lastName}`,
      updated_at: new Date().toISOString(),
    })
    .eq("id", id);

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  await supabase.from("audit_logs").insert({
    actor_id: actorId,
    entity_type: "student",
    entity_id: id,
    action: "update",
    details: {
      student_id: data.studentId,
      pending_id: pendingId,
    },
  });

  return NextResponse.json({ success: true });
}

export async function DELETE(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const { supabase, authorized } = await requireAdministrator();
  if (!authorized) return NextResponse.json({ error: "Administrator access required" }, { status: 401 });

  const { id } = await context.params;
  const body = await request.json();
  const reason = typeof body.reason === "string" ? body.reason.trim() : "";
  if (!reason) return NextResponse.json({ error: "A removal reason is required" }, { status: 400 });

  const { error } = await supabase.rpc("withdraw_student", {
    p_student_id: id,
    p_reason: reason,
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ success: true });
}
