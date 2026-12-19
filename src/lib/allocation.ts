export interface StudentInput {
  id: string;
  studentId: string;
  name: string;
  className: string;
  status?: "active" | "withdrawn";
}

export interface RoomInput {
  id: string;
  name: string;
  capacity: number;
  active: boolean;
}

export interface AssignmentOutput {
  studentId: string;
  studentName: string;
  className: string;
  roomId: string;
  roomName: string;
  seatNumber: number;
  locked: boolean;
}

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

export function allocateStudents(
  students: StudentInput[],
  rooms: RoomInput[],
  seedValue: string
) {
  const activeRooms = rooms.filter((room) => room.active);
  const eligibleStudents = students.filter((student) => student.status !== "withdrawn");
  const capacity = activeRooms.reduce((sum, room) => sum + room.capacity, 0);
  const random = mulberry32(seedFromString(seedValue));
  const shuffledByClass = new Map<string, StudentInput[]>();

  for (const student of eligibleStudents) {
    const group = shuffledByClass.get(student.className) ?? [];
    group.push(student);
    shuffledByClass.set(student.className, group);
  }

  shuffledByClass.forEach((group, className) => {
    const shuffled = [...group];
    for (let index = shuffled.length - 1; index > 0; index -= 1) {
      const swapIndex = Math.floor(random() * (index + 1));
      [shuffled[index], shuffled[swapIndex]] = [shuffled[swapIndex], shuffled[index]];
    }
    shuffledByClass.set(className, shuffled);
  });

  const occupancy = new Map(activeRooms.map((room) => [room.id, 0]));
  const classCounts = new Map(
    activeRooms.map((room) => [room.id, new Map<string, number>()])
  );
  const assignments: AssignmentOutput[] = [];
  const unallocated: StudentInput[] = [];

  const classNames = [...shuffledByClass.keys()];
  for (let index = classNames.length - 1; index > 0; index -= 1) {
    const swapIndex = Math.floor(random() * (index + 1));
    [classNames[index], classNames[swapIndex]] = [classNames[swapIndex], classNames[index]];
  }

  const maximumCohortSize = Math.max(0, ...[...shuffledByClass.values()].map((group) => group.length));
  for (let round = 0; round < maximumCohortSize; round += 1) {
    const cohortOrder = [...classNames];
    for (let index = cohortOrder.length - 1; index > 0; index -= 1) {
      const swapIndex = Math.floor(random() * (index + 1));
      [cohortOrder[index], cohortOrder[swapIndex]] = [cohortOrder[swapIndex], cohortOrder[index]];
    }
    for (const className of cohortOrder) {
      const student = shuffledByClass.get(className)?.[round];
      if (!student) continue;
      const eligible = activeRooms
        .filter((room) => (occupancy.get(room.id) ?? 0) < room.capacity)
        .map((room) => {
          const sameClassCount = classCounts.get(room.id)?.get(className) ?? 0;
          const occupied = occupancy.get(room.id) ?? 0;
          const totalScore = occupied / room.capacity;
          return { room, sameClassCount, totalScore, tie: random() };
        })
        .sort((a, b) =>
          a.sameClassCount - b.sameClassCount ||
          a.totalScore - b.totalScore ||
          a.tie - b.tie
        );

      const choice = eligible[0];
      if (!choice) {
        unallocated.push(student);
        continue;
      }

      const occupied = occupancy.get(choice.room.id) ?? 0;
      occupancy.set(choice.room.id, occupied + 1);
      const counts = classCounts.get(choice.room.id)!;
      counts.set(className, (counts.get(className) ?? 0) + 1);
      assignments.push({
        studentId: student.id,
        studentName: student.name,
        className: student.className,
        roomId: choice.room.id,
        roomName: choice.room.name,
        seatNumber: occupied + 1,
        locked: false,
      });
    }
  }

  const assignedCounts = new Map<string, number>();
  assignments.forEach((item) => {
    assignedCounts.set(item.studentId, (assignedCounts.get(item.studentId) ?? 0) + 1);
  });
  const assignedIds = new Set(assignedCounts.keys());
  const exactlyOnce =
    assignments.length === eligibleStudents.length - unallocated.length &&
    assignments.every((item) => assignedCounts.get(item.studentId) === 1);
  const noCapacityExceeded = activeRooms.every(
    (room) => (occupancy.get(room.id) ?? 0) <= room.capacity
  );

  return {
    seed: seedValue,
    assignments,
    unallocated,
    roomOccupancy: activeRooms.map((room) => ({
      roomId: room.id,
      roomName: room.name,
      capacity: room.capacity,
      occupied: occupancy.get(room.id) ?? 0,
      available: room.capacity - (occupancy.get(room.id) ?? 0),
      classDistribution: Object.fromEntries(classCounts.get(room.id) ?? []),
    })),
    statistics: {
      totalStudents: eligibleStudents.length,
      allocatedStudents: assignments.length,
      unallocatedStudents: unallocated.length,
      activeRooms: activeRooms.length,
      totalCapacity: capacity,
      shortage: Math.max(0, eligibleStudents.length - capacity),
    },
    validation: {
      exactlyOnce,
      noCapacityExceeded,
      noInactiveRooms: assignments.every((item) =>
        activeRooms.some((room) => room.id === item.roomId)
      ),
      complete: assignedIds.size === eligibleStudents.length && noCapacityExceeded,
    },
  };
}
