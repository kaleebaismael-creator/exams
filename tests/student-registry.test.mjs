import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";

test("student registry migration contains the required unique class combinations", () => {
  const sql = fs.readFileSync(new URL("../supabase/migrations/003_student_registry.sql", import.meta.url), "utf8");
  for (const name of ["1A", "1B", "1C", "1D", "2A", "2B", "3A", "3B", "ARH", "MS1", "MS2", "PCB", "PCM", "MPC", "MPG", "MCB", "MEG", "HGL", "HLP"]) {
    assert.match(sql, new RegExp(`\\('${name}'`));
  }
});

test("student registry migration prevents multiple active enrolments", () => {
  const sql = fs.readFileSync(new URL("../supabase/migrations/003_student_registry.sql", import.meta.url), "utf8");
  assert.match(sql, /student_enrolments_one_active_idx/);
  assert.match(sql, /where status = 'active'/);
});

test("initial seed migration uses source keys instead of permanent IDs", () => {
  const sql = fs.readFileSync(new URL("../supabase/migrations/006_initial_student_seed.sql", import.meta.url), "utf8");
  assert.match(sql, /source_key text/);
  assert.match(sql, /students_source_key_uidx/);
  assert.match(sql, /'active',\s*true,/);
  assert.match(sql, /seed_initial_students/);
});

test("supplied initial seed contains 639 records", () => {
  const csv = fs.readFileSync(new URL("../data/Nyamata_HS_Initial_Student_Seed_2026-2027.csv", import.meta.url), "utf8");
  const lines = csv.replace(/^\uFEFF/, "").split(/\r?\n/).filter((line) => line.trim());
  assert.equal(lines.length - 1, 639);
});
