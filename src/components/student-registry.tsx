"use client";

import { useMemo, useState } from "react";
import {
  ArrowLeftRight,
  Eye,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  Users,
  UserMinus,
} from "lucide-react";

export interface ClassRecord {
  id: string;
  name: string;
  senior_level: string;
}

export interface StudentRecord {
  id: string;
  student_id: string | null;
  first_name: string | null;
  last_name: string | null;
  full_name: string;
  status: "active" | "withdrawn";
  pending_id: boolean;
  withdrawal_reason: string | null;
  withdrawn_at: string | null;
  reactivated_at: string | null;
  created_at: string;
  updated_at: string;
  class: ClassRecord | null;
}

const seniorLevels = ["SENIOR 1", "SENIOR 2", "SENIOR 3", "SENIOR 4", "SENIOR 5", "SENIOR 6"];

export function StudentRegistry({
  initialStudents,
  classes,
}: {
  initialStudents: StudentRecord[];
  classes: ClassRecord[];
}) {
  const [students, setStudents] = useState(initialStudents);
  const [search, setSearch] = useState("");
  const [seniorFilter, setSeniorFilter] = useState("");
  const [classFilter, setClassFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("active");
  const [sortAscending, setSortAscending] = useState(true);
  const [page, setPage] = useState(1);
  const [modal, setModal] = useState<"add" | "edit" | "view" | "transfer" | "reactivate" | null>(null);
  const [selected, setSelected] = useState<StudentRecord | null>(null);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  const [studentId, setStudentId] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [seniorLevel, setSeniorLevel] = useState("SENIOR 1");
  const [classId, setClassId] = useState("");
  const [pendingId, setPendingId] = useState(false);
  const [reason, setReason] = useState("");

  const pageSize = 12;

  const filtered = useMemo(() => {
    const term = search.trim().toLowerCase();
    return students
      .filter((student) => statusFilter === "all" || student.status === statusFilter)
      .filter((student) => !term || `${student.full_name} ${student.student_id ?? ""}`.toLowerCase().includes(term))
      .filter((student) => !seniorFilter || student.class?.senior_level === seniorFilter)
      .filter((student) => !classFilter || student.class?.id === classFilter)
      .sort((a, b) => {
        const left = `${a.last_name ?? ""} ${a.first_name ?? ""}`.toLowerCase();
        const right = `${b.last_name ?? ""} ${b.first_name ?? ""}`.toLowerCase();
        return sortAscending ? left.localeCompare(right) : right.localeCompare(left);
      });
  }, [students, search, seniorFilter, classFilter, statusFilter, sortAscending]);

  const pageCount = Math.max(1, Math.ceil(filtered.length / pageSize));
  const visible = filtered.slice((page - 1) * pageSize, page * pageSize);
  const activeCount = students.filter((student) => student.status === "active").length;
  const pendingCount = students.filter((student) => student.pending_id).length;

  function openAdd() {
    setSelected(null);
    setStudentId("");
    setFirstName("");
    setLastName("");
    setSeniorLevel("SENIOR 1");
    setClassId("");
    setPendingId(false);
    setError("");
    setModal("add");
  }

  function openEdit(student: StudentRecord) {
    setSelected(student);
    setStudentId(student.student_id ?? "");
    setFirstName(student.first_name ?? student.full_name.split(" ")[0] ?? "");
    setLastName(student.last_name ?? student.full_name.split(" ").slice(1).join(" "));
    setPendingId(student.pending_id);
    setError("");
    setModal("edit");
  }

  function openView(student: StudentRecord) {
    setSelected(student);
    setModal("view");
  }

  function openTransfer(student: StudentRecord) {
    setSelected(student);
    setClassId("");
    setReason("");
    setError("");
    setModal("transfer");
  }

  function openReactivate(student: StudentRecord) {
    setSelected(student);
    setClassId(student.class?.id ?? "");
    setError("");
    setModal("reactivate");
  }

  async function refresh() {
    const response = await fetch("/api/students", { cache: "no-store" });
    const body = await response.json();
    if (response.ok) setStudents(body.students);
  }

  async function submitRegistration() {
    setLoading(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch("/api/students", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId: pendingId ? null : studentId.trim() || null,
          firstName,
          lastName,
          seniorLevel,
          classId,
        }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not register student");
      setMessage("Student registered successfully.");
      setModal(null);
      await refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not register student");
    } finally {
      setLoading(false);
    }
  }

  async function submitEdit() {
    if (!selected) return;
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`/api/students/${selected.id}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          studentId: pendingId ? null : studentId.trim() || null,
          firstName,
          lastName,
        }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not update student");
      setMessage("Student details updated.");
      setModal(null);
      await refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not update student");
    } finally {
      setLoading(false);
    }
  }

  async function submitTransfer(reactivate = false) {
    if (!selected || !classId) {
      setError("Select a destination class.");
      return;
    }
    if (!reactivate && !window.confirm("Confirm this student transfer? The previous active enrolment will be closed.")) return;
    setLoading(true);
    setError("");
    try {
      const endpoint = reactivate
        ? `/api/students/${selected.id}/reactivate`
        : `/api/students/${selected.id}/transfer`;
      const response = await fetch(endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          destinationClassId: classId,
          reason,
        }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not complete transfer");
      setMessage(reactivate ? "Student reactivated." : "Student transferred successfully.");
      setModal(null);
      await refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not complete transfer");
    } finally {
      setLoading(false);
    }
  }

  async function withdraw(student: StudentRecord) {
    const removalReason = window.prompt("Reason for removal:");
    if (!removalReason?.trim()) return;
    if (!window.confirm(`Remove ${student.full_name} from the active register?`)) return;

    setLoading(true);
    setError("");
    try {
      const response = await fetch(`/api/students/${student.id}`, {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason: removalReason }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not remove student");
      setMessage("Student moved to the removed register.");
      await refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not remove student");
    } finally {
      setLoading(false);
    }
  }

  const availableClasses = classes.filter((item) => item.senior_level === seniorLevel);

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#102a43]">Student Registry</h1>
          <p className="mt-1 text-sm text-[#627d98]">Register, transfer and manage active students.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <a href="/students/classes" className="rounded-md border border-[#cbd5e1] bg-white px-4 py-2.5 text-sm font-semibold text-[#486581]">
            Manage Classes
          </a>
          <button type="button" onClick={openAdd} className="flex items-center gap-2 rounded-md bg-[#102a43] px-4 py-2.5 text-sm font-semibold text-white">
            <Plus className="h-4 w-4" /> Add Student
          </button>
        </div>
      </div>

      {(message || error) && (
        <div className={`mb-5 rounded-md border px-4 py-3 text-sm ${error ? "border-[#efb4b4] bg-[#fff5f5] text-[#9b2c2c]" : "border-[#b7dec6] bg-[#f2faf5] text-[#277a50]"}`}>
          {error || message}
        </div>
      )}

      <section className="mb-5 grid gap-4 sm:grid-cols-3">
        <article className="rounded-lg border border-[#dde5ed] bg-white p-4">
          <div className="flex items-center justify-between"><Users className="h-5 w-5 text-[#486581]" /><strong className="text-2xl text-[#102a43]">{activeCount}</strong></div>
          <p className="mt-2 text-sm font-semibold text-[#627d98]">Active students</p>
        </article>
        <article className="rounded-lg border border-[#dde5ed] bg-white p-4">
          <div className="flex items-center justify-between"><UserMinus className="h-5 w-5 text-[#486581]" /><strong className="text-2xl text-[#102a43]">{students.length - activeCount}</strong></div>
          <p className="mt-2 text-sm font-semibold text-[#627d98]">Removed students</p>
        </article>
        <article className="rounded-lg border border-[#dde5ed] bg-white p-4">
          <div className="flex items-center justify-between"><Pencil className="h-5 w-5 text-[#486581]" /><strong className="text-2xl text-[#102a43]">{pendingCount}</strong></div>
          <p className="mt-2 text-sm font-semibold text-[#627d98]">Without permanent IDs</p>
        </article>
      </section>

      <section className="mb-5 grid gap-3 rounded-lg border border-[#dde5ed] bg-white p-4 md:grid-cols-[1fr_180px_180px_150px]">
        <label className="relative">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-[#829ab1]" />
          <input value={search} onChange={(event) => { setSearch(event.target.value); setPage(1); }} className="h-9 w-full rounded-md border border-[#cbd5e1] pl-9 pr-3 text-sm" placeholder="Search name or ID" />
        </label>
        <select value={seniorFilter} onChange={(event) => { setSeniorFilter(event.target.value); setClassFilter(""); setPage(1); }} className="h-9 rounded-md border border-[#cbd5e1] px-3 text-sm">
          <option value="">All senior levels</option>
          {seniorLevels.map((level) => <option key={level}>{level}</option>)}
        </select>
        <select value={classFilter} onChange={(event) => { setClassFilter(event.target.value); setPage(1); }} className="h-9 rounded-md border border-[#cbd5e1] px-3 text-sm">
          <option value="">All classes</option>
          {classes.filter((item) => !seniorFilter || item.senior_level === seniorFilter).map((item) => <option key={item.id} value={item.id}>{item.senior_level} · {item.name}</option>)}
        </select>
        <select value={statusFilter} onChange={(event) => { setStatusFilter(event.target.value); setPage(1); }} className="h-9 rounded-md border border-[#cbd5e1] px-3 text-sm">
          <option value="active">Active</option>
          <option value="withdrawn">Removed</option>
          <option value="all">All</option>
        </select>
      </section>

      <section className="overflow-x-auto rounded-lg border border-[#dde5ed] bg-white">
        <table className="w-full min-w-[850px] text-left">
          <thead className="border-b border-[#dde5ed] bg-[#f8fafc]">
            <tr>
              <th className="px-4 py-3 text-xs font-bold uppercase text-[#486581]">Student ID</th>
              <th className="px-4 py-3">
                <button type="button" onClick={() => setSortAscending((value) => !value)} className="text-xs font-bold uppercase text-[#486581]">Student Name {sortAscending ? "↑" : "↓"}</button>
              </th>
              <th className="px-4 py-3 text-xs font-bold uppercase text-[#486581]">Senior Level</th>
              <th className="px-4 py-3 text-xs font-bold uppercase text-[#486581]">Class</th>
              <th className="px-4 py-3 text-xs font-bold uppercase text-[#486581]">Status</th>
              <th className="px-4 py-3 text-right text-xs font-bold uppercase text-[#486581]">Actions</th>
            </tr>
          </thead>
          <tbody>
            {visible.map((student) => (
              <tr key={student.id} className="border-b border-[#edf2f7] last:border-0">
                <td className="px-4 py-3 text-sm font-semibold text-[#243b53]">{student.student_id ?? <span className="rounded-full bg-[#fff3cd] px-2 py-1 text-xs text-[#725a16]">Pending ID</span>}</td>
                <td className="px-4 py-3 text-sm text-[#334e68]">{student.full_name}</td>
                <td className="px-4 py-3 text-sm text-[#627d98]">{student.class?.senior_level ?? "—"}</td>
                <td className="px-4 py-3 text-sm font-semibold text-[#486581]">{student.class?.name ?? "—"}</td>
                <td className="px-4 py-3"><span className={`rounded-full px-2 py-1 text-xs font-semibold ${student.status === "active" ? "bg-[#e8f4ed] text-[#277a50]" : "bg-[#edf2f7] text-[#627d98]"}`}>{student.status}</span></td>
                <td className="px-4 py-3">
                  <div className="flex justify-end gap-1">
                    <button title="View" type="button" onClick={() => openView(student)} className="rounded p-2 text-[#486581] hover:bg-[#edf2f7]"><Eye className="h-4 w-4" /></button>
                    {student.status === "active" ? (
                      <>
                        <button title="Edit" type="button" onClick={() => openEdit(student)} className="rounded p-2 text-[#486581] hover:bg-[#edf2f7]"><Pencil className="h-4 w-4" /></button>
                        <button title="Transfer" type="button" onClick={() => openTransfer(student)} className="rounded p-2 text-[#486581] hover:bg-[#edf2f7]"><ArrowLeftRight className="h-4 w-4" /></button>
                        <button title="Remove" type="button" onClick={() => withdraw(student)} className="rounded p-2 text-[#9b2c2c] hover:bg-[#fff5f5]"><Trash2 className="h-4 w-4" /></button>
                      </>
                    ) : (
                      <button title="Reactivate" type="button" onClick={() => openReactivate(student)} className="rounded p-2 text-[#277a50] hover:bg-[#edf2f7]"><RotateCcw className="h-4 w-4" /></button>
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {visible.length === 0 && (
              <tr><td colSpan={6} className="h-40 text-center text-sm text-[#829ab1]">No students match this view.</td></tr>
            )}
          </tbody>
        </table>
        <div className="flex items-center justify-between border-t border-[#edf2f7] px-4 py-3 text-sm text-[#627d98]">
          <span>{filtered.length} records</span>
          <div className="flex gap-2">
            <button type="button" disabled={page === 1} onClick={() => setPage((value) => value - 1)} className="rounded border border-[#cbd5e1] px-3 py-1.5 disabled:opacity-40">Previous</button>
            <button type="button" disabled={page >= pageCount} onClick={() => setPage((value) => value + 1)} className="rounded border border-[#cbd5e1] px-3 py-1.5 disabled:opacity-40">Next</button>
          </div>
        </div>
      </section>

      {modal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#102a43]/35 p-4" role="dialog" aria-modal="true">
          <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-lg bg-white p-6 shadow-xl">
            {(modal === "add" || modal === "edit") && (
              <>
                <h2 className="text-xl font-bold text-[#102a43]">{modal === "add" ? "Add Student" : "Edit Student"}</h2>
                <div className="mt-5 grid gap-4 sm:grid-cols-2">
                  <label className="text-sm font-semibold text-[#486581]">First name<input value={firstName} onChange={(event) => setFirstName(event.target.value)} className="mt-2 h-10 w-full rounded-md border border-[#cbd5e1] px-3" /></label>
                  <label className="text-sm font-semibold text-[#486581]">Last name<input value={lastName} onChange={(event) => setLastName(event.target.value)} className="mt-2 h-10 w-full rounded-md border border-[#cbd5e1] px-3" /></label>
                  {modal === "add" ? (
                    <>
                      <label className="text-sm font-semibold text-[#486581]">Senior level<select value={seniorLevel} onChange={(event) => { setSeniorLevel(event.target.value); setClassId(""); }} className="mt-2 h-10 w-full rounded-md border border-[#cbd5e1] px-3">{seniorLevels.map((level) => <option key={level}>{level}</option>)}</select></label>
                      <label className="text-sm font-semibold text-[#486581]">Class / combination<select value={classId} onChange={(event) => setClassId(event.target.value)} className="mt-2 h-10 w-full rounded-md border border-[#cbd5e1] px-3"><option value="">Select class</option>{availableClasses.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}</select></label>
                    </>
                  ) : null}
                  <label className="sm:col-span-2 text-sm font-semibold text-[#486581]">Permanent Student ID<input value={studentId} disabled={pendingId} onChange={(event) => setStudentId(event.target.value)} className="mt-2 h-10 w-full rounded-md border border-[#cbd5e1] px-3 disabled:bg-[#edf2f7]" placeholder="Leave blank if pending" /></label>
                  <label className="sm:col-span-2 flex items-center gap-2 text-sm text-[#486581]"><input type="checkbox" checked={pendingId} onChange={(event) => { setPendingId(event.target.checked); if (event.target.checked) setStudentId(""); }} /> This student does not yet have a permanent ID</label>
                </div>
                {error && <p role="alert" className="mt-4 rounded bg-[#fff5f5] px-3 py-2 text-sm text-[#9b2c2c]">{error}</p>}
                <div className="mt-6 flex justify-end gap-3">
                  <button type="button" onClick={() => setModal(null)} className="rounded-md border border-[#cbd5e1] px-4 py-2.5 text-sm font-semibold">Cancel</button>
                  <button type="button" disabled={loading || (modal === "add" && (!firstName.trim() || !lastName.trim() || !classId))} onClick={modal === "add" ? submitRegistration : submitEdit} className="rounded-md bg-[#102a43] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{loading ? "Saving..." : "Save Student"}</button>
                </div>
              </>
            )}

            {modal === "view" && selected && (
              <>
                <h2 className="text-xl font-bold text-[#102a43]">Student Profile</h2>
                <dl className="mt-5 grid grid-cols-2 gap-4 text-sm">
                  <div><dt className="text-[#829ab1]">Student ID</dt><dd className="mt-1 font-semibold">{selected.student_id ?? "Pending ID"}</dd></div>
                  <div><dt className="text-[#829ab1]">Status</dt><dd className="mt-1 font-semibold">{selected.status}</dd></div>
                  <div><dt className="text-[#829ab1]">Full name</dt><dd className="mt-1 font-semibold">{selected.full_name}</dd></div>
                  <div><dt className="text-[#829ab1]">Senior level</dt><dd className="mt-1 font-semibold">{selected.class?.senior_level ?? "—"}</dd></div>
                  <div><dt className="text-[#829ab1]">Class</dt><dd className="mt-1 font-semibold">{selected.class?.name ?? "—"}</dd></div>
                  {selected.withdrawn_at && <div><dt className="text-[#829ab1]">Removed</dt><dd className="mt-1 font-semibold">{new Date(selected.withdrawn_at).toLocaleDateString()}</dd></div>}
                  {selected.withdrawal_reason && <div className="col-span-2"><dt className="text-[#829ab1]">Removal reason</dt><dd className="mt-1 font-semibold">{selected.withdrawal_reason}</dd></div>}
                </dl>
                <div className="mt-6 flex justify-end"><button type="button" onClick={() => setModal(null)} className="rounded-md border border-[#cbd5e1] px-4 py-2.5 text-sm font-semibold">Close</button></div>
              </>
            )}

            {(modal === "transfer" || modal === "reactivate") && selected && (
              <>
                <h2 className="text-xl font-bold text-[#102a43]">{modal === "transfer" ? "Transfer Student" : "Reactivate Student"}</h2>
                <p className="mt-2 text-sm text-[#627d98]"><strong>{selected.full_name}</strong> · Current: {selected.class?.senior_level} {selected.class?.name}</p>
                <div className="mt-5 space-y-4">
                  <label className="block text-sm font-semibold text-[#486581]">Destination class<select value={classId} onChange={(event) => setClassId(event.target.value)} className="mt-2 h-10 w-full rounded-md border border-[#cbd5e1] px-3"><option value="">Select destination</option>{classes.map((item) => <option key={item.id} value={item.id}>{item.senior_level} · {item.name}</option>)}</select></label>
                  {modal === "transfer" && <label className="block text-sm font-semibold text-[#486581]">Transfer reason<textarea value={reason} onChange={(event) => setReason(event.target.value)} className="mt-2 min-h-20 w-full rounded-md border border-[#cbd5e1] px-3 py-2" /></label>}
                </div>
                {error && <p role="alert" className="mt-4 rounded bg-[#fff5f5] px-3 py-2 text-sm text-[#9b2c2c]">{error}</p>}
                <div className="mt-6 flex justify-end gap-3">
                  <button type="button" onClick={() => setModal(null)} className="rounded-md border border-[#cbd5e1] px-4 py-2.5 text-sm font-semibold">Cancel</button>
                  <button type="button" disabled={loading || !classId} onClick={() => submitTransfer(modal === "reactivate")} className="rounded-md bg-[#102a43] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{loading ? "Saving..." : "Confirm"}</button>
                </div>
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
