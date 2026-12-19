export type InvigilationTeacher = {
  id: string;
  name: string;
  staffNumber: string;
};

export type InvigilationRoom = {
  id: string;
  name: string;
  requiredInvigilators: number;
};

export type InvigilationAssignment = {
  dayNumber: number;
  roomId: string;
  roomName: string;
  teacherId: string;
  teacherName: string;
  positionNumber: number;
};

function mulberry32(seed: number) {
  return () => {
    let value = (seed += 0x6d2b79f5);
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  };
}

export function seedFromString(value: string) {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

export function allocateInvigilators(
  teachers: InvigilationTeacher[],
  rooms: InvigilationRoom[],
  durationDays: number,
  seedValue: string
) {
  const requiredPerDay = rooms.reduce((sum, room) => sum + room.requiredInvigilators, 0);
  if (teachers.length < requiredPerDay) {
    return {
      seed: seedValue,
      assignments: [] as InvigilationAssignment[],
      shortage: requiredPerDay - teachers.length,
      requiredPerDay,
      availableTeachers: teachers.length,
      complete: false,
    };
  }

  const random = mulberry32(seedFromString(seedValue));
  const dutyCount = new Map(teachers.map((teacher) => [teacher.id, 0]));
  const lastRoom = new Map<string, string>();
  const assignments: InvigilationAssignment[] = [];

  for (let dayNumber = 1; dayNumber <= durationDays; dayNumber += 1) {
    const usedToday = new Set<string>();
    const positions = rooms
      .flatMap((room) =>
        Array.from({ length: room.requiredInvigilators }, (_, index) => ({
          room,
          positionNumber: index + 1,
        }))
      )
      .sort((a, b) => b.room.requiredInvigilators - a.room.requiredInvigilators || random() - random());

    for (const position of positions) {
      const candidates = teachers
        .filter((teacher) => !usedToday.has(teacher.id))
        .map((teacher) => ({
          teacher,
          dutyCount: dutyCount.get(teacher.id) ?? 0,
          repeatedRoom: lastRoom.get(teacher.id) === position.room.id ? 1 : 0,
          tie: random(),
        }))
        .sort((a, b) =>
          a.dutyCount - b.dutyCount
          || a.repeatedRoom - b.repeatedRoom
          || a.tie - b.tie
        );

      const choice = candidates[0];
      if (!choice) continue;
      usedToday.add(choice.teacher.id);
      dutyCount.set(choice.teacher.id, (dutyCount.get(choice.teacher.id) ?? 0) + 1);
      lastRoom.set(choice.teacher.id, position.room.id);
      assignments.push({
        dayNumber,
        roomId: position.room.id,
        roomName: position.room.name,
        teacherId: choice.teacher.id,
        teacherName: choice.teacher.name,
        positionNumber: position.positionNumber,
      });
    }
  }

  return {
    seed: seedValue,
    assignments,
    shortage: 0,
    requiredPerDay,
    availableTeachers: teachers.length,
    complete: assignments.length === requiredPerDay * durationDays,
  };
}
