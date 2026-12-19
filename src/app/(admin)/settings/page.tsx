import { AcademicYearSettings } from "@/components/academic-year-settings";
import { getAdministratorContext } from "@/lib/admin-api";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  const context = await getAdministratorContext();
  if (!context) {
    return (
      <div className="p-5 lg:p-8">
        <h1 className="text-2xl font-bold text-[#102a43]">Settings</h1>
        <p role="alert" className="mt-4 rounded-md border border-[#efb4b4] bg-[#fff5f5] px-4 py-3 text-sm text-[#9b2c2c]">
          Administrator access is required to manage academic years.
        </p>
      </div>
    );
  }

  const { data: setting, error: settingError } = await context.supabase
    .from("system_settings")
    .select("active_academic_year_id")
    .eq("id", 1)
    .single();

  const [{ data: activeYear, error: yearError }, { data: history, error: historyError }] = await Promise.all([
    setting
      ? context.supabase
          .from("academic_years")
          .select("id,label,start_year")
          .eq("id", setting.active_academic_year_id)
          .single()
      : Promise.resolve({ data: null, error: settingError }),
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

  const error = settingError ?? yearError ?? historyError;
  if (error || !activeYear) {
    return (
      <div className="p-5 lg:p-8">
        <h1 className="text-2xl font-bold text-[#102a43]">Settings</h1>
        <p role="alert" className="mt-4 rounded-md border border-[#efb4b4] bg-[#fff5f5] px-4 py-3 text-sm text-[#9b2c2c]">
          Could not load academic-year settings: {error?.message ?? "No active academic year is configured."}
        </p>
      </div>
    );
  }

  return (
    <div className="p-5 lg:p-8">
      <h1 className="text-2xl font-bold text-[#102a43]">Settings</h1>
      <p className="mt-1 text-sm text-[#627d98]">Central academic-year control and transition history.</p>
      <AcademicYearSettings
        activeAcademicYear={activeYear}
        history={(history ?? []) as unknown as Array<{
          id: string;
          changed_at: string;
          from_year: { id: string; label: string } | null;
          to_year: { id: string; label: string } | null;
          actor: { full_name: string } | null;
        }>}
      />
    </div>
  );
}
