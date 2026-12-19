import { createClient } from "@/lib/supabase/server";
import { RoomManager } from "@/components/room-manager";

export default async function RoomsPage() {
  let rooms: { id: string; name: string; capacity: number; required_invigilators: number; active: boolean }[] = [];
  let loadError = "";

  try {
    const supabase = await createClient();
    const { data } = await supabase.from("examination_rooms").select("id,name,capacity,required_invigilators,active").order("name");
    rooms = data ?? [];
  } catch (error) {
    loadError = error instanceof Error ? error.message : "Could not load rooms.";
  }

  return (
    <div className="p-5 lg:p-8">
      <div className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-[#102a43]">Room Management</h1>
          <p className="mt-1 text-sm text-[#627d98]">Configure examination rooms and seating capacity.</p>
        </div>
      </div>
      {loadError ? (
        <div className="mb-5 rounded-md border border-[#d6b866] bg-[#fff9e6] px-4 py-3 text-sm text-[#725a16]">
          {loadError}
        </div>
      ) : rooms.length === 0 ? (
        <div className="rounded-lg border border-dashed border-[#cbd5e1] bg-white p-8 text-center text-sm text-[#829ab1]">
          No examination rooms are configured.
        </div>
      ) : (
        <RoomManager initialRooms={rooms} />
      )}
    </div>
  );
}
