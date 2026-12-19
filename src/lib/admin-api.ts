import { createClient } from "@/lib/supabase/server";

export async function getAdministratorContext() {
  const supabase = await createClient();
  const { data: authData, error: authError } = await supabase.auth.getUser();
  if (authError || !authData.user) return null;

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role")
    .eq("id", authData.user.id)
    .single();

  if (profileError || profile?.role !== "administrator") return null;
  return { supabase, userId: authData.user.id };
}
