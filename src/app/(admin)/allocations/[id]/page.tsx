import Link from "next/link";
import { notFound } from "next/navigation";
import { AllocationResults, type AllocationAssignmentResult } from "@/components/allocation-results";
import { PublishAllocationButton } from "@/components/allocation-workflow";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

export default async function AllocationDetailsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();
  const [
    { data: allocation, error },
    { data: activeSetting, error: activeSettingError },
  ] = await Promise.all([
    supabase
      .from("allocations")
      .select("*,examination:examinations!allocations_examination_id_fkey(id,name,display_id,examination_type,academic_year,term)")
      .eq("id", id)
      .single(),
    supabase
      .from("system_settings")
      .select("active_academic_year_id")
      .eq("id", 1)
      .single(),
  ]);

  if (error || !allocation) notFound();
  if (activeSettingError || !activeSetting) {
    return (
      <div className="p-5 lg:p-8">
        <p role="alert" className="rounded-md border border-[#efb4b4] bg-[#fff5f5] px-4 py-3 text-sm text-[#9b2c2c]">
          Could not load the active academic year: {activeSettingError?.message ?? "No active year is configured."}
        </p>
      </div>
    );
  }

  const { data: assignmentRows, error: assignmentError } = await supabase
    .from("allocation_assignments")
    .select("id,seat_number,student_snapshot,room_snapshot,student:students(id,full_name,first_name,last_name,student_id),room:examination_rooms(id,name,capacity)")
    .eq("allocation_id", id)
    .order("room_id")
    .order("seat_number");

  const exam = allocation.examination as {
    id: string;
    name: string;
    display_id: string;
    academic_year: string;
    term: string;
  };
  const { data: roomSelections } = await supabase
    .from("examination_room_selections")
    .select("room:examination_rooms(id,name,capacity,active)")
    .eq("examination_id", exam.id);
  const { data: creator } = allocation.created_by
    ? await supabase.from("profiles").select("full_name").eq("id", allocation.created_by).maybeSingle()
    : { data: null };

  const assignments = (assignmentRows ?? []) as unknown as AllocationAssignmentResult[];
  const availableRooms = (roomSelections ?? [])
    .map((selection) => {
      const relation = selection.room as unknown;
      const room = (Array.isArray(relation) ? relation[0] : relation) as
        | { id: string; name: string; capacity: number; active: boolean }
        | null;
      return room?.active ? { id: room.id, name: room.name, capacity: room.capacity } : null;
    })
    .filter((room): room is { id: string; name: string; capacity: number } => room !== null);

  return (
    <div className="p-5 lg:p-8">
      <div className="mb-6">
        <Link href={exam ? `/examinations/${exam.id}` : "/allocations"} className="text-sm font-semibold text-[#486581] hover:underline">← Examination details</Link>
        <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[#102a43]">{allocation.display_id}</h1>
            <p className="mt-1 text-sm text-[#627d98]">Version {allocation.version} · {exam?.name}</p>
          </div>
          <PublishAllocationButton
            allocationId={id}
            published={allocation.is_current && allocation.status === "published"}
            canPublish={allocation.academic_year_id === activeSetting.active_academic_year_id}
          />
        </div>
      </div>

      <section className="mb-6 grid gap-4 rounded-lg border border-[#dde5ed] bg-white p-5 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ["Examination", exam?.display_id ?? "—"],
          ["Academic year and term", `${exam?.academic_year ?? "—"} · ${exam?.term ?? "—"}`],
          ["Status", allocation.status],
          ["Created", new Date(allocation.created_at).toLocaleString()],
          ["Students", allocation.allocated_students],
          ["Rooms used", allocation.total_rooms_used],
          ["Randomisation seed", allocation.random_seed],
          ["Created by", creator?.full_name || allocation.created_by || "Unknown"],
          ["Version", allocation.version],
        ].map(([label, value]) => (
          <div key={label}>
            <p className="text-xs font-bold uppercase tracking-wider text-[#829ab1]">{label}</p>
            <p className="mt-1 break-words font-semibold text-[#243b53]">{value}</p>
          </div>
        ))}
      </section>

      {assignmentError ? (
        <p role="alert" className="rounded-md border border-[#efb4b4] bg-[#fff5f5] px-4 py-3 text-sm text-[#9b2c2c]">
          Could not load assignments: {assignmentError.message}
        </p>
      ) : (
        <AllocationResults
          allocationId={id}
          examinationName={exam.name}
          academicYear={exam.academic_year}
          term={exam.term}
          assignments={assignments}
          availableRooms={availableRooms}
          canAdjust={allocation.is_current && allocation.status === "published"}
        />
      )}
    </div>
  );
}
