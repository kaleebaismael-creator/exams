import { createClient } from "@/lib/supabase/server";
import { TeacherRegistry, type TeacherRecord } from "@/components/teacher-registry";

export const dynamic = "force-dynamic";

export default async function TeachersPage() {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("teachers")
    .select("id,staff_number,first_name,last_name,full_name,department,status")
    .order("last_name");

  return (
    <div className="p-5 lg:p-8">
      <h1 className="text-2xl font-bold text-[#102a43]">Teacher Management</h1>
      <p className="mt-1 text-sm text-[#627d98]">Manage the active and archived invigilation registry.</p>
      {error ? (
        <p role="alert" className="mt-5 rounded-md border border-[#efb4b4] bg-[#fff5f5] p-4 text-sm text-[#9b2c2c]">
          Could not load teachers: {error.message}
        </p>
      ) : (
        <div className="mt-6">
          <TeacherRegistry initialTeachers={(data ?? []) as TeacherRecord[]} />
        </div>
      )}
    </div>
  );
}
