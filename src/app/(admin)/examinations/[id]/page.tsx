import Link from "next/link";
import { notFound } from "next/navigation";
import { AllocationWorkflow } from "@/components/allocation-workflow";
import { InvigilationWorkflow } from "@/components/invigilation-workflow";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

const statusNames: Record<string, string> = {
  draft: "Draft",
  created: "Created",
  ready_for_allocation: "Ready for allocation",
  allocated: "Allocated",
  published: "Published",
  completed: "Completed",
};

export default async function ExaminationDetailsPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();
  const [
    { data: examination, error },
    { data: activeSetting, error: activeSettingError },
  ] = await Promise.all([
    supabase
      .from("examinations")
      .select("*,year_record:academic_years(id,label,start_year),term_record:terms(id,name,term_number)")
      .eq("id", id)
      .single(),
    supabase
      .from("system_settings")
      .select("active_academic_year_id")
      .eq("id", 1)
      .single(),
  ]);

  if (error || !examination) notFound();
  if (activeSettingError || !activeSetting) {
    return (
      <div className="p-5 lg:p-8">
        <p role="alert" className="rounded-md border border-[#efb4b4] bg-[#fff5f5] px-4 py-3 text-sm text-[#9b2c2c]">
          Could not load the active academic year: {activeSettingError?.message ?? "No active year is configured."}
        </p>
      </div>
    );
  }
  const { data: activeYear, error: activeYearError } = await supabase
    .from("academic_years")
    .select("id,label")
    .eq("id", activeSetting.active_academic_year_id)
    .single();
  if (activeYearError || !activeYear) {
    return (
      <div className="p-5 lg:p-8">
        <p role="alert" className="rounded-md border border-[#efb4b4] bg-[#fff5f5] px-4 py-3 text-sm text-[#9b2c2c]">
          Could not load the active academic year: {activeYearError?.message ?? "No active year is configured."}
        </p>
      </div>
    );
  }

  const { data: allocations, error: allocationError } = await supabase
    .from("allocations")
    .select("id,display_id,version,status,total_students,allocated_students,unallocated_students,total_rooms_used,created_at,is_current")
    .eq("examination_id", id)
    .order("version", { ascending: false });

  const eligible =
    examination.academic_year_id === activeYear.id &&
    !["completed", "draft"].includes(examination.status);

  return (
    <div className="p-5 lg:p-8">
      <div className="mb-6">
        <Link href="/examinations" className="text-sm font-semibold text-[#486581] hover:underline">← Examinations</Link>
        <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-bold text-[#102a43]">{examination.name}</h1>
            <p className="mt-1 font-mono text-sm text-[#627d98]">{examination.display_id}</p>
            <p className="mt-2 text-sm text-[#627d98]">Active academic year: <strong className="text-[#102a43]">{activeYear.label}</strong></p>
          </div>
          <span className="rounded-full bg-[#edf2f7] px-3 py-1.5 text-sm font-semibold text-[#486581]">{statusNames[examination.status] ?? examination.status}</span>
        </div>
      </div>

      <section className="mb-6 grid gap-4 rounded-lg border border-[#dde5ed] bg-white p-5 sm:grid-cols-2 lg:grid-cols-4">
        {[
          ["Academic year", examination.year_record?.label ?? examination.academic_year],
          ["Term", examination.term_record?.name ?? examination.term],
          ["Examination type", examination.examination_type],
          ["Duration", `${examination.duration_days ?? 1} examination day(s)`],
          ["Start date", examination.start_date ? new Date(`${examination.start_date}T00:00:00`).toLocaleDateString() : "Not set"],
          ["Created", new Date(examination.created_at).toLocaleString()],
        ].map(([label, value]) => (
          <div key={label}>
            <p className="text-xs font-bold uppercase tracking-wider text-[#829ab1]">{label}</p>
            <p className="mt-1 font-semibold text-[#243b53]">{value}</p>
          </div>
        ))}
      </section>

      <AllocationWorkflow examinationId={id} eligible={eligible} />
      <InvigilationWorkflow examinationId={id} />

      <section className="mt-6 rounded-lg border border-[#dde5ed] bg-white">
        <div className="border-b border-[#edf2f7] px-5 py-4">
          <h2 className="font-bold text-[#102a43]">Allocation History</h2>
          <p className="mt-1 text-sm text-[#829ab1]">Prior versions are retained and never overwritten.</p>
        </div>
        {allocationError ? (
          <p className="p-5 text-sm text-[#9b2c2c]">{allocationError.message}</p>
        ) : allocations?.length ? (
          <div className="divide-y divide-[#edf2f7]">
            {allocations.map((allocation) => (
              <Link key={allocation.id} href={`/allocations/${allocation.id}`} className="flex flex-wrap items-center justify-between gap-3 px-5 py-4 hover:bg-[#f8fafc]">
                <div>
                  <p className="font-semibold text-[#243b53]">{allocation.display_id} · Version {allocation.version}</p>
                  <p className="mt-1 text-xs text-[#829ab1]">{new Date(allocation.created_at).toLocaleString()} · {allocation.total_students} students · {allocation.total_rooms_used} rooms</p>
                </div>
                <div className="flex items-center gap-3">
                  <span className="rounded-full bg-[#edf2f7] px-2.5 py-1 text-xs font-semibold text-[#486581]">{allocation.status}</span>
                  {allocation.is_current && <span className="text-xs font-semibold text-[#277a50]">Current</span>}
                </div>
              </Link>
            ))}
          </div>
        ) : (
          <p className="p-6 text-center text-sm text-[#829ab1]">No allocation has been generated for this examination.</p>
        )}
      </section>
    </div>
  );
}
