import { NextRequest, NextResponse } from "next/server";
import { getAdministratorContext } from "@/lib/admin-api";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string; assignmentId: string }> }
) {
  const admin = await getAdministratorContext();
  if (!admin) {
    return NextResponse.json({ error: "Administrator access required" }, { status: 401 });
  }

  const { id, assignmentId } = await context.params;
  const body = await request.json();
  const destinationRoomId = typeof body.destinationRoomId === "string" ? body.destinationRoomId : "";
  if (!destinationRoomId) {
    return NextResponse.json({ error: "Destination room is required" }, { status: 400 });
  }

  const [{ data: allocation, error: allocationError }, { data: assignment, error: assignmentError }] =
    await Promise.all([
      admin.supabase.from("allocations").select("id,is_current,status").eq("id", id).single(),
      admin.supabase
        .from("allocation_assignments")
        .select("id,allocation_id,room_id,seat_number")
        .eq("id", assignmentId)
        .eq("allocation_id", id)
        .single(),
    ]);

  if (allocationError || !allocation) {
    return NextResponse.json({ error: "Allocation not found" }, { status: 404 });
  }
  if (!allocation.is_current || allocation.status !== "published") {
    return NextResponse.json({ error: "Only the current published allocation can be adjusted" }, { status: 409 });
  }
  if (assignmentError || !assignment) {
    return NextResponse.json({ error: "Assignment not found" }, { status: 404 });
  }
  if (assignment.room_id === destinationRoomId) {
    return NextResponse.json({ error: "Student is already in that room" }, { status: 409 });
  }

  const [{ data: room, error: roomError }, { count, error: countError }] = await Promise.all([
    admin.supabase
      .from("examination_rooms")
      .select("id,name,capacity,active")
      .eq("id", destinationRoomId)
      .single(),
    admin.supabase
      .from("allocation_assignments")
      .select("id", { count: "exact", head: true })
      .eq("allocation_id", id)
      .eq("room_id", destinationRoomId),
  ]);

  if (roomError || !room || !room.active) {
    return NextResponse.json({ error: "Destination room is unavailable" }, { status: 409 });
  }
  if (countError) {
    return NextResponse.json({ error: countError.message }, { status: 500 });
  }
  if ((count ?? 0) >= room.capacity) {
    return NextResponse.json({ error: "Destination room is at capacity" }, { status: 409 });
  }

  const { data: updated, error: updateError } = await admin.supabase
    .from("allocation_assignments")
    .update({
      room_id: room.id,
      room_snapshot: { id: room.id, name: room.name, capacity: room.capacity },
      seat_number: (count ?? 0) + 1,
    })
    .eq("id", assignmentId)
    .select("id,room_id,room_snapshot,seat_number")
    .single();

  if (updateError || !updated) {
    return NextResponse.json({ error: updateError?.message ?? "Could not move student" }, { status: 500 });
  }

  await admin.supabase.from("audit_logs").insert({
    actor_id: admin.userId,
    entity_type: "allocation_assignment",
    entity_id: assignmentId,
    action: "move",
    details: {
      allocation_id: id,
      old_room_id: assignment.room_id,
      new_room_id: room.id,
      timestamp: new Date().toISOString(),
    },
  });

  return NextResponse.json({
    assignment: {
      id: updated.id,
      room: { id: room.id, name: room.name, capacity: room.capacity },
      room_snapshot: updated.room_snapshot,
    },
  });
}
