"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { WandSparkles } from "lucide-react";

interface AllocationPreview {
  seed: string;
  assignments: Array<{
    studentId: string;
    studentName: string;
    className: string;
    roomId: string;
    roomName: string;
    seatNumber: number;
  }>;
  unallocated: Array<{ id: string; name: string; className: string }>;
  roomOccupancy: Array<{
    roomId: string;
    roomName: string;
    capacity: number;
    occupied: number;
    available: number;
    classDistribution: Record<string, number>;
  }>;
  statistics: {
    totalStudents: number;
    allocatedStudents: number;
    unallocatedStudents: number;
    activeRooms: number;
    totalCapacity: number;
    shortage: number;
  };
  validation: {
    exactlyOnce: boolean;
    noCapacityExceeded: boolean;
    noInactiveRooms: boolean;
    complete: boolean;
  };
}

export function AllocationWorkflow({
  examinationId,
  eligible,
}: {
  examinationId: string;
  eligible: boolean;
}) {
  const router = useRouter();
  const [preview, setPreview] = useState<AllocationPreview | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function generatePreview() {
    setLoading(true);
    setError("");
    setPreview(null);
    try {
      const response = await fetch(`/api/examinations/${examinationId}/allocations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "preview" }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not generate allocation preview");
      setPreview(body.preview);
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not generate allocation preview");
    } finally {
      setLoading(false);
    }
  }

  async function confirmAllocation() {
    if (!preview) return;
    if (!preview.validation.complete || preview.unallocated.length > 0) {
      setError("The preview is incomplete. Increase active room capacity before saving.");
      return;
    }
    if (!window.confirm(`Save allocation for ${preview.statistics.allocatedStudents} students across ${preview.statistics.activeRooms} rooms?`)) return;

    setLoading(true);
    setError("");
    try {
      const response = await fetch(`/api/examinations/${examinationId}/allocations`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ mode: "commit", seed: preview.seed }),
      });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not save allocation");
      router.push(`/allocations/${body.allocation.id}`);
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not save allocation");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="rounded-lg border border-[#dde5ed] bg-white p-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-bold text-[#102a43]">Examination-specific room allocation</h2>
          <p className="mt-1 text-sm text-[#627d98]">Room assignments are generated only after you preview and confirm.</p>
        </div>
        {eligible && (
          <button type="button" disabled={loading} onClick={generatePreview} className="flex items-center gap-2 rounded-md bg-[#102a43] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
            <WandSparkles className="h-4 w-4" /> {loading ? "Preparing..." : "Generate Room Allocation"}
          </button>
        )}
      </div>

      {!eligible && <p className="mt-4 text-sm text-[#829ab1]">This examination is not currently eligible for allocation.</p>}
      {error && <p role="alert" className="mt-4 rounded-md border border-[#efb4b4] bg-[#fff5f5] px-3 py-2 text-sm text-[#9b2c2c]">{error}</p>}

      {preview && (
        <div className="mt-5 border-t border-[#edf2f7] pt-5">
          <h3 className="font-semibold text-[#102a43]">Allocation Preview</h3>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
            {[
              ["Students", preview.statistics.totalStudents],
              ["Allocated", preview.statistics.allocatedStudents],
              ["Unallocated", preview.statistics.unallocatedStudents],
              ["Active rooms", preview.statistics.activeRooms],
              ["Seating capacity", preview.statistics.totalCapacity],
            ].map(([label, count]) => (
              <div key={label} className="rounded-md bg-[#f8fafc] p-3">
                <p className="text-xs text-[#829ab1]">{label}</p>
                <p className="mt-1 text-lg font-bold text-[#102a43]">{count}</p>
              </div>
            ))}
          </div>
          {preview.statistics.shortage > 0 && (
            <p className="mt-3 rounded bg-[#fff5f5] px-3 py-2 text-sm text-[#9b2c2c]">
              Seating shortage: {preview.statistics.shortage}. This incomplete allocation cannot be saved.
            </p>
          )}
          <div className="mt-4 max-h-72 overflow-auto rounded-md border border-[#dde5ed]">
            <table className="w-full text-left text-sm">
              <thead className="sticky top-0 bg-[#f8fafc]">
                <tr>
                  <th className="px-3 py-2 text-xs uppercase text-[#486581]">Room</th>
                  <th className="px-3 py-2 text-xs uppercase text-[#486581]">Occupancy</th>
                  <th className="px-3 py-2 text-xs uppercase text-[#486581]">Available</th>
                  <th className="px-3 py-2 text-xs uppercase text-[#486581]">Class groups</th>
                </tr>
              </thead>
              <tbody>
                {preview.roomOccupancy.map((room) => (
                  <tr key={room.roomId} className="border-t border-[#edf2f7]">
                    <td className="px-3 py-2 font-semibold text-[#334e68]">{room.roomName}</td>
                    <td className="px-3 py-2 text-[#486581]">{room.occupied} / {room.capacity}</td>
                    <td className="px-3 py-2 text-[#486581]">{room.available}</td>
                    <td className="px-3 py-2 text-xs text-[#627d98]">
                      {Object.entries(room.classDistribution).map(([group, count]) => `${group}: ${count}`).join(" · ") || "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-[#829ab1]">Seed: {preview.seed} · Assignment validation: {preview.validation.exactlyOnce && preview.validation.noCapacityExceeded && preview.validation.noInactiveRooms ? "passed" : "failed"}</p>
          <div className="mt-4 flex flex-wrap justify-end gap-3">
            <button type="button" disabled={loading} onClick={generatePreview} className="rounded-md border border-[#cbd5e1] px-4 py-2.5 text-sm font-semibold text-[#486581]">Regenerate Preview</button>
            {preview.validation.complete && (
              <button type="button" disabled={loading} onClick={confirmAllocation} className="rounded-md bg-[#102a43] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{loading ? "Saving..." : "Confirm and Save Allocation"}</button>
            )}
          </div>
        </div>
      )}
    </section>
  );
}

export function PublishAllocationButton({
  allocationId,
  published,
  canPublish,
}: {
  allocationId: string;
  published: boolean;
  canPublish: boolean;
}) {
  const router = useRouter();
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function publish() {
    if (!window.confirm("Publish this allocation as the current allocation for its examination? The previous published version will remain in history.")) return;
    setLoading(true);
    setError("");
    try {
      const response = await fetch(`/api/allocations/${allocationId}/publish`, { method: "POST" });
      const body = await response.json();
      if (!response.ok) throw new Error(body.error ?? "Could not publish allocation");
      router.refresh();
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : "Could not publish allocation");
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="text-right">
      {error && <p role="alert" className="mb-2 text-sm text-[#9b2c2c]">{error}</p>}
      {!published && canPublish && (
        <button type="button" disabled={loading} onClick={publish} className="rounded-md bg-[#102a43] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">
          {loading ? "Publishing..." : "Publish Allocation"}
        </button>
      )}
      {published && <span className="rounded-full bg-[#e8f4ed] px-3 py-1.5 text-xs font-semibold text-[#277a50]">Current published</span>}
      {!published && !canPublish && <span className="text-sm text-[#829ab1]">Historical allocation · read-only</span>}
    </div>
  );
}
