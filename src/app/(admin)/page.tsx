import Link from "next/link";
import { Plus, WandSparkles, Users, DoorOpen, Layers3, Armchair, Pencil } from "lucide-react";
import { createClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

async function getDashboardData() {
  try {
    const supabase = await createClient();
    const [students, pendingIds, classes, rooms, examinations, allocations, setting] = await Promise.all([
      supabase.from("students").select("id", { count: "exact", head: true }).eq("status", "active"),
      supabase.from("students").select("id", { count: "exact", head: true }).is("student_id", null),
      supabase.from("classes").select("id", { count: "exact", head: true }),
      supabase.from("examination_rooms").select("id, capacity, active", { count: "exact" }),
      supabase.from("examinations").select("id", { count: "exact", head: true }),
      supabase.from("allocations").select("id, created_at, examination_id").order("created_at", { ascending: false }).limit(1),
      supabase.from("system_settings").select("active_academic_year_id").eq("id", 1).single(),
    ]);
    const activeYearResult = setting.data
      ? await supabase.from("academic_years").select("id,label,start_year").eq("id", setting.data.active_academic_year_id).single()
      : { data: null, error: setting.error };
    const population = await supabase
      .from("students")
      .select("class:classes(name)")
      .eq("status", "active");
    const [transfers, withdrawn] = await Promise.all([
      supabase
        .from("student_transfer_history")
        .select("id,transfer_date")
        .order("transfer_date", { ascending: false })
        .limit(5),
      supabase
        .from("students")
        .select("id,withdrawn_at")
        .eq("status", "withdrawn")
        .order("withdrawn_at", { ascending: false })
        .limit(5),
    ]);
    const populationByClass = new Map<string, number>();
    for (const row of (population.data ?? []) as unknown as Array<{ class: { name: string } | null }>) {
      const name = row.class?.name;
      if (name) populationByClass.set(name, (populationByClass.get(name) ?? 0) + 1);
    }
    const activeRooms = rooms.data?.filter((room) => room.active) ?? [];
    return {
      configured: true,
      students: students.count ?? 0,
      classes: classes.count ?? 0,
      rooms: activeRooms.length,
      capacity: activeRooms.reduce((sum, room) => sum + room.capacity, 0),
      examinations: examinations.count ?? 0,
      activeAcademicYear: activeYearResult.data,
      recentAllocation: allocations.data?.[0] ?? null,
      populationByClass: Object.fromEntries(populationByClass),
      pendingIds: pendingIds.count ?? 0,
      recentTransfers: transfers.data ?? [],
      recentlyWithdrawn: withdrawn.data ?? [],
    };
  } catch (error) {
    console.error("Dashboard query failed", error);
    return { configured: false, students: 0, pendingIds: 0, classes: 0, rooms: 0, capacity: 0, examinations: 0, activeAcademicYear: null, recentAllocation: null, populationByClass: {}, recentTransfers: [], recentlyWithdrawn: [] };
  }
}

export default async function Dashboard() {
  const data = await getDashboardData();
  const cards = [
    { label: "Active Students", value: data.students, icon: Users, tone: "blue" },
    { label: "Pending Permanent IDs", value: data.pendingIds, icon: Pencil, tone: "gold" },
    { label: "Student Classes", value: data.classes, icon: Layers3, tone: "gold" },
    { label: "Active Exam Rooms", value: data.rooms, icon: DoorOpen, tone: "green" },
    { label: "Seating Capacity", value: data.capacity, icon: Armchair, tone: "purple" },
  ];

  return (
    <div className="p-5 lg:p-8">
      <div className="mb-7 flex items-start justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#102a43]">Examination Overview</h1>
          <p className="mt-1 text-sm text-[#627d98]">Monitor student readiness and examination allocations.</p>
        </div>
        {!data.configured && (
          <span className="rounded-md border border-[#d6b866] bg-[#fff9e6] px-3 py-2 text-xs font-semibold text-[#725a16]">
            Supabase setup required
          </span>
        )}
      </div>

      <section className="mb-6 rounded-lg border border-[#c7a34b]/40 bg-white p-5 shadow-[0_1px_2px_rgba(16,42,67,.04)]">
        <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#9a7a29]">Active Academic Year</p>
        <p className="mt-1 text-2xl font-bold text-[#102a43]">{data.activeAcademicYear?.label ?? "Not configured"}</p>
      </section>

      <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        {cards.map((card) => {
          const Icon = card.icon;
          return (
            <article key={card.label} className="rounded-lg border border-[#dde5ed] bg-white p-5 shadow-[0_1px_2px_rgba(16,42,67,.04)]">
              <div className="flex items-center justify-between">
                <div className={`flex h-10 w-10 items-center justify-center rounded-lg bg-[#edf2f7] text-[#102a43]`}>
                  <Icon className="h-5 w-5" />
                </div>
                <p className="text-2xl font-bold text-[#102a43]">{card.value}</p>
              </div>
              <p className="mt-4 text-sm font-semibold text-[#486581]">{card.label}</p>
            </article>
          );
        })}
      </section>

      <section className="mt-6 grid gap-6 xl:grid-cols-[1.55fr_.75fr]">
        <article className="rounded-lg border border-[#dde5ed] bg-white p-5">
          <div className="mb-5 flex items-center justify-between">
            <div>
              <h2 className="font-bold text-[#102a43]">Student Population</h2>
              <p className="mt-1 text-xs text-[#829ab1]">Registered students by class</p>
            </div>
          </div>
          <div className="flex h-64 items-end justify-center gap-3 rounded-md border border-dashed border-[#d9e2ec] bg-[#fafbfc] px-4 pb-4">
            {["1A","1B","1C","1D","2A","2B","3A","3B","4 Arts","4 Sciences","5 Arts","5 Sciences","6 Arts","6 Sciences"].map((label) => (
              <div key={label} className="flex h-full flex-1 flex-col items-center justify-end">
                {(() => {
                  const count = data.populationByClass[label] ?? 0;
                  const maximum = Math.max(1, ...Object.values(data.populationByClass));
                  return (
                    <>
                      <div className="w-full max-w-7 rounded-t-sm bg-[#9fb3c8]" style={{ height: `${count ? Math.max(8, (count / maximum) * 100) : 3}%` }} />
                      <span className="mt-2 truncate text-[9px] font-semibold text-[#829ab1]" title={label}>{label}</span>
                    </>
                  );
                })()}
              </div>
            ))}
          </div>
        </article>

        <article className="rounded-lg border border-[#dde5ed] bg-white p-5">
          <h2 className="font-bold text-[#102a43]">Quick Actions</h2>
          <p className="mt-1 text-xs text-[#829ab1]">Common examination tasks</p>
          <div className="mt-5 space-y-3">
            <Link href="/students" className="flex h-12 items-center gap-3 rounded-md border border-[#dde5ed] px-4 text-sm font-semibold text-[#334e68] hover:border-[#c7a34b]">
              <Plus className="h-4 w-4 text-[#c7a34b]" /> Add Student
            </Link>
            <Link href="/examinations" className="flex h-12 items-center gap-3 rounded-md border border-[#dde5ed] px-4 text-sm font-semibold text-[#334e68] hover:border-[#c7a34b]">
              <Plus className="h-4 w-4 text-[#c7a34b]" /> Create Examination
            </Link>
            <Link href="/allocations" className="flex h-12 items-center gap-3 rounded-md border border-[#dde5ed] px-4 text-sm font-semibold text-[#334e68] hover:border-[#c7a34b]">
              <WandSparkles className="h-4 w-4 text-[#c7a34b]" /> Generate Allocation
            </Link>
          </div>
        </article>
      </section>

      <section className="mt-6 grid gap-6 md:grid-cols-2">
        <article className="rounded-lg border border-[#dde5ed] bg-white p-5">
          <h2 className="font-bold text-[#102a43]">Recent Examination Activity</h2>
          <div className="mt-5 flex h-32 items-center justify-center rounded-md bg-[#f8fafc] text-sm text-[#829ab1]">
            {data.examinations ? `${data.examinations} examination(s) in the database` : "No examinations recorded yet"}
          </div>
        </article>
        <article className="rounded-lg border border-[#dde5ed] bg-white p-5">
          <h2 className="font-bold text-[#102a43]">Most Recent Allocation</h2>
          <div className="mt-5 flex h-32 items-center justify-center rounded-md bg-[#f8fafc] text-sm text-[#829ab1]">
            {data.recentAllocation ? "Allocation available for review" : "No allocation generated yet"}
          </div>
        </article>
      </section>

      <section className="mt-6 grid gap-6 md:grid-cols-2">
        <article className="rounded-lg border border-[#dde5ed] bg-white p-5">
          <h2 className="font-bold text-[#102a43]">Recent Student Transfers</h2>
          <div className="mt-4 space-y-2">
            {data.recentTransfers.length > 0 ? data.recentTransfers.map((transfer) => (
              <div key={transfer.id} className="rounded-md bg-[#f8fafc] px-3 py-2 text-sm text-[#486581]">
                {new Date(transfer.transfer_date).toLocaleDateString()}
              </div>
            )) : (
              <div className="rounded-md bg-[#f8fafc] px-3 py-6 text-center text-sm text-[#829ab1]">No transfers recorded</div>
            )}
          </div>
        </article>
        <article className="rounded-lg border border-[#dde5ed] bg-white p-5">
          <h2 className="font-bold text-[#102a43]">Recently Removed Students</h2>
          <div className="mt-4 space-y-2">
            {data.recentlyWithdrawn.length > 0 ? data.recentlyWithdrawn.map((student) => (
              <div key={student.id} className="rounded-md bg-[#f8fafc] px-3 py-2 text-sm text-[#486581]">
                Removed {student.withdrawn_at ? new Date(student.withdrawn_at).toLocaleDateString() : ""}
              </div>
            )) : (
              <div className="rounded-md bg-[#f8fafc] px-3 py-6 text-center text-sm text-[#829ab1]">No removed students</div>
            )}
          </div>
        </article>
      </section>
    </div>
  );
}
