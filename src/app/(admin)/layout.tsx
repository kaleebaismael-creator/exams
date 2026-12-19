import { Sidebar } from "@/components/sidebar";
import { SignOutButton } from "@/components/sign-out-button";

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-screen">
      <Sidebar />
      <main className="min-h-screen lg:ml-[248px]">
        <header className="flex h-[72px] items-center justify-between border-b border-[#dde5ed] bg-white px-5 lg:px-8">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[#718096]">Examination Management</p>
            <p className="mt-1 text-sm font-semibold text-[#102a43]">NHS · Academic Administration</p>
          </div>
          <SignOutButton />
        </header>
        {children}
      </main>
    </div>
  );
}
