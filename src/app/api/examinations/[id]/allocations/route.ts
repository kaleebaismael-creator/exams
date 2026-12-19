import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getAdministratorContext } from "@/lib/admin-api";
import { allocateStudents, type RoomInput, type StudentInput } from "@/lib/allocation";
import { allocationPreviewSchema } from "@/lib/examination";

type Relation<T> = T | T[] | null;
type EnrolmentResult = {
  student_id: string;
  student: Relation<{
    id: string;
    student_id: string | null;
    first_name: string | null;
    last_name: string | null;
    full_name: string;
    status: string;
  }>;
  class: Relation<{ id: string; name: string; senior_level: string; active: boolean }>;
};
type RoomResult = {
  room: Relation<{ id: string; name: string; capacity: number; active: boolean }>;
};

function one<T>(relation: Relation<T>): T | null {
  if (Array.isArray(relation)) return relation[0] ?? null;
  return relation;
}

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await getAdministratorContext();
  if (!admin) {
    return NextResponse.json({ error: "Administrator access required" }, { status: 401 });
  }

  const parsed = allocationPreviewSchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid allocation request" }, { status: 400 });
  }

  const { id } = await context.params;
  const { data: examination, error: examinationError } = await admin.supabase
    .from("examinations")
    .select("id,name,status,academic_year_id,term_id,examination_type")
    .eq("id", id)
    .single();

  if (examinationError || !examination) {
    return NextResponse.json({ error: "Examination not found" }, { status: 404 });
  }
  if (["completed", "draft"].includes(examination.status)) {
    return NextResponse.json({ error: "This examination is not eligible for allocation" }, { status: 409 });
  }

  const [{ data: enrolmentRows, error: enrolmentError }, { data: roomRows, error: roomError }] =
    await Promise.all([
      admin.supabase
        .from("student_enrolments")
        .select(`
          student_id,
          student:students!inner(id,student_id,first_name,last_name,full_name,status),
          class:classes!inner(id,name,senior_level,active)
        `)
        .eq("status", "active")
        .eq("student.status", "active")
        .eq("class.active", true),
      admin.supabase
        .from("examination_room_selections")
        .select("room:examination_rooms!inner(id,name,capacity,active)")
        .eq("examination_id", id)
        .eq("room.active", true),
    ]);

  if (enrolmentError || roomError) {
    return NextResponse.json(
      { error: enrolmentError?.message ?? roomError?.message ?? "Could not load allocation data" },
      { status: 500 }
    );
  }

  const students: StudentInput[] = ((enrolmentRows ?? []) as unknown as EnrolmentResult[])
    .map((row) => {
      const student = one(row.student);
      const classRecord = one(row.class);
      if (!student || !classRecord || student.status !== "active" || !classRecord.active) return null;
      return {
        id: student.id,
        studentId: student.student_id ?? "",
        name: student.full_name || [student.first_name, student.last_name].filter(Boolean).join(" "),
        className: `${classRecord.senior_level} · ${classRecord.name}`,
      };
    })
    .filter((student): student is StudentInput => student !== null);

  const rooms: RoomInput[] = ((roomRows ?? []) as unknown as RoomResult[])
    .map((row) => one(row.room))
    .filter((room): room is NonNullable<typeof room> => room !== null && room.active)
    .map((room) => ({
      id: room.id,
      name: room.name,
      capacity: room.capacity,
      active: room.active,
    }));

  if (students.length === 0) {
    return NextResponse.json({ error: "No active, enrolled students are available for this examination" }, { status: 409 });
  }
  if (rooms.length === 0) {
    return NextResponse.json({ error: "No active rooms are selected for this examination" }, { status: 409 });
  }

  const seed = parsed.data.mode === "preview" ? randomUUID() : parsed.data.seed;
  if (!seed) {
    return NextResponse.json({ error: "Allocation confirmation requires the preview seed" }, { status: 400 });
  }

  const allocation = allocateStudents(students, rooms, seed);
  if (!allocation.validation.exactlyOnce || !allocation.validation.noCapacityExceeded || !allocation.validation.noInactiveRooms) {
    return NextResponse.json({ error: "Allocation validation failed", validation: allocation.validation }, { status: 500 });
  }

  if (parsed.data.mode === "preview") {
    return NextResponse.json({
      preview: allocation,
      examination: { id: examination.id, name: examination.name },
    });
  }

  if (!allocation.validation.complete || allocation.unallocated.length > 0) {
    return NextResponse.json({
      error: "Cannot save an incomplete allocation",
      statistics: allocation.statistics,
      unallocated: allocation.unallocated,
    }, { status: 409 });
  }

  const { data: saved, error: saveError } = await admin.supabase.rpc("create_allocation_version", {
    p_examination_id: id,
    p_random_seed: seed,
    p_assignments: allocation.assignments.map((assignment) => ({
      student_id: assignment.studentId,
      room_id: assignment.roomId,
      seat_number: assignment.seatNumber,
    })),
  });

  if (saveError) {
    return NextResponse.json({ error: saveError.message }, { status: 409 });
  }

  return NextResponse.json({ allocation: saved }, { status: 201 });
}
