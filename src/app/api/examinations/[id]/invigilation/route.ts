import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getAdministratorContext } from "@/lib/admin-api";
import { allocateInvigilators } from "@/lib/invigilation";

type Relation<T> = T | T[] | null;

function one<T>(relation: Relation<T>): T | null {
  if (Array.isArray(relation)) return relation[0] ?? null;
  return relation;
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await getAdministratorContext();
  if (!admin) return NextResponse.json({ error: "Administrator access required" }, { status: 401 });

  const { id } = await context.params;
  const body = await request.json();
  const mode = body.mode === "commit" ? "commit" : "preview";
  const seed = typeof body.seed === "string" && body.seed ? body.seed : randomUUID();

  const { data: examination, error: examinationError } = await admin.supabase
    .from("examinations")
    .select("id,duration_days,start_date")
    .eq("id", id)
    .single();
  if (examinationError || !examination) {
    return NextResponse.json({ error: "Examination not found" }, { status: 404 });
  }

  const { data: allocation, error: allocationError } = await admin.supabase
    .from("allocations")
    .select("id,status,is_current")
    .eq("examination_id", id)
    .eq("is_current", true)
    .eq("status", "published")
    .maybeSingle();
  if (allocationError || !allocation) {
    return NextResponse.json({ error: "A current published student allocation is required" }, { status: 409 });
  }

  const [{ data: assignmentRows, error: assignmentError }, { data: teacherRows, error: teacherError }] =
    await Promise.all([
      admin.supabase
        .from("allocation_assignments")
        .select("room:examination_rooms(id,name,active,required_invigilators)")
        .eq("allocation_id", allocation.id),
      admin.supabase
        .from("teachers")
        .select("id,staff_number,full_name")
        .eq("status", "active")
        .order("last_name"),
    ]);

  if (assignmentError || teacherError) {
    return NextResponse.json({ error: assignmentError?.message ?? teacherError?.message ?? "Could not load schedule data" }, { status: 500 });
  }

  const roomsById = new Map<string, { id: string; name: string; requiredInvigilators: number }>();
  for (const row of assignmentRows ?? []) {
    const room = one(row.room as Relation<{ id: string; name: string; active: boolean; required_invigilators: number }>);
    if (room?.active) {
      roomsById.set(room.id, {
        id: room.id,
        name: room.name,
        requiredInvigilators: room.required_invigilators,
      });
    }
  }

  const rooms = [...roomsById.values()].sort((a, b) => b.requiredInvigilators - a.requiredInvigilators || a.name.localeCompare(b.name));
  const teachers = (teacherRows ?? []).map((teacher) => ({
    id: teacher.id,
    name: teacher.full_name,
    staffNumber: teacher.staff_number ?? "",
  }));

  const preview = allocateInvigilators(teachers, rooms, examination.duration_days ?? 1, seed);

  if (mode === "preview") {
    return NextResponse.json({
      preview: {
        seed: preview.seed,
        assignments: preview.assignments,
        requiredPerDay: preview.requiredPerDay,
        availableTeachers: preview.availableTeachers,
        shortage: preview.shortage,
        complete: preview.complete,
        durationDays: examination.duration_days ?? 1,
        rooms,
      },
    });
  }

  if (!preview.complete || preview.shortage > 0) {
    return NextResponse.json({ error: "Cannot publish an incomplete teacher schedule", preview }, { status: 409 });
  }

  const payload = preview.assignments.map((assignment) => ({
    day_number: assignment.dayNumber,
    room_id: assignment.roomId,
    teacher_id: assignment.teacherId,
    position_number: assignment.positionNumber,
  }));

  const { data, error } = await admin.supabase.rpc("create_invigilation_schedule", {
    p_examination_id: id,
    p_allocation_id: allocation.id,
    p_random_seed: seed,
    p_assignments: payload,
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 409 });
  return NextResponse.json({ schedule: data }, { status: 201 });
}
