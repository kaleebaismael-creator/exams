import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { getAdministratorContext } from "@/lib/admin-api";

const teacherSchema = z.object({
  id: z.string().uuid().optional(),
  staffNumber: z.string().trim().max(50).optional().or(z.literal("")),
  firstName: z.string().trim().min(1).max(100),
  lastName: z.string().trim().min(1).max(100),
  department: z.string().trim().max(100).optional().or(z.literal("")),
  status: z.enum(["active", "inactive"]).optional(),
});

export async function GET(request: NextRequest) {
  const admin = await getAdministratorContext();
  if (!admin) return NextResponse.json({ error: "Administrator access required" }, { status: 401 });

  const status = request.nextUrl.searchParams.get("status");
  let query = admin.supabase
    .from("teachers")
    .select("id,staff_number,first_name,last_name,full_name,department,status,created_at,updated_at")
    .order("last_name");
  if (status === "active" || status === "inactive") query = query.eq("status", status);
  const { data, error } = await query;
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ teachers: data ?? [] });
}

export async function POST(request: NextRequest) {
  const admin = await getAdministratorContext();
  if (!admin) return NextResponse.json({ error: "Administrator access required" }, { status: 401 });

  const parsed = teacherSchema.safeParse(await request.json());
  if (!parsed.success) return NextResponse.json({ error: "Invalid teacher details", issues: parsed.error.flatten() }, { status: 400 });

  const value = parsed.data;
  const staffNumber = value.staffNumber?.trim() || null;
  const fullName = `${value.firstName} ${value.lastName}`;
  const payload = {
    staff_number: staffNumber,
    first_name: value.firstName,
    last_name: value.lastName,
    full_name: fullName,
    department: value.department?.trim() || null,
    status: value.status ?? "active",
  };

  if (value.id) {
    const { data, error } = await admin.supabase
      .from("teachers")
      .update(payload)
      .eq("id", value.id)
      .select()
      .single();
    if (error) return NextResponse.json({ error: error.message }, { status: 409 });
    return NextResponse.json({ teacher: data });
  }

  const { data, error } = await admin.supabase
    .from("teachers")
    .insert(payload)
    .select()
    .single();
  if (error) return NextResponse.json({ error: error.message }, { status: 409 });
  return NextResponse.json({ teacher: data }, { status: 201 });
}
