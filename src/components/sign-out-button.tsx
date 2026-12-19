"use client";

import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { createClient } from "@/lib/supabase/client";

export function SignOutButton() {
  const router = useRouter();

  async function signOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.replace("/login");
    router.refresh();
  }

  return (
    <button
      type="button"
      onClick={signOut}
      className="flex h-9 items-center gap-2 rounded-full border border-[#dde5ed] bg-white px-3 text-xs font-semibold text-[#486581]"
    >
      <LogOut className="h-3.5 w-3.5" />
      Sign out
    </button>
  );
}
