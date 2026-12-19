"use client";

import { useState } from "react";

type PreviewAssignment = {
  dayNumber: number;
  roomId: string;
  roomName: string;
  teacherId: string;
  teacherName: string;
  positionNumber: number;
};

type Preview = {
  seed: string;
  assignments: PreviewAssignment[];
  requiredPerDay: number;
  availableTeachers: number;
  shortage: number;
  complete: boolean;
  durationDays: number;
  rooms: Array<{ id: string; name: string; requiredInvigilators: number }>;
};

export function InvigilationWorkflow({ examinationId }: { examinationId: string }) {
  const [preview, setPreview] = useState<Preview | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  async function generate(mode: "preview" | "commit") {
    setLoading(true);
    setError("");
    setMessage("");
    try {
      const response = await fetch(`/api/examinations/${examinationId}/invigilation`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(mode === "commit" ? { mode, seed: preview?.seed } : { mode: "preview" }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not process teacher schedule");
      if (mode === "preview") setPreview(body.preview);
      else setMessage(`Teacher schedule version ${body.schedule.version} published.`);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not process teacher schedule");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="mt-6 rounded-lg border border-[#dde5ed] bg-white p-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h2 className="font-bold text-[#102a43]">Daily teacher invigilation allocation</h2>
          <p className="mt-1 text-sm text-[#627d98]">Generate a fairness-aware schedule from the published student allocation.</p>
        </div>
        <button type="button" disabled={loading} onClick={() => generate("preview")} className="rounded-md bg-[#102a43] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
          {loading ? "Preparing..." : "Allocate Invigilating Teachers"}
        </button>
      </div>

      {error && <p role="alert" className="mt-4 rounded border border-[#efb4b4] bg-[#fff5f5] p-3 text-sm text-[#9b2c2c]">{error}</p>}
      {message && <p role="status" className="mt-4 rounded border border-[#b7dfc6] bg-[#effaf3] p-3 text-sm text-[#277a50]">{message}</p>}

      {preview && (
        <div className="mt-5 border-t border-[#edf2f7] pt-5">
          <div className="grid gap-3 sm:grid-cols-4">
            {[
              ["Duration", `${preview.durationDays} day(s)`],
              ["Required per day", preview.requiredPerDay],
              ["Active teachers", preview.availableTeachers],
              ["Shortage", preview.shortage],
            ].map(([label, value]) => (
              <div key={label} className="rounded-md bg-[#f8fafc] p-3">
                <p className="text-xs text-[#829ab1]">{label}</p>
                <p className="mt-1 text-lg font-bold text-[#102a43]">{value}</p>
              </div>
            ))}
          </div>
          {!preview.complete && <p className="mt-3 rounded bg-[#fff5f5] p-3 text-sm text-[#9b2c2c]">The schedule is incomplete. At least {preview.requiredPerDay} active teachers are required for each day.</p>}
          {preview.complete && (
            <div className="mt-4 space-y-4">
              {Array.from({ length: preview.durationDays }, (_, index) => index + 1).map((day) => (
                <section key={day} className="overflow-hidden rounded-md border border-[#dde5ed]">
                  <h3 className="bg-[#f8fafc] px-4 py-3 font-bold text-[#243b53]">Day {day}</h3>
                  <div className="divide-y divide-[#edf2f7]">
                    {preview.rooms.map((room) => (
                      <div key={room.id} className="grid gap-2 px-4 py-3 sm:grid-cols-[1fr_2fr]">
                        <p className="font-semibold text-[#486581]">{room.name} <span className="text-xs font-normal">({room.requiredInvigilators})</span></p>
                        <p className="text-sm text-[#243b53]">
                          {preview.assignments.filter((assignment) => assignment.dayNumber === day && assignment.roomId === room.id).map((assignment) => assignment.teacherName).join(", ") || "Unassigned"}
                        </p>
                      </div>
                    ))}
                  </div>
                </section>
              ))}
              <p className="text-xs text-[#829ab1]">Seed: {preview.seed}</p>
              <div className="flex justify-end gap-3">
                <button type="button" disabled={loading} onClick={() => generate("preview")} className="rounded-md border border-[#cbd5e1] px-4 py-2.5 text-sm font-semibold">Regenerate Preview</button>
                <button type="button" disabled={loading} onClick={() => generate("commit")} className="rounded-md bg-[#102a43] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">Confirm and Publish Schedule</button>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
