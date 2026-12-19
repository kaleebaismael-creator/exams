"use client";

import { useMemo, useState } from "react";
import { Download, Printer } from "lucide-react";

export type AllocationAssignmentResult = {
  id: string;
  seat_number: number;
  student_snapshot: Record<string, unknown> | null;
  room_snapshot: Record<string, unknown> | null;
  student: { id: string; full_name: string; first_name: string | null; last_name: string | null; student_id: string | null } | null;
  room: { id: string; name: string; capacity: number } | null;
};

type Props = {
  allocationId: string;
  examinationName: string;
  academicYear: string;
  term: string;
  assignments: AllocationAssignmentResult[];
  canAdjust: boolean;
  availableRooms?: Array<{ id: string; name: string; capacity: number }>;
};

function text(value: unknown, fallback = "") {
  return value == null ? fallback : String(value);
}

function studentName(assignment: AllocationAssignmentResult) {
  const snapshot = assignment.student_snapshot ?? {};
  return assignment.student?.full_name
    || text(snapshot.full_name)
    || [assignment.student?.first_name ?? snapshot.first_name, assignment.student?.last_name ?? snapshot.last_name]
      .map((value) => text(value)).filter(Boolean).join(" ")
    || "Student unavailable";
}

function studentSurname(assignment: AllocationAssignmentResult) {
  const snapshot = assignment.student_snapshot ?? {};
  return text(assignment.student?.last_name ?? snapshot.last_name).trim();
}

function studentGivenName(assignment: AllocationAssignmentResult) {
  const snapshot = assignment.student_snapshot ?? {};
  return text(assignment.student?.first_name ?? snapshot.first_name).trim();
}

function studentId(assignment: AllocationAssignmentResult) {
  const snapshot = assignment.student_snapshot ?? {};
  return assignment.student?.student_id ?? text(snapshot.student_id, "Awaiting ID");
}

function className(assignment: AllocationAssignmentResult) {
  const snapshot = assignment.student_snapshot ?? {};
  const senior = text(snapshot.senior_level);
  const classLabel = text(snapshot.class_name);
  return senior && classLabel ? `${senior} · ${classLabel}` : classLabel || senior || "—";
}

function roomName(assignment: AllocationAssignmentResult) {
  return assignment.room?.name ?? text(assignment.room_snapshot?.name, "Room unavailable");
}

function roomCapacity(assignment: AllocationAssignmentResult) {
  return assignment.room?.capacity ?? Number(assignment.room_snapshot?.capacity ?? 0);
}

function surnameSort(a: AllocationAssignmentResult, b: AllocationAssignmentResult) {
  return studentSurname(a).localeCompare(studentSurname(b), undefined, { sensitivity: "base" })
    || studentGivenName(a).localeCompare(studentGivenName(b), undefined, { sensitivity: "base" })
    || studentName(a).localeCompare(studentName(b), undefined, { sensitivity: "base" });
}

export function AllocationResults({
  allocationId,
  examinationName,
  academicYear,
  term,
  assignments: initialAssignments,
  canAdjust,
  availableRooms = [],
}: Props) {
  const [assignments, setAssignments] = useState(initialAssignments);
  const [view, setView] = useState<"room" | "general">("room");
  const [search, setSearch] = useState("");
  const [classFilter, setClassFilter] = useState("");
  const [roomFilter, setRoomFilter] = useState("");
  const [moving, setMoving] = useState("");
  const [error, setError] = useState("");

  const rooms = useMemo(() => {
    const map = new Map<string, { id: string; name: string; capacity: number }>(
      availableRooms.map((room) => [room.id, room])
    );
    for (const assignment of assignments) {
      const id = assignment.room?.id ?? text(assignment.room_snapshot?.id);
      const name = roomName(assignment);
      const capacity = roomCapacity(assignment);
      if (id && !map.has(id)) map.set(id, { id, name, capacity });
    }
    return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [assignments, availableRooms]);

  const roomGroups = useMemo(() => rooms.map((room) => ({
    ...room,
    assignments: assignments
      .filter((assignment) => (assignment.room?.id ?? text(assignment.room_snapshot?.id)) === room.id)
      .sort(surnameSort),
  })).filter((room) => room.assignments.length > 0), [assignments, rooms]);

  const classes = useMemo(
    () => [...new Set(assignments.map(className))].sort((a, b) => a.localeCompare(b)),
    [assignments]
  );

  const filteredGeneral = useMemo(() => {
    const query = search.trim().toLowerCase();
    return assignments
      .filter((assignment) => !query || `${studentName(assignment)} ${studentId(assignment)}`.toLowerCase().includes(query))
      .filter((assignment) => !classFilter || className(assignment) === classFilter)
      .filter((assignment) => !roomFilter || roomName(assignment) === roomFilter)
      .sort(surnameSort);
  }, [assignments, search, classFilter, roomFilter]);

  const totalCapacity = rooms.reduce((sum, room) => sum + room.capacity, 0);
  const usedCapacity = roomGroups.reduce((sum, room) => sum + room.assignments.length, 0);

  async function moveStudent(assignmentId: string, destinationRoomId: string) {
    if (!destinationRoomId) return;
    setMoving(assignmentId);
    setError("");
    try {
      const response = await fetch(`/api/allocations/${allocationId}/assignments/${assignmentId}/move`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ destinationRoomId }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not move student");
      setAssignments((current) => current.map((assignment) =>
        assignment.id === assignmentId
          ? { ...assignment, room: body.assignment.room, room_snapshot: body.assignment.room_snapshot }
          : assignment
      ));
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not move student");
    } finally {
      setMoving("");
    }
  }

  function printRegister(title: string, rows: AllocationAssignmentResult[]) {
    const htmlRows = rows.map((assignment, index) =>
      `<tr><td>${index + 1}</td><td>${studentId(assignment)}</td><td>${studentName(assignment)}</td><td>${className(assignment)}</td><td>${roomName(assignment)}</td></tr>`
    ).join("");
    const printWindow = window.open("", "_blank");
    if (!printWindow) return;
    printWindow.document.write(`<!doctype html><html><head><title>${title}</title><style>@page{size:A4;margin:14mm}body{font-family:Arial,sans-serif;color:#102a43}h1{font-size:20px;margin:0 0 6px}.meta{font-size:12px;margin-bottom:16px}table{width:100%;border-collapse:collapse;font-size:11px}th,td{border:1px solid #829ab1;padding:5px;text-align:left}th{background:#edf2f7}@media print{button{display:none}}</style></head><body><h1>Nyamata High School</h1><h2>${title}</h2><div class="meta">${examinationName} · ${academicYear} · ${term}</div><table><thead><tr><th>No.</th><th>Student ID</th><th>Student Name</th><th>Class / Combination</th><th>Room</th></tr></thead><tbody>${htmlRows}</tbody></table></body></html>`);
    printWindow.document.close();
    printWindow.focus();
    printWindow.print();
  }

  async function exportExcel(title: string, rows: AllocationAssignmentResult[]) {
    const XLSX = await import("xlsx");
    const worksheet = XLSX.utils.json_to_sheet(rows.map((assignment, index) => ({
      No: index + 1,
      "Student ID": studentId(assignment),
      "Student Name": studentName(assignment),
      "Class / Combination": className(assignment),
      "Assigned Room": roomName(assignment),
    })));
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, "Allocation");
    XLSX.writeFile(workbook, `${title.replace(/[^a-z0-9]+/gi, "-")}.xlsx`);
  }

  async function exportPdf(title: string, rows: AllocationAssignmentResult[]) {
    const [{ jsPDF }, { default: autoTable }] = await Promise.all([
      import("jspdf"),
      import("jspdf-autotable"),
    ]);
    const document = new jsPDF({ orientation: "portrait", unit: "mm", format: "a4" });
    document.setFontSize(16);
    document.text("Nyamata High School", 14, 16);
    document.setFontSize(12);
    document.text(title, 14, 24);
    document.setFontSize(9);
    document.text(`${examinationName} · ${academicYear} · ${term}`, 14, 30);
    autoTable(document, {
      startY: 36,
      head: [["No.", "Student ID", "Student Name", "Class / Combination", "Room"]],
      body: rows.map((assignment, index) => [index + 1, studentId(assignment), studentName(assignment), className(assignment), roomName(assignment)]),
      styles: { fontSize: 8, cellPadding: 2 },
      headStyles: { fillColor: [16, 42, 67] },
    });
    document.save(`${title.replace(/[^a-z0-9]+/gi, "-")}.pdf`);
  }

  return (
    <div>
      <section className="mb-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        {[
          ["Students allocated", assignments.length],
          ["Rooms used", roomGroups.length],
          ["Total room capacity", totalCapacity],
          ["Remaining seats", Math.max(0, totalCapacity - usedCapacity)],
          ["Status", assignments.length ? "Complete" : "Empty"],
        ].map(([label, value]) => (
          <div key={label} className="rounded-md border border-[#dde5ed] bg-white p-3">
            <p className="text-xs font-bold uppercase text-[#829ab1]">{label}</p>
            <p className="mt-1 text-xl font-bold text-[#102a43]">{value}</p>
          </div>
        ))}
      </section>

      <div className="mb-5 flex border-b border-[#dde5ed]">
        {(["room", "general"] as const).map((tab) => (
          <button key={tab} type="button" onClick={() => setView(tab)} className={`px-5 py-3 text-sm font-bold ${view === tab ? "border-b-2 border-[#102a43] text-[#102a43]" : "text-[#829ab1]"}`}>
            {tab === "room" ? "ROOM VIEW" : "GENERAL VIEW"}
          </button>
        ))}
      </div>

      {error && <p role="alert" className="mb-4 rounded border border-[#efb4b4] bg-[#fff5f5] p-3 text-sm text-[#9b2c2c]">{error}</p>}

      {view === "room" ? (
        <div className="space-y-5">
          {roomGroups.map((room) => (
            <section key={room.id} className="overflow-hidden rounded-lg border border-[#dde5ed] bg-white">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#edf2f7] bg-[#f8fafc] px-5 py-4">
                <div>
                  <h2 className="font-bold text-[#102a43]">{room.name}</h2>
                  <p className="text-sm text-[#627d98]">{room.assignments.length} / {room.capacity} allocated · {Math.max(0, room.capacity - room.assignments.length)} remaining</p>
                </div>
                <div className="flex gap-2">
                  <button type="button" onClick={() => printRegister(`${room.name} — Room Register`, room.assignments)} className="inline-flex items-center gap-1 rounded border border-[#cbd5e1] px-3 py-1.5 text-xs font-semibold"><Printer className="h-3.5 w-3.5" /> Print</button>
                  <button type="button" onClick={() => exportPdf(`${room.name} — Room Register`, room.assignments)} className="rounded border border-[#cbd5e1] px-3 py-1.5 text-xs font-semibold">PDF</button>
                  <button type="button" onClick={() => exportExcel(`${room.name} — Room Register`, room.assignments)} className="inline-flex items-center gap-1 rounded border border-[#cbd5e1] px-3 py-1.5 text-xs font-semibold"><Download className="h-3.5 w-3.5" /> Excel</button>
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[700px] text-left">
                  <thead><tr className="border-b border-[#edf2f7]">{["No.", "Student ID", "Student Name", "Class / Combination", canAdjust ? "Move to" : ""].map((heading) => <th key={heading} className="px-4 py-2 text-xs uppercase text-[#829ab1]">{heading}</th>)}</tr></thead>
                  <tbody>
                    {room.assignments.map((assignment, index) => (
                      <tr key={assignment.id} className="border-b border-[#f1f5f9] last:border-0">
                        <td className="px-4 py-2.5 text-sm">{index + 1}</td>
                        <td className="px-4 py-2.5 font-mono text-xs">{studentId(assignment)}</td>
                        <td className="px-4 py-2.5 font-semibold text-[#243b53]">{studentName(assignment)}</td>
                        <td className="px-4 py-2.5 text-sm">{className(assignment)}</td>
                        {canAdjust && <td className="px-4 py-2.5">
                          <select
                            aria-label={`Move ${studentName(assignment)} to room`}
                            disabled={moving === assignment.id}
                            defaultValue=""
                            onChange={(event) => moveStudent(assignment.id, event.target.value)}
                            className="rounded border border-[#cbd5e1] px-2 py-1 text-sm"
                          >
                            <option value="">Select room</option>
                            {rooms.filter((option) => option.id !== room.id).map((option) => <option key={option.id} value={option.id}>{option.name}</option>)}
                          </select>
                        </td>}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ))}
        </div>
      ) : (
        <section className="rounded-lg border border-[#dde5ed] bg-white">
          <div className="flex flex-wrap items-end gap-3 border-b border-[#edf2f7] p-4">
            <label className="flex-1 text-xs font-bold text-[#829ab1]">SEARCH
              <input value={search} onChange={(event) => setSearch(event.target.value)} className="mt-1 block w-full rounded border border-[#cbd5e1] px-3 py-2 text-sm font-normal" placeholder="Name or student ID" />
            </label>
            <label className="text-xs font-bold text-[#829ab1]">CLASS
              <select value={classFilter} onChange={(event) => setClassFilter(event.target.value)} className="mt-1 block rounded border border-[#cbd5e1] px-3 py-2 text-sm font-normal"><option value="">All classes</option>{classes.map((item) => <option key={item}>{item}</option>)}</select>
            </label>
            <label className="text-xs font-bold text-[#829ab1]">ROOM
              <select value={roomFilter} onChange={(event) => setRoomFilter(event.target.value)} className="mt-1 block rounded border border-[#cbd5e1] px-3 py-2 text-sm font-normal"><option value="">All rooms</option>{rooms.map((room) => <option key={room.id}>{room.name}</option>)}</select>
            </label>
            <button type="button" onClick={() => printRegister("General Allocation Register", filteredGeneral)} className="rounded border border-[#cbd5e1] px-3 py-2 text-sm font-semibold">Print</button>
            <button type="button" onClick={() => exportPdf("General Allocation Register", filteredGeneral)} className="rounded border border-[#cbd5e1] px-3 py-2 text-sm font-semibold">PDF</button>
            <button type="button" onClick={() => exportExcel("General Allocation Register", filteredGeneral)} className="rounded border border-[#cbd5e1] px-3 py-2 text-sm font-semibold">Excel</button>
          </div>
          <p className="px-4 pt-3 text-sm text-[#627d98]">{filteredGeneral.length} students allocated</p>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[700px] text-left">
              <thead><tr className="border-b border-[#edf2f7]">{["No.", "Student ID", "Student Name", "Class / Combination", "Assigned Room"].map((heading) => <th key={heading} className="px-4 py-2 text-xs uppercase text-[#829ab1]">{heading}</th>)}</tr></thead>
              <tbody>
                {filteredGeneral.map((assignment, index) => (
                  <tr key={assignment.id} className="border-b border-[#f1f5f9] last:border-0">
                    <td className="px-4 py-2.5 text-sm">{index + 1}</td>
                    <td className="px-4 py-2.5 font-mono text-xs">{studentId(assignment)}</td>
                    <td className="px-4 py-2.5 font-semibold text-[#243b53]">{studentName(assignment)}</td>
                    <td className="px-4 py-2.5 text-sm">{className(assignment)}</td>
                    <td className="px-4 py-2.5 text-sm">{roomName(assignment)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </div>
  );
}
