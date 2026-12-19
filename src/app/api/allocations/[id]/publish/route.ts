import { NextResponse } from "next/server";
import { getAdministratorContext } from "@/lib/admin-api";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const admin = await getAdministratorContext();
  if (!admin) {
    return NextResponse.json({ error: "Administrator access required" }, { status: 401 });
  }

  const { id } = await context.params;
  const { error } = await admin.supabase.rpc("publish_allocation", {
    p_allocation_id: id,
  });
  if (error) return NextResponse.json({ error: error.message }, { status: 409 });
  return NextResponse.json({ success: true });
}
