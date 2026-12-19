"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";

export interface RoomRecord {
  id: string;
  name: string;
  capacity: number;
  required_invigilators: number;
  active: boolean;
}

export function RoomManager({ initialRooms }: { initialRooms: RoomRecord[] }) {
  const [rooms, setRooms] = useState(initialRooms);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  async function saveRoom(room: RoomRecord) {
    setSaving(true);
    setMessage("");
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("examination_rooms")
        .update({
          capacity: room.capacity,
          required_invigilators: room.required_invigilators,
          active: room.active,
        })
        .eq("id", room.id);
      if (error) throw error;
      setMessage(`${room.name} saved successfully.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not save the room.");
    } finally {
      setSaving(false);
    }
  }

  async function saveAll() {
    setSaving(true);
    setMessage("");
    try {
      const supabase = createClient();
      for (const room of rooms) {
        const { error } = await supabase
          .from("examination_rooms")
          .update({
            capacity: room.capacity,
            required_invigilators: room.required_invigilators,
            active: room.active,
          })
          .eq("id", room.id);
        if (error) throw error;
      }
      setMessage("All room changes saved successfully.");
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "Could not save room changes.");
    } finally {
      setSaving(false);
    }
  }

  function updateRoom(id: string, changes: Partial<RoomRecord>) {
    setRooms((current) =>
      current.map((room) => (room.id === id ? { ...room, ...changes } : room))
    );
  }

  return (
    <>
      <div className="mb-5 flex min-h-10 items-center justify-between">
        <p className="text-sm text-[#627d98]">{rooms.length} rooms configured</p>
        {message && (
          <p role="status" className="rounded-md border border-[#d9e2ec] bg-[#f8fafc] px-3 py-2 text-sm text-[#486581]">
            {message}
          </p>
        )}
      </div>
      <section className="overflow-hidden rounded-lg border border-[#dde5ed] bg-white">
        <table className="w-full text-left">
          <thead className="border-b border-[#dde5ed] bg-[#f8fafc]">
            <tr>
              <th className="px-5 py-3 text-xs font-bold uppercase tracking-wider text-[#486581]">Room</th>
              <th className="px-5 py-3 text-xs font-bold uppercase tracking-wider text-[#486581]">Capacity</th>
              <th className="px-5 py-3 text-xs font-bold uppercase tracking-wider text-[#486581]">Required teachers</th>
              <th className="px-5 py-3 text-xs font-bold uppercase tracking-wider text-[#486581]">Status</th>
              <th className="px-5 py-3 text-right text-xs font-bold uppercase tracking-wider text-[#486581]">Action</th>
            </tr>
          </thead>
          <tbody>
            {rooms.map((room) => (
              <tr key={room.id} className="border-b border-[#edf2f7] last:border-0">
                <td className="px-5 py-4 text-sm font-semibold text-[#243b53]">{room.name}</td>
                <td className="px-5 py-4">
                  <input
                    value={room.capacity}
                    onChange={(event) =>
                      updateRoom(room.id, {
                        capacity: Math.max(0, Number.parseInt(event.target.value, 10) || 0),
                      })
                    }
                    type="number"
                    min="0"
                    className="h-9 w-24 rounded-md border border-[#cbd5e1] px-3 text-sm"
                    aria-label={`Capacity for ${room.name}`}
                  />
                </td>
                <td className="px-5 py-4">
                  <input
                    value={room.required_invigilators}
                    onChange={(event) =>
                      updateRoom(room.id, {
                        required_invigilators: Math.max(1, Math.min(20, Number.parseInt(event.target.value, 10) || 1)),
                      })
                    }
                    type="number"
                    min="1"
                    max="20"
                    className="h-9 w-24 rounded-md border border-[#cbd5e1] px-3 text-sm"
                    aria-label={`Required invigilators for ${room.name}`}
                  />
                </td>
                <td className="px-5 py-4">
                  <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${room.active ? "bg-[#e8f4ed] text-[#277a50]" : "bg-[#edf2f7] text-[#627d98]"}`}>
                    {room.active ? "Active" : "Inactive"}
                  </span>
                </td>
                <td className="px-5 py-4 text-right">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => updateRoom(room.id, { active: !room.active })}
                    className="mr-4 text-sm font-semibold text-[#486581]"
                  >
                    {room.active ? "Deactivate" : "Restore"}
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => saveRoom(room)}
                    className="text-sm font-semibold text-[#102a43]"
                  >
                    Save
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
      <button
        type="button"
        disabled={saving || rooms.length === 0}
        onClick={saveAll}
        className="mt-5 rounded-md bg-[#102a43] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-60"
      >
        {saving ? "Saving..." : "Save Changes"}
      </button>
    </>
  );
}
