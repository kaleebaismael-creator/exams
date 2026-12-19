import { NextRequest, NextResponse } from "next/server";
import { getAdministratorContext } from "@/lib/admin-api";
import { createExaminationSchema } from "@/lib/examination";

export async function GET() {
  const context = await getAdministratorContext();
  if (!context) {
    return NextResponse.json({ error: "Administrator access required" }, { status: 401 });
  }

  const { data, error } = await context.supabase
    .from("examinations")
    .select(`
      id,
      display_id,
      name,
      examination_type,
      academic_year,
      academic_year_id,
      term,
      term_id,
      status,
      duration_days,
      start_date,
      created_at,
      year_record:academic_years(id,label,start_year),
      term_record:terms(id,name,term_number)
    `)
    .order("created_at", { ascending: false });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ examinations: data ?? [] });
}

export async function POST(request: NextRequest) {
  const context = await getAdministratorContext();
  if (!context) {
    return NextResponse.json({ error: "Administrator access required" }, { status: 401 });
  }

  const parsed = createExaminationSchema.safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid examination definition", issues: parsed.error.flatten().fieldErrors },
      { status: 400 }
    );
  }

  const { data: setting, error: settingError } = await context.supabase
    .from("system_settings")
    .select("active_academic_year_id")
    .eq("id", 1)
    .single();
  if (settingError || !setting) {
    return NextResponse.json({ error: "Active academic year is not configured" }, { status: 503 });
  }

  const { data, error } = await context.supabase.rpc("create_examination", {
    p_academic_year_id: setting.active_academic_year_id,
    p_term_id: parsed.data.termId,
    p_examination_type: parsed.data.examinationType,
    p_session_label: parsed.data.sessionLabel ?? null,
    p_duration_days: parsed.data.durationDays,
    p_start_date: parsed.data.startDate ?? null,
  });
  if (error) {
    const status = error.message.toLowerCase().includes("already exists") ? 409 : 400;
    return NextResponse.json({ error: error.message }, { status });
  }

  return NextResponse.json({ examination: data }, { status: 201 });
}
