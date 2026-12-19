import { NextResponse } from "next/server";
import { getAdministratorContext } from "@/lib/admin-api";

export async function GET() {
  const context = await getAdministratorContext();
  if (!context) {
    return NextResponse.json({ error: "Administrator access required" }, { status: 401 });
  }

  const [{ data: years, error: yearsError }, { data: setting, error: settingError }, { data: history, error: historyError }] = await Promise.all([
    context.supabase
      .from("academic_years")
      .select("id,label,start_year,terms(id,name,term_number)")
      .order("start_year", { ascending: false }),
    context.supabase
      .from("system_settings")
      .select("active_academic_year_id")
      .eq("id", 1)
      .single(),
    context.supabase
      .from("academic_year_transition_history")
      .select(`
        id,
        changed_at,
        from_year:academic_years!academic_year_transition_history_from_fkey(id,label),
        to_year:academic_years!academic_year_transition_history_to_fkey(id,label),
        actor:profiles!academic_year_transition_history_actor_fkey(full_name)
      `)
      .order("changed_at", { ascending: false })
      .limit(20),
  ]);

  const queryError = yearsError ?? settingError ?? historyError;
  if (queryError || !setting) {
    return NextResponse.json({ error: queryError?.message ?? "Active academic year is not configured" }, { status: 500 });
  }
  const activeAcademicYear = (years ?? []).find((year) => year.id === setting.active_academic_year_id) ?? null;
  if (!activeAcademicYear) {
    return NextResponse.json({ error: "Active academic year is not configured" }, { status: 503 });
  }
  return NextResponse.json({
    academicYears: years ?? [],
    activeAcademicYear,
    transitionHistory: history ?? [],
  });
}
