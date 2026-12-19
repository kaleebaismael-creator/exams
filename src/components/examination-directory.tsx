"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Plus, Search, Trash2 } from "lucide-react";

export interface TermOption {
  id: string;
  name: string;
  term_number: number;
}

export interface YearOption {
  id: string;
  label: string;
  start_year: number;
  terms: TermOption[];
}

export interface ExaminationRecord {
  id: string;
  display_id: string;
  name: string;
  examination_type: "BOT" | "MID" | "END";
  academic_year: string;
  academic_year_id: string;
  term: string;
  term_id: string;
  status: string;
  duration_days: number;
  start_date: string | null;
  created_at: string;
  year_record: { id: string; label: string; start_year: number } | null;
  term_record: { id: string; name: string; term_number: number } | null;
}

const types = ["BOT", "MID", "END"] as const;
const statusNames: Record<string, string> = {
  draft: "Draft",
  created: "Created",
  ready_for_allocation: "Ready for allocation",
  allocated: "Allocated",
  published: "Published",
  completed: "Completed",
};

export function ExaminationDirectory({
  initialExaminations,
  initialYears,
  initialActiveAcademicYear,
}: {
  initialExaminations: ExaminationRecord[];
  initialYears: YearOption[];
  initialActiveAcademicYear: YearOption;
}) {
  const [examinations, setExaminations] = useState(initialExaminations);
  const [years, setYears] = useState(initialYears);
  const [activeAcademicYear, setActiveAcademicYear] = useState(initialActiveAcademicYear);
  const [search, setSearch] = useState("");
  const [yearFilter, setYearFilter] = useState(initialActiveAcademicYear.id);
  const [termFilter, setTermFilter] = useState("");
  const [typeFilter, setTypeFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [dialog, setDialog] = useState(false);
  const [review, setReview] = useState(false);
  const [termId, setTermId] = useState("");
  const [examinationType, setExaminationType] = useState<"BOT" | "MID" | "END">("BOT");
  const [sessionLabel, setSessionLabel] = useState("");
  const [durationDays, setDurationDays] = useState(1);
  const [startDate, setStartDate] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const selectedYear = activeAcademicYear;
  const terms = selectedYear.terms;
  const selectedTerm = terms.find((term) => term.id === termId) ?? terms[0] ?? null;
  const examName = selectedTerm && selectedYear
    ? `${selectedTerm.name} ${examinationType} Examination ${selectedYear.label}${sessionLabel.trim() ? ` - ${sessionLabel.trim()}` : ""}`
    : "";

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return examinations.filter((exam) =>
      (!term || `${exam.name} ${exam.display_id}`.toLowerCase().includes(term)) &&
      (!yearFilter || exam.academic_year_id === yearFilter) &&
      (!termFilter || exam.term_id === termFilter) &&
      (!typeFilter || exam.examination_type === typeFilter) &&
      (!statusFilter || exam.status === statusFilter)
    );
  }, [examinations, search, yearFilter, termFilter, typeFilter, statusFilter]);

  async function reload() {
    const [examsResponse, yearsResponse] = await Promise.all([
      fetch("/api/examinations", { cache: "no-store" }),
      fetch("/api/academic-years", { cache: "no-store" }),
    ]);
    const examsBody = await examsResponse.json();
    const yearsBody = await yearsResponse.json();
    if (!examsResponse.ok) throw new Error(examsBody.error ?? "Could not reload examinations");
    if (!yearsResponse.ok) throw new Error(yearsBody.error ?? "Could not reload academic years");
    setExaminations(examsBody.examinations);
    setYears(yearsBody.academicYears);
    setActiveAcademicYear(yearsBody.activeAcademicYear);
  }

  async function deleteExamination(exam: ExaminationRecord) {
    if (!window.confirm(`Delete ${exam.name}? This action cannot be undone. Examinations with allocations or schedules cannot be deleted.`)) return;
    setLoading(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(`/api/examinations/${exam.id}`, { method: "DELETE" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not delete examination");
      setMessage(`${exam.name} deleted.`);
      await reload();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not delete examination");
    } finally {
      setLoading(false);
    }
  }

  async function createExamination() {
    if (!selectedTerm) return;
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/examinations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          termId: selectedTerm.id,
          examinationType,
          durationDays,
          startDate: startDate || null,
          ...(sessionLabel.trim() ? { sessionLabel: sessionLabel.trim() } : {}),
        }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not create examination");
      setMessage(`${body.examination.name} created. No room allocation was generated.`);
      setDialog(false);
      setReview(false);
      setSessionLabel("");
      setDurationDays(1);
      setStartDate("");
      await reload();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not create examination");
    } finally {
      setLoading(false);
    }
  }

  function openExaminationDialog() {
    setDialog(true);
    setReview(false);
    setError("");
    setTermId(activeAcademicYear.terms[0]?.id ?? "");
    setSessionLabel("");
    setDurationDays(1);
    setStartDate("");
  }

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#102a43]">Examinations</h1>
          <p className="mt-1 text-sm text-[#627d98]">Active academic year: <strong className="text-[#102a43]">{activeAcademicYear.label}</strong>. Historical examinations remain available below.</p>
        </div>
        <button type="button" onClick={openExaminationDialog} className="flex items-center gap-2 rounded-md bg-[#102a43] px-4 py-2.5 text-sm font-semibold text-white">
          <Plus className="h-4 w-4" /> Create Examination
        </button>
      </div>

      {message && <p role="status" className="mb-5 rounded-md border border-[#b7dec6] bg-[#f2faf5] px-4 py-3 text-sm text-[#277a50]">{message}</p>}
      {error && !dialog && <p role="alert" className="mb-5 rounded-md border border-[#efb4b4] bg-[#fff5f5] px-4 py-3 text-sm text-[#9b2c2c]">{error}</p>}

      <section className="mb-5 grid gap-3 rounded-lg border border-[#dde5ed] bg-white p-4 md:grid-cols-[1fr_repeat(4,minmax(130px,180px))]">
        <label className="relative">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-[#829ab1]" />
          <input value={search} onChange={(event) => setSearch(event.target.value)} className="h-9 w-full rounded-md border border-[#cbd5e1] pl-9 pr-3 text-sm" placeholder="Search name or exam ID" />
        </label>
        <select value={yearFilter} onChange={(event) => setYearFilter(event.target.value)} className="h-9 rounded-md border border-[#cbd5e1] px-3 text-sm">
          <option value="">All academic years</option>
          {years.map((year) => <option key={year.id} value={year.id}>{year.label}</option>)}
        </select>
        <select value={termFilter} onChange={(event) => setTermFilter(event.target.value)} className="h-9 rounded-md border border-[#cbd5e1] px-3 text-sm">
          <option value="">All terms</option>
          {years.flatMap((year) => year.terms.map((term) => <option key={term.id} value={term.id}>{year.label} · {term.name}</option>))}
        </select>
        <select value={typeFilter} onChange={(event) => setTypeFilter(event.target.value)} className="h-9 rounded-md border border-[#cbd5e1] px-3 text-sm">
          <option value="">All types</option>
          {types.map((type) => <option key={type}>{type}</option>)}
        </select>
        <select value={statusFilter} onChange={(event) => setStatusFilter(event.target.value)} className="h-9 rounded-md border border-[#cbd5e1] px-3 text-sm">
          <option value="">All statuses</option>
          {Object.entries(statusNames).map(([value, name]) => <option key={value} value={value}>{name}</option>)}
        </select>
      </section>

      <section className="overflow-x-auto rounded-lg border border-[#dde5ed] bg-white">
        <table className="w-full min-w-[980px] text-left">
          <thead className="border-b border-[#dde5ed] bg-[#f8fafc]">
            <tr>
              {["Examination", "Academic Year", "Term", "Type", "Examination ID", "Created", "Status", "Actions"].map((heading) => (
                <th key={heading} className="px-4 py-3 text-xs font-bold uppercase tracking-wide text-[#486581]">{heading}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {filtered.map((exam) => (
              <tr key={exam.id} className="border-b border-[#edf2f7] last:border-0">
                <td className="px-4 py-3 text-sm font-semibold text-[#243b53]">{exam.name}</td>
                <td className="px-4 py-3 text-sm text-[#486581]">{exam.year_record?.label ?? exam.academic_year}</td>
                <td className="px-4 py-3 text-sm text-[#486581]">{exam.term_record?.name ?? exam.term}</td>
                <td className="px-4 py-3 text-sm font-semibold text-[#486581]">{exam.examination_type}</td>
                <td className="px-4 py-3 font-mono text-xs text-[#627d98]">{exam.display_id}</td>
                <td className="px-4 py-3 text-sm text-[#627d98]">{new Date(exam.created_at).toISOString().slice(0, 10)}</td>
                <td className="px-4 py-3"><span className="rounded-full bg-[#edf2f7] px-2.5 py-1 text-xs font-semibold text-[#486581]">{statusNames[exam.status] ?? exam.status}</span></td>
                <td className="px-4 py-3">
                  <div className="flex items-center gap-3">
                    <Link href={`/examinations/${exam.id}`} className="text-sm font-semibold text-[#102a43] hover:underline">Open</Link>
                    <button
                      type="button"
                      disabled={loading}
                      onClick={() => deleteExamination(exam)}
                      className="inline-flex items-center gap-1 text-sm font-semibold text-[#9b2c2c] disabled:opacity-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" /> Delete
                    </button>
                  </div>
                </td>
              </tr>
            ))}
            {filtered.length === 0 && <tr><td colSpan={8} className="h-36 text-center text-sm text-[#829ab1]">{examinations.length ? "No examinations match the selected filters." : "No examinations created yet."}</td></tr>}
          </tbody>
        </table>
        <div className="border-t border-[#edf2f7] px-4 py-3 text-sm text-[#627d98]">{filtered.length} examination(s)</div>
      </section>

      {dialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#102a43]/40 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-xl rounded-lg bg-white p-6 shadow-xl">
            <h2 className="text-xl font-bold text-[#102a43]">{review ? "Review Examination" : "Create Examination"}</h2>
                {!review ? (
                  <div className="mt-5 grid gap-4 sm:grid-cols-2">
                    <label className="text-sm font-semibold text-[#486581]">Academic year
                      <input value={activeAcademicYear.label} readOnly aria-readonly="true" className="mt-2 h-10 w-full cursor-not-allowed rounded-md border border-[#cbd5e1] bg-[#f8fafc] px-3 text-[#627d98]" />
                    </label>
                    <label className="text-sm font-semibold text-[#486581]">Term
                      <select value={selectedTerm?.id ?? ""} onChange={(event) => setTermId(event.target.value)} className="mt-2 h-10 w-full rounded-md border border-[#cbd5e1] px-3" disabled={!terms.length}>
                        {terms.map((term) => <option key={term.id} value={term.id}>{term.name}</option>)}
                      </select>
                    </label>
                    <label className="text-sm font-semibold text-[#486581] sm:col-span-2">Examination type
                      <select value={examinationType} onChange={(event) => setExaminationType(event.target.value as "BOT" | "MID" | "END")} className="mt-2 h-10 w-full rounded-md border border-[#cbd5e1] px-3">
                        <option value="BOT">Beginning of Term (BOT)</option>
                        <option value="MID">Mid-Term (MID)</option>
                        <option value="END">End of Term (END)</option>
                      </select>
                    </label>
                    <label className="text-sm font-semibold text-[#486581] sm:col-span-2">Separate examination session (optional)
                      <input value={sessionLabel} onChange={(event) => setSessionLabel(event.target.value)} maxLength={40} placeholder="e.g. Resit or Evening session" className="mt-2 h-10 w-full rounded-md border border-[#cbd5e1] px-3" />
                      <span className="mt-1 block text-xs font-normal text-[#829ab1]">Leave blank to prevent another examination of this type in the selected term.</span>
                    </label>
                    <label className="text-sm font-semibold text-[#486581]">Number of examination days
                      <input type="number" min="1" max="30" value={durationDays} onChange={(event) => setDurationDays(Math.max(1, Math.min(30, Number.parseInt(event.target.value, 10) || 1)))} className="mt-2 h-10 w-full rounded-md border border-[#cbd5e1] px-3" />
                    </label>
                    <label className="text-sm font-semibold text-[#486581]">Start date (optional)
                      <input type="date" value={startDate} onChange={(event) => setStartDate(event.target.value)} className="mt-2 h-10 w-full rounded-md border border-[#cbd5e1] px-3" />
                    </label>
                  </div>
                ) : (
                  <div className="mt-5 rounded-md border border-[#dde5ed] bg-[#f8fafc] p-4">
                    <p className="text-xs font-bold uppercase tracking-wider text-[#829ab1]">Generated name</p>
                    <p className="mt-2 text-lg font-bold text-[#102a43]">{examName}</p>
                    <p className="mt-3 text-sm text-[#627d98]">{selectedYear?.label} · {selectedTerm?.name} · {examinationType}</p>
                    <p className="mt-2 text-sm text-[#627d98]">{durationDays} examination day(s){startDate ? ` · Starts ${startDate}` : ""}</p>
                    <p className="mt-3 text-sm font-semibold text-[#725a16]">This creates an examination only. No student allocation will be generated.</p>
                  </div>
                )}
                {error && <p role="alert" className="mt-4 rounded bg-[#fff5f5] px-3 py-2 text-sm text-[#9b2c2c]">{error}</p>}
                <div className="mt-6 flex justify-end gap-3">
                  <button type="button" onClick={() => { setDialog(false); setReview(false); }} className="rounded-md border border-[#cbd5e1] px-4 py-2.5 text-sm font-semibold">Cancel</button>
                  {review ? (
                    <>
                      <button type="button" onClick={() => setReview(false)} className="rounded-md border border-[#cbd5e1] px-4 py-2.5 text-sm font-semibold">Back</button>
                      <button type="button" disabled={loading} onClick={createExamination} className="rounded-md bg-[#102a43] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{loading ? "Creating..." : "Confirm and Create"}</button>
                    </>
                  ) : (
                    <button type="button" disabled={!selectedTerm || (!!sessionLabel.trim() && !/^[A-Za-z0-9][A-Za-z0-9 -]{0,39}$/.test(sessionLabel.trim()))} onClick={() => { setReview(true); setError(""); }} className="rounded-md bg-[#102a43] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">Review</button>
                  )}
                </div>

          </div>
        </div>
      )}
    </div>
  );
}
