"use client";

import { useMemo, useState } from "react";
import { Pencil, Plus, Search } from "lucide-react";

export type TeacherRecord = {
  id: string;
  staff_number: string | null;
  first_name: string;
  last_name: string;
  full_name: string;
  department: string | null;
  status: "active" | "inactive";
};

const emptyForm = {
  staffNumber: "",
  firstName: "",
  lastName: "",
  department: "",
  status: "active" as "active" | "inactive",
};

export function TeacherRegistry({ initialTeachers }: { initialTeachers: TeacherRecord[] }) {
  const [teachers, setTeachers] = useState(initialTeachers);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState("active");
  const [dialog, setDialog] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const filtered = useMemo(() => teachers.filter((teacher) =>
    (status === "all" || teacher.status === status)
    && `${teacher.full_name} ${teacher.staff_number ?? ""}`.toLowerCase().includes(search.trim().toLowerCase())
  ), [teachers, search, status]);

  function openCreate() {
    setEditingId(null);
    setForm(emptyForm);
    setError("");
    setDialog(true);
  }

  function openEdit(teacher: TeacherRecord) {
    setEditingId(teacher.id);
    setForm({
      staffNumber: teacher.staff_number ?? "",
      firstName: teacher.first_name,
      lastName: teacher.last_name,
      department: teacher.department ?? "",
      status: teacher.status,
    });
    setError("");
    setDialog(true);
  }

  async function save() {
    setLoading(true);
    setError("");
    try {
      const response = await fetch("/api/teachers", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...form, ...(editingId ? { id: editingId } : {}) }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not save teacher");
      setTeachers((current) => editingId
        ? current.map((teacher) => teacher.id === editingId ? body.teacher : teacher)
        : [body.teacher, ...current]
      );
      setDialog(false);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save teacher");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <div className="mb-5 flex flex-wrap items-end gap-3">
        <label className="flex-1 text-xs font-bold uppercase text-[#829ab1]">
          Search
          <span className="mt-1 flex items-center rounded-md border border-[#cbd5e1] bg-white px-3">
            <Search className="mr-2 h-4 w-4 text-[#829ab1]" />
            <input value={search} onChange={(event) => setSearch(event.target.value)} className="h-9 w-full outline-none" placeholder="Name or staff number" />
          </span>
        </label>
        <label className="text-xs font-bold uppercase text-[#829ab1]">
          Status
          <select value={status} onChange={(event) => setStatus(event.target.value)} className="mt-1 block h-10 rounded-md border border-[#cbd5e1] bg-white px-3 text-sm">
            <option value="active">Active</option>
            <option value="inactive">Archived</option>
            <option value="all">All</option>
          </select>
        </label>
        <button type="button" onClick={openCreate} className="flex h-10 items-center gap-2 rounded-md bg-[#102a43] px-4 text-sm font-semibold text-white">
          <Plus className="h-4 w-4" /> Add Teacher
        </button>
      </div>

      <section className="overflow-hidden rounded-lg border border-[#dde5ed] bg-white">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] text-left">
            <thead className="bg-[#f8fafc]">
              <tr>{["Teacher", "Staff Number", "Department", "Status", "Action"].map((heading) => <th key={heading} className="px-5 py-3 text-xs font-bold uppercase text-[#486581]">{heading}</th>)}</tr>
            </thead>
            <tbody>
              {filtered.map((teacher) => (
                <tr key={teacher.id} className="border-t border-[#edf2f7]">
                  <td className="px-5 py-4 font-semibold text-[#243b53]">{teacher.full_name}</td>
                  <td className="px-5 py-4 font-mono text-sm text-[#627d98]">{teacher.staff_number || "—"}</td>
                  <td className="px-5 py-4 text-sm text-[#486581]">{teacher.department || "—"}</td>
                  <td className="px-5 py-4"><span className="rounded-full bg-[#edf2f7] px-2.5 py-1 text-xs font-semibold">{teacher.status}</span></td>
                  <td className="px-5 py-4"><button type="button" onClick={() => openEdit(teacher)} className="inline-flex items-center gap-1 text-sm font-semibold text-[#486581]"><Pencil className="h-3.5 w-3.5" /> Edit</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {!filtered.length && <p className="p-10 text-center text-sm text-[#829ab1]">No teachers match this view.</p>}
      </section>

      {dialog && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#102a43]/50 p-4">
          <div className="w-full max-w-lg rounded-lg bg-white p-6">
            <h2 className="text-lg font-bold text-[#102a43]">{editingId ? "Edit Teacher" : "Add Teacher"}</h2>
            <div className="mt-5 grid gap-4 sm:grid-cols-2">
              {[
                ["staffNumber", "Staff number"],
                ["firstName", "First name"],
                ["lastName", "Last name"],
                ["department", "Department / subject"],
              ].map(([key, label]) => (
                <label key={key} className="text-xs font-bold uppercase text-[#829ab1]">
                  {label}
                  <input
                    value={form[key as keyof typeof form] as string}
                    onChange={(event) => setForm((current) => ({ ...current, [key]: event.target.value }))}
                    className="mt-1 h-10 w-full rounded-md border border-[#cbd5e1] px-3 text-sm font-normal normal-case"
                  />
                </label>
              ))}
              <label className="text-xs font-bold uppercase text-[#829ab1]">Status
                <select value={form.status} onChange={(event) => setForm((current) => ({ ...current, status: event.target.value as "active" | "inactive" }))} className="mt-1 h-10 w-full rounded-md border border-[#cbd5e1] px-3 text-sm font-normal">
                  <option value="active">Active</option>
                  <option value="inactive">Archived</option>
                </select>
              </label>
            </div>
            {error && <p role="alert" className="mt-4 rounded border border-[#efb4b4] bg-[#fff5f5] p-3 text-sm text-[#9b2c2c]">{error}</p>}
            <div className="mt-6 flex justify-end gap-3">
              <button type="button" onClick={() => setDialog(false)} className="rounded-md border border-[#cbd5e1] px-4 py-2 text-sm font-semibold">Cancel</button>
              <button type="button" disabled={loading} onClick={save} className="rounded-md bg-[#102a43] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{loading ? "Saving..." : "Save"}</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
