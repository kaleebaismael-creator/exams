import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { studentCreateSchema } from "@/lib/student-registry";

async function requireAdministrator() {
  const supabase = await createClient();
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData.user) {
    return { supabase, authorized: false as const };
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", authData.user.id)
    .single();

  return {
    supabase,
    authorized: profile?.role === "administrator",
    actorId: authData.user.id,
  };
}

export async function GET() {
  const { supabase, authorized } = await requireAdministrator();
  if (!authorized) {
    return NextResponse.json({ error: "Administrator access required" }, { status: 401 });
  }

  const { data, error } = await supabase
    .from("students")
    .select(`
      id,
      student_id,
      first_name,
      last_name,
      full_name,
      status,
      pending_id,
      withdrawal_reason,
      withdrawn_at,
      reactivated_at,
      created_at,
      updated_at,
      class:classes(id,name,senior_level)
    `)
    .order("created_at", { ascending: false });

  if (error) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
  return NextResponse.json({ students: data ?? [] });
}

export async function POST(request: NextRequest) {
  const { supabase, authorized, actorId } = await requireAdministrator();
  if (!authorized) {
    return NextResponse.json({ error: "Administrator access required" }, { status: 401 });
  }

  const parsed = studentCreateSchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid student data", issues: parsed.error.flatten().fieldErrors },
      { status: 400 }
    );
  }

  const data = parsed.data;
  const pendingId = !data.studentId;
  if (!pendingId) {
    const { data: existing } = await supabase
      .from("students")
      .select("id")
      .eq("student_id", data.studentId)
      .limit(1);
    if (existing?.length) {
      return NextResponse.json({ error: "Student ID already exists" }, { status: 409 });
    }
  }

  const { data: classRecord, error: classError } = await supabase
    .from("classes")
    .select("id,name,senior_level")
    .eq("id", data.classId)
    .eq("active", true)
    .single();

  if (classError || !classRecord || classRecord.senior_level !== data.seniorLevel) {
    return NextResponse.json({ error: "Class does not match the selected senior level" }, { status: 400 });
  }

  const { data: student, error: studentError } = await supabase
    .from("students")
    .insert({
      student_id: data.studentId || null,
      first_name: data.firstName,
      last_name: data.lastName,
      full_name: `${data.firstName} ${data.lastName}`,
      class_id: data.classId,
      status: "active",
      pending_id: pendingId,
    })
    .select("id")
    .single();

  if (studentError || !student) {
    return NextResponse.json({ error: studentError?.message ?? "Could not register student" }, { status: 500 });
  }

  const { error: enrolmentError } = await supabase
    .from("student_enrolments")
    .insert({
      student_id: student.id,
      class_id: data.classId,
      status: "active",
      created_by: actorId,
    });

  if (enrolmentError) {
    await supabase.from("students").delete().eq("id", student.id);
    return NextResponse.json({ error: "Could not create student enrolment" }, { status: 500 });
  }

  await supabase.from("audit_logs").insert({
    entity_type: "student",
    entity_id: student.id,
    action: "register",
    details: {
      student_id: data.studentId,
      pending_id: pendingId,
      class_id: data.classId,
    },
  });

  return NextResponse.json({ studentId: student.id }, { status: 201 });
}
