import Link from "next/link";
import {
  AllocationLocationSearch,
  type AllocationLocationRecord,
} from "@/components/allocation-location-search";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

type AllocationRecord = {
  id: string;
  display_id: string;
  version: number;
  status: string;
  total_students: number;
  total_rooms_used: number;
  created_at: string;
  is_current: boolean;
  examination: {
    id: string;
    name: string;
    display_id: string;
    examination_type: string;
    academic_year: string;
    term: string;
  } | null;
};

export default async function AllocationsPage() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("allocations")
    .select("id,display_id,version,status,total_students,total_rooms_used,created_at,is_current,examination:examinations!allocations_examination_id_fkey(id,name,display_id,examination_type,academic_year,term)")
    .order("created_at", { ascending: false });

  const allocations = (data ?? []) as unknown as AllocationRecord[];
  const allocationIds = allocations.map((allocation) => allocation.id);
  const { data: assignmentRows } = allocationIds.length
    ? await supabase
        .from("allocation_assignments")
        .select("allocation_id,student_snapshot,student:students(id,full_name,first_name,last_name,student_id),room:examination_rooms(id,name)")
        .in("allocation_id", allocationIds)
    : { data: [] };

  const allocationById = new Map(allocations.map((allocation) => [allocation.id, allocation]));
  const locations = (assignmentRows ?? []).map((row): AllocationLocationRecord => {
    const relation = row.student as unknown;
    const student = (Array.isArray(relation) ? relation[0] : relation) as
      | { full_name: string; first_name: string | null; last_name: string | null; student_id: string | null }
      | null;
    const roomRelation = row.room as unknown;
    const room = (Array.isArray(roomRelation) ? roomRelation[0] : roomRelation) as
      | { name: string }
      | null;
    const snapshot = (row.student_snapshot ?? {}) as Record<string, unknown>;
    const allocation = allocationById.get(String(row.allocation_id));
    const exam = allocation?.examination ?? null;
    const seniorLevel = snapshot.senior_level ? String(snapshot.senior_level) : "";
    const classLabel = snapshot.class_name ? String(snapshot.class_name) : "";
    return {
      allocationId: String(row.allocation_id),
      studentName: student?.full_name
        ?? String(snapshot.full_name ?? [student?.first_name ?? snapshot.first_name, student?.last_name ?? snapshot.last_name].filter(Boolean).join(" "))
        ?? "Student unavailable",
      studentId: student?.student_id ?? (snapshot.student_id ? String(snapshot.student_id) : ""),
      className: seniorLevel && classLabel ? `${seniorLevel} · ${classLabel}` : classLabel || seniorLevel,
      roomName: room?.name ?? String(snapshot.room_name ?? "Room unavailable"),
      allocationDisplayId: allocation?.display_id ?? "Allocation unavailable",
      allocationVersion: allocation?.version ?? 0,
      isCurrent: allocation?.is_current ?? false,
      examinationName: exam?.name ?? "Examination unavailable",
      examinationDisplayId: exam?.display_id ?? "—",
      academicYear: exam?.academic_year ?? "—",
      term: exam?.term ?? "—",
    };
  });
  const groups = new Map<string, AllocationRecord[]>();
  for (const allocation of allocations) {
    const exam = allocation.examination;
    const group = exam ? `${exam.academic_year} · ${exam.term}` : "Unknown examination";
    groups.set(group, [...(groups.get(group) ?? []), allocation]);
  }

  return (
    <div className="p-5 lg:p-8">
      <div>
        <h1 className="text-2xl font-bold text-[#102a43]">Allocations</h1>
        <p className="mt-1 text-sm text-[#627d98]">Browse allocation versions grouped by academic year and term. Each is linked to its examination.</p>
      </div>
      <AllocationLocationSearch locations={locations} />
      {error ? (
        <p role="alert" className="mt-6 rounded-md border border-[#efb4b4] bg-[#fff5f5] px-4 py-3 text-sm text-[#9b2c2c]">Could not load allocations: {error.message}</p>
      ) : groups.size ? (
        <div className="mt-6 space-y-6">
          {[...groups.entries()].map(([groupName, rows]) => (
            <section key={groupName} className="overflow-hidden rounded-lg border border-[#dde5ed] bg-white">
              <h2 className="border-b border-[#edf2f7] bg-[#f8fafc] px-5 py-3 font-bold text-[#243b53]">{groupName}</h2>
              <div className="divide-y divide-[#edf2f7]">
                {rows.map((allocation) => {
                  const exam = allocation.examination;
                  return (
                    <Link key={allocation.id} href={`/allocations/${allocation.id}`} className="flex flex-wrap items-center justify-between gap-4 px-5 py-4 hover:bg-[#f8fafc]">
                      <div>
                        <p className="font-semibold text-[#243b53]">{allocation.display_id} <span className="font-normal text-[#829ab1]">· Version {allocation.version}</span></p>
                        <p className="mt-1 text-sm text-[#486581]">{exam?.name ?? "Examination unavailable"} {exam && <span className="font-mono text-xs text-[#829ab1]">({exam.display_id})</span>}</p>
                        <p className="mt-1 text-xs text-[#829ab1]">{new Date(allocation.created_at).toLocaleString()} · {allocation.total_students} students · {allocation.total_rooms_used} rooms</p>
                      </div>
                      <div className="flex items-center gap-3">
                        {allocation.is_current && <span className="rounded-full bg-[#e8f4ed] px-2.5 py-1 text-xs font-semibold text-[#277a50]">Current</span>}
                        <span className="rounded-full bg-[#edf2f7] px-2.5 py-1 text-xs font-semibold text-[#486581]">{allocation.status}</span>
                      </div>
                    </Link>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      ) : (
        <section className="mt-6 rounded-lg border border-dashed border-[#cbd5e1] bg-white p-12 text-center">
          <p className="font-semibold text-[#486581]">No allocations have been generated.</p>
          <p className="mt-2 text-sm text-[#829ab1]">Open an examination to preview and generate its room allocation.</p>
          <Link href="/examinations" className="mt-4 inline-block text-sm font-semibold text-[#102a43] hover:underline">Go to examinations</Link>
        </section>
      )}
    </div>
  );
}
