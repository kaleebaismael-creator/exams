"use client";

import { useMemo, useState } from "react";
import { Plus, Users } from "lucide-react";

export interface DirectoryClass {
  id: string;
  name: string;
  senior_level: string;
}

export interface DirectoryStudent {
  id: string;
  student_id: string | null;
  full_name: string;
  status: "active" | "withdrawn";
  class: DirectoryClass | null;
}

export function ClassDirectory({
  classes,
  students,
}: {
  classes: DirectoryClass[];
  students: DirectoryStudent[];
}) {
  const [query, setQuery] = useState("");
  const [selectedClass, setSelectedClass] = useState<DirectoryClass | null>(null);
  const [selectedStudentId, setSelectedStudentId] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  const filteredClasses = useMemo(() => {
    const term = query.trim().toLowerCase();
    return classes.filter((item) =>
      !term || `${item.senior_level} ${item.name}`.toLowerCase().includes(term)
    );
  }, [classes, query]);

  async function addExistingStudent() {
    if (!selectedClass || !selectedStudentId) {
      setError("Select a student.");
      return;
    }
    if (!window.confirm(`Transfer or enrol the selected student in ${selectedClass.name}?`)) return;
    setLoading(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(`/api/students/${selectedStudentId}/transfer`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          destinationClassId: selectedClass.id,
          reason: "Added to class register",
        }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not add student");
      setMessage("Student added to the class.");
      window.location.reload();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not add student");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div>
      <div className="mb-6 flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#102a43]">Class Directory</h1>
          <p className="mt-1 text-sm text-[#627d98]">View and manage registered class groups.</p>
        </div>
        <a href="/students" className="rounded-md border border-[#cbd5e1] bg-white px-4 py-2.5 text-sm font-semibold text-[#486581]">
          Back to Student Registry
        </a>
      </div>

      <input
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        className="mb-5 h-10 w-full max-w-md rounded-md border border-[#cbd5e1] bg-white px-3 text-sm"
        placeholder="Search class or combination"
      />

      {(message || error) && (
        <p className={`mb-5 rounded-md border px-4 py-3 text-sm ${error ? "border-[#efb4b4] bg-[#fff5f5] text-[#9b2c2c]" : "border-[#b7dec6] bg-[#f2faf5] text-[#277a50]"}`}>
          {error || message}
        </p>
      )}

      <section className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {filteredClasses.map((item) => {
          const enrolled = students.filter(
            (student) => student.status === "active" && student.class?.id === item.id
          );
          return (
            <article key={item.id} className="rounded-lg border border-[#dde5ed] bg-white p-5">
              <div className="flex items-start justify-between">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-[#829ab1]">{item.senior_level}</p>
                  <h2 className="mt-1 text-xl font-bold text-[#102a43]">{item.name}</h2>
                </div>
                <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-[#edf2f7] text-[#486581]">
                  <Users className="h-5 w-5" />
                </div>
              </div>
              <p className="mt-4 text-sm font-semibold text-[#627d98]">{enrolled.length} active students</p>
              <button
                type="button"
                onClick={() => {
                  setSelectedClass(item);
                  setSelectedStudentId("");
                  setError("");
                }}
                className="mt-4 flex items-center gap-2 text-sm font-semibold text-[#102a43]"
              >
                <Plus className="h-4 w-4" /> Add existing student
              </button>
              {enrolled.length > 0 && (
                <div className="mt-4 border-t border-[#edf2f7] pt-3">
                  {enrolled.slice(0, 5).map((student) => (
                    <p key={student.id} className="py-1 text-sm text-[#486581]">
                      {student.full_name} <span className="text-[#829ab1]">· {student.student_id ?? "Pending ID"}</span>
                    </p>
                  ))}
                  {enrolled.length > 5 && <p className="mt-1 text-xs text-[#829ab1]">+{enrolled.length - 5} more</p>}
                </div>
              )}
            </article>
          );
        })}
      </section>

      {selectedClass && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-[#102a43]/35 p-4" role="dialog" aria-modal="true">
          <div className="w-full max-w-lg rounded-lg bg-white p-6 shadow-xl">
            <h2 className="text-xl font-bold text-[#102a43]">Add to {selectedClass.senior_level} · {selectedClass.name}</h2>
            <label className="mt-5 block text-sm font-semibold text-[#486581]">
              Existing student
              <select
                value={selectedStudentId}
                onChange={(event) => setSelectedStudentId(event.target.value)}
                className="mt-2 h-10 w-full rounded-md border border-[#cbd5e1] px-3"
              >
                <option value="">Select student</option>
                {students
                  .filter((student) => student.status === "active")
                  .map((student) => (
                    <option key={student.id} value={student.id}>
                      {student.full_name} — {student.student_id ?? "Pending ID"}
                    </option>
                  ))}
              </select>
            </label>
            {error && <p className="mt-4 rounded bg-[#fff5f5] px-3 py-2 text-sm text-[#9b2c2c]">{error}</p>}
            <div className="mt-6 flex justify-end gap-3">
              <button type="button" onClick={() => setSelectedClass(null)} className="rounded-md border border-[#cbd5e1] px-4 py-2.5 text-sm font-semibold">Cancel</button>
              <button type="button" disabled={loading || !selectedStudentId} onClick={addExistingStudent} className="rounded-md bg-[#102a43] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
                {loading ? "Saving..." : "Confirm"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
