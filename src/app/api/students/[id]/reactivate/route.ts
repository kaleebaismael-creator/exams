import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { z } from "zod";

export async function POST(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const supabase = await createClient();
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData.user) {
    return NextResponse.json({ error: "Authentication required" }, { status: 401 });
  }

  const parsed = z.object({ destinationClassId: z.string().uuid() }).safeParse(await request.json());
  if (!parsed.success) {
    return NextResponse.json({ error: "Select a destination class" }, { status: 400 });
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", authData.user.id)
    .single();
  if (profile?.role !== "administrator") {
    return NextResponse.json({ error: "Administrator access required" }, { status: 401 });
  }

  const { id } = await context.params;
  const { error } = await supabase.rpc("reactivate_student", {
    p_student_id: id,
    p_destination_class_id: parsed.data.destinationClassId,
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  return NextResponse.json({ success: true });
}
