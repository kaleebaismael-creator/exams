import { createClient } from "@/lib/supabase/server";
import { ClassDirectory, type DirectoryClass, type DirectoryStudent } from "@/components/class-directory";

export const dynamic = "force-dynamic";

export default async function ClassesPage() {
  const supabase = await createClient();
  const [{ data: classes, error: classError }, { data: students, error: studentError }] = await Promise.all([
    supabase
      .from("classes")
      .select("id,name,senior_level")
      .eq("active", true)
      .order("senior_level")
      .order("name"),
    supabase
      .from("students")
      .select("id,student_id,full_name,status,class:classes(id,name,senior_level)")
      .order("full_name"),
  ]);

  if (classError || studentError) {
    return (
      <div className="p-5 lg:p-8">
        <div className="rounded-md border border-[#efb4b4] bg-[#fff5f5] px-4 py-3 text-sm text-[#9b2c2c]">
          Could not load classes: {classError?.message ?? studentError?.message}
        </div>
      </div>
    );
  }

  return (
    <div className="p-5 lg:p-8">
      <ClassDirectory
        classes={(classes ?? []) as DirectoryClass[]}
        students={(students ?? []) as unknown as DirectoryStudent[]}
      />
    </div>
  );
}
