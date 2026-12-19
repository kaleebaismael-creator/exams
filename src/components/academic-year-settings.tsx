"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";

interface AcademicYear {
  id: string;
  label: string;
  start_year: number;
}

interface TransitionHistory {
  id: string;
  changed_at: string;
  from_year: { id: string; label: string } | null;
  to_year: { id: string; label: string } | null;
  actor: { full_name: string } | null;
}

export function AcademicYearSettings({
  activeAcademicYear,
  history,
}: {
  activeAcademicYear: AcademicYear;
  history: TransitionHistory[];
}) {
  const router = useRouter();
  const [dialogOpen, setDialogOpen] = useState(false);
  const [finalConfirmation, setFinalConfirmation] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const nextLabel = `${activeAcademicYear.start_year + 1}–${activeAcademicYear.start_year + 2}`;

  async function transitionYear() {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/academic-years/transition", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ expectedActiveAcademicYearId: activeAcademicYear.id }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not change the active academic year");
      setMessage(`${body.transition.activeAcademicYear.label} is now the active academic year.`);
      setDialogOpen(false);
      setFinalConfirmation(false);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not change the active academic year");
    } finally {
      setLoading(false);
    }
  }

  return (
    <>
      <section className="mt-6 grid max-w-4xl gap-5 lg:grid-cols-[1fr_auto]">
        <div className="rounded-lg border border-[#dde5ed] bg-white p-5">
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-[#9a7a29]">Current active academic year</p>
          <p className="mt-2 text-3xl font-bold text-[#102a43]">{activeAcademicYear.label}</p>
          <p className="mt-2 text-sm text-[#627d98]">Next consecutive year: <strong className="text-[#243b53]">{nextLabel}</strong></p>
        </div>
        <div className="flex items-center">
          <button
            type="button"
            disabled={activeAcademicYear.start_year >= 2100}
            onClick={() => { setError(""); setMessage(""); setFinalConfirmation(false); setDialogOpen(true); }}
            className="rounded-md bg-[#102a43] px-5 py-3 text-sm font-semibold text-white disabled:opacity-50"
          >
            Change Academic Year
          </button>
        </div>
      </section>

      {message && <p role="status" className="mt-5 max-w-4xl rounded-md border border-[#b7dec6] bg-[#f2faf5] px-4 py-3 text-sm text-[#277a50]">{message}</p>}

      <section className="mt-6 max-w-4xl overflow-hidden rounded-lg border border-[#dde5ed] bg-white">
        <div className="border-b border-[#edf2f7] px-5 py-4">
          <h2 className="font-bold text-[#102a43]">Academic-Year Transition History</h2>
          <p className="mt-1 text-sm text-[#829ab1]">Transitions preserve the prior year&apos;s examinations, allocations, and assignments.</p>
        </div>
        {history.length ? (
          <div className="divide-y divide-[#edf2f7]">
            {history.map((item) => (
              <div key={item.id} className="flex flex-wrap justify-between gap-3 px-5 py-4">
                <div>
                  <p className="font-semibold text-[#243b53]">{item.from_year?.label ?? "Unknown"} → {item.to_year?.label ?? "Unknown"}</p>
                  <p className="mt-1 text-xs text-[#829ab1]">Changed by {item.actor?.full_name || "Administrator"}</p>
                </div>
                <time className="text-sm text-[#627d98]">{new Date(item.changed_at).toLocaleString()}</time>
              </div>
            ))}
          </div>
        ) : (
          <p className="px-5 py-8 text-center text-sm text-[#829ab1]">No transitions yet. The initial year is {activeAcademicYear.label}.</p>
        )}
      </section>

      {dialogOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#102a43]/40 p-4" role="dialog" aria-modal="true" aria-labelledby="year-transition-title">
          <section className="w-full max-w-lg rounded-lg bg-white p-6 shadow-xl">
            <h2 id="year-transition-title" className="text-xl font-bold text-[#102a43]">
              {finalConfirmation ? "Final confirmation" : "Review academic-year change"}
            </h2>
            <div className="mt-5 grid gap-3 sm:grid-cols-2">
              <div className="rounded-md bg-[#f8fafc] p-4">
                <p className="text-xs font-bold uppercase text-[#829ab1]">Current year</p>
                <p className="mt-1 text-lg font-bold text-[#243b53]">{activeAcademicYear.label}</p>
              </div>
              <div className="rounded-md bg-[#f8fafc] p-4">
                <p className="text-xs font-bold uppercase text-[#829ab1]">Next year</p>
                <p className="mt-1 text-lg font-bold text-[#243b53]">{nextLabel}</p>
              </div>
            </div>
            <p className="mt-4 text-sm leading-6 text-[#486581]">
              The new academic year starts with an empty examination workspace. Previous examinations, allocations,
              student assignments, students, and rooms remain unchanged and accessible in history.
            </p>
            {finalConfirmation && (
              <p className="mt-4 rounded-md border border-[#e7d59e] bg-[#fff9e6] px-3 py-2 text-sm font-semibold text-[#725a16]">
                Confirming will immediately make {nextLabel} the only year available for new examinations.
              </p>
            )}
            {error && <p role="alert" className="mt-4 rounded-md border border-[#efb4b4] bg-[#fff5f5] px-3 py-2 text-sm text-[#9b2c2c]">{error}</p>}
            <div className="mt-6 flex flex-wrap justify-end gap-3">
              <button type="button" disabled={loading} onClick={() => setDialogOpen(false)} className="rounded-md border border-[#cbd5e1] px-4 py-2.5 text-sm font-semibold text-[#486581]">Cancel</button>
              {!finalConfirmation ? (
                <button type="button" onClick={() => setFinalConfirmation(true)} className="rounded-md bg-[#102a43] px-4 py-2.5 text-sm font-semibold text-white">
                  Continue to final confirmation
                </button>
              ) : (
                <button type="button" disabled={loading} onClick={transitionYear} className="rounded-md bg-[#102a43] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
                  {loading ? "Changing year..." : `Confirm and activate ${nextLabel}`}
                </button>
              )}
            </div>
          </section>
        </div>
      )}
    </>
  );
}
