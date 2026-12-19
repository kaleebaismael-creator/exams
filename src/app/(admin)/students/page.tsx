import { createClient } from "@/lib/supabase/server";
import { StudentRegistry, type ClassRecord, type StudentRecord } from "@/components/student-registry";

export const dynamic = "force-dynamic";

export default async function StudentsPage() {
  const supabase = await createClient();
  const [{ data: students, error: studentError }, { data: classes, error: classError }] = await Promise.all([
    supabase
      .from("students")
      .select("id,student_id,first_name,last_name,full_name,status,pending_id,withdrawal_reason,withdrawn_at,reactivated_at,created_at,updated_at,class:classes(id,name,senior_level)")
      .order("created_at", { ascending: false }),
    supabase
      .from("classes")
      .select("id,name,senior_level")
      .eq("active", true)
      .order("senior_level")
      .order("name"),
  ]);

  if (studentError || classError) {
    return (
      <div className="p-5 lg:p-8">
        <div className="rounded-md border border-[#efb4b4] bg-[#fff5f5] px-4 py-3 text-sm text-[#9b2c2c]">
          Could not load the student registry: {studentError?.message ?? classError?.message}
        </div>
      </div>
    );
  }

  return (
    <div className="p-5 lg:p-8">
      <StudentRegistry
        initialStudents={(students ?? []) as unknown as StudentRecord[]}
        classes={(classes ?? []) as ClassRecord[]}
      />
    </div>
  );
}
