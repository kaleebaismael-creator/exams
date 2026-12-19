import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import ts from "typescript";

const source = fs.readFileSync(new URL("../src/lib/allocation.ts", import.meta.url), "utf8");
const compiled = ts.transpileModule(source, {
  compilerOptions: { module: ts.ModuleKind.ESNext, target: ts.ScriptTarget.ES2022 },
}).outputText;
const { allocateStudents } = await import(`data:text/javascript;base64,${Buffer.from(compiled).toString("base64")}`);

function makeStudents(groups, countPerGroup) {
  return groups.flatMap((className) =>
    Array.from({ length: countPerGroup }, (_, index) => ({
      id: `${className}-${index}`,
      studentId: "",
      name: `${className} ${index}`,
      className,
    }))
  );
}

test("allocation is deterministic for the same seed and spreads each exact group", () => {
  const students = makeStudents(["SENIOR 4 · ARH", "SENIOR 5 · ARH"], 7);
  const rooms = [
    { id: "room-1", name: "Room 1", capacity: 10, active: true },
    { id: "room-2", name: "Room 2", capacity: 10, active: true },
    { id: "room-3", name: "Room 3", capacity: 10, active: true },
  ];

  const first = allocateStudents(students, rooms, "exam-seed");
  const second = allocateStudents(students, rooms, "exam-seed");
  assert.deepEqual(first, second);
  assert.equal(first.validation.complete, true);

  const counts = first.roomOccupancy.map((room) => room.classDistribution);
  for (const group of ["SENIOR 4 · ARH", "SENIOR 5 · ARH"]) {
    const distribution = counts.map((room) => room[group] ?? 0);
    assert.ok(Math.max(...distribution) - Math.min(...distribution) <= 1);
  }
});

test("allocation refuses to report complete when available capacity is insufficient", () => {
  const students = makeStudents(["SENIOR 6 · PCB"], 3);
  const allocation = allocateStudents(
    students,
    [{ id: "room-1", name: "Room 1", capacity: 2, active: true }],
    "capacity-check"
  );

  assert.equal(allocation.statistics.shortage, 1);
  assert.equal(allocation.unallocated.length, 1);
  assert.equal(allocation.validation.complete, false);
  assert.equal(allocation.validation.noCapacityExceeded, true);
});

test("examination migration enforces unique definitions and historical allocation versions", () => {
  const sql = fs.readFileSync(new URL("../supabase/migrations/007_examination_allocation_workflow.sql", import.meta.url), "utf8");
  assert.match(sql, /unique index examinations_definition_uidx\s+on public\.examinations\(term_id, examination_type\)/);
  assert.match(sql, /unique \(examination_id, version\)/);
  assert.match(sql, /allocations_one_current_per_exam_idx/);
  assert.match(sql, /foreign key \(examination_id, term_id, academic_year_id\)/);
  assert.match(sql, /raise exception 'Migration 007 requires existing allocations to be reconciled before applying'/);
});

test("follow-up migration exposes direct academic-year relationship to Supabase", () => {
  const sql = fs.readFileSync(new URL("../supabase/migrations/008_examination_year_relation.sql", import.meta.url), "utf8");
  assert.match(sql, /foreign key \(academic_year_id\)\s+references public\.academic_years\(id\)/);
  assert.match(sql, /notify pgrst, 'reload schema'/i);
});

test("central academic year migration seeds the first year and protects transitions", () => {
  const sql = fs.readFileSync(new URL("../supabase/migrations/009_central_academic_year.sql", import.meta.url), "utf8");
  assert.match(sql, /values \(2026, '2026–2027'\)/);
  assert.match(sql, /active_academic_year_id uuid not null/);
  assert.match(sql, /p_expected_active_academic_year_id uuid/);
  assert.match(sql, /for update;/i);
  assert.match(sql, /v_next_start_year := v_current_year\.start_year \+ 1/);
  assert.match(sql, /academic_year_transition_history/);
  assert.match(sql, /New examinations must belong to the active academic year/);
  assert.match(sql, /Historical examinations are read-only/);
  assert.match(sql, /Historical examinations cannot receive allocation changes/);
  assert.match(sql, /coalesce\(session_label, ''\)/);
  assert.match(sql, /notify pgrst, 'reload schema'/i);
});

test("allocation RPC capacity validation does not correlate item outside the aggregate", () => {
  const migration = fs.readFileSync(new URL("../supabase/migrations/011_fix_allocation_capacity_validation.sql", import.meta.url), "utf8");
  assert.match(migration, /select \(item ->> 'room_id'\)::uuid as room_id, count\(\*\) as occupancy/);
  assert.match(migration, /join public\.examination_rooms r on r\.id = counts\.room_id/);
  assert.doesNotMatch(migration, /having count\(\*\) > \(\s*select r\.capacity[\s\S]*item/);
});

test("teacher and invigilation migration adds duration and room supervision requirements", () => {
  const migration = fs.readFileSync(new URL("../supabase/migrations/012_teacher_and_invigilation_workflow.sql", import.meta.url), "utf8");
  assert.match(migration, /required_invigilators/);
  assert.match(migration, /duration_days/);
  assert.match(migration, /create table if not exists public\.teachers/);
  assert.match(migration, /examination_room_invigilators/);
});

test("invigilation schedule RPC publishes complete atomic schedules", () => {
  const migration = fs.readFileSync(new URL("../supabase/migrations/013_invigilation_schedule_rpc.sql", import.meta.url), "utf8");
  assert.match(migration, /create or replace function public\.create_invigilation_schedule/);
  assert.match(migration, /is_current = false/);
  assert.match(migration, /A teacher cannot supervise more than one position on the same day/);
});

test("examination API protects examinations with allocation or schedule records", () => {
  const route = fs.readFileSync(new URL("../src/app/api/examinations/[id]/route.ts", import.meta.url), "utf8");
  assert.match(route, /export async function DELETE/);
  assert.match(route, /Historical records must be preserved/);
  assert.match(route, /examination_invigilation_schedules/);
});
