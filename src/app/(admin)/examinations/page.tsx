import { createClient } from "@/lib/supabase/server";
import { ExaminationDirectory, type ExaminationRecord, type YearOption } from "@/components/examination-directory";

export const dynamic = "force-dynamic";

export default async function ExaminationsPage() {
  const supabase = await createClient();
  const [
    { data: examinations, error: examinationError },
    { data: academicYears, error: yearError },
    { data: setting, error: settingError },
  ] = await Promise.all([
    supabase
      .from("examinations")
      .select("id,display_id,name,examination_type,academic_year,academic_year_id,term,term_id,status,created_at,year_record:academic_years(id,label,start_year),term_record:terms(id,name,term_number)")
      .order("created_at", { ascending: false }),
    supabase
      .from("academic_years")
      .select("id,label,start_year,terms(id,name,term_number)")
      .order("start_year", { ascending: false }),
    supabase
      .from("system_settings")
      .select("active_academic_year_id")
      .eq("id", 1)
      .single(),
  ]);

  const activeAcademicYear = (academicYears ?? []).find((year) => year.id === setting?.active_academic_year_id);
  if (examinationError || yearError || settingError || !activeAcademicYear) {
    return (
      <div className="p-5 lg:p-8">
        <div className="rounded-md border border-[#efb4b4] bg-[#fff5f5] px-4 py-3 text-sm text-[#9b2c2c]">
          Could not load examination data: {examinationError?.message ?? yearError?.message ?? settingError?.message ?? "The active academic year is not configured."}
        </div>
      </div>
    );
  }

  return (
    <div className="p-5 lg:p-8">
      <ExaminationDirectory
        key={activeAcademicYear.id}
        initialExaminations={(examinations ?? []) as unknown as ExaminationRecord[]}
        initialYears={(academicYears ?? []) as unknown as YearOption[]}
        initialActiveAcademicYear={activeAcademicYear as unknown as YearOption}
      />
    </div>
  );
}
