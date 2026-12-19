import fs from "node:fs";
import path from "node:path";

const csvPath = path.resolve("data/Nyamata_HS_Initial_Student_Seed_2026-2027.csv");

function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = "";
  let quoted = false;

  for (let index = 0; index < text.length; index += 1) {
    const char = text[index];
    if (char === '"') {
      if (quoted && text[index + 1] === '"') {
        field += '"';
        index += 1;
      } else {
        quoted = !quoted;
      }
    } else if (char === "," && !quoted) {
      row.push(field);
      field = "";
    } else if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && text[index + 1] === "\n") index += 1;
      row.push(field);
      if (row.some((value) => value !== "")) rows.push(row);
      row = [];
      field = "";
    } else {
      field += char;
    }
  }

  if (field !== "" || row.length) {
    row.push(field);
    rows.push(row);
  }
  return rows;
}

function groupMapping(seniorLevel, classGroup) {
  const mapping = {
    S1: "SENIOR 1",
    S2: "SENIOR 2",
    S3: "SENIOR 3",
    S4: "SENIOR 4",
    S5: "SENIOR 5",
    S6: "SENIOR 6",
  };
  const senior = mapping[seniorLevel];
  if (!senior) return null;
  const prefix = seniorLevel;
  if (!classGroup.startsWith(prefix)) return null;
  let className;
  if (seniorLevel === "S1" || seniorLevel === "S2" || seniorLevel === "S3") {
    className = seniorLevel.slice(1) + classGroup.slice(seniorLevel.length).trim();
  } else {
    className = classGroup.slice(seniorLevel.length).trim();
  }
  return { seniorLevel: senior, className };
}

if (!fs.existsSync(csvPath)) {
  console.error(`Seed CSV not found: ${csvPath}`);
  process.exit(1);
}

const parsed = parseCsv(fs.readFileSync(csvPath, "utf8").replace(/^\uFEFF/, ""));
const headers = parsed.shift();
const data = parsed.map((values) => Object.fromEntries(headers.map((header, index) => [header.trim(), (values[index] ?? "").trim()])));

const sourceKeys = new Set();
const duplicateSourceKeys = [];
const missingFields = [];
const invalidGroups = [];
const byGroup = new Map();
const payload = [];

for (const [index, row] of data.entries()) {
  const sourceKey = row.source_key;
  if (!sourceKey) missingFields.push({ row: index + 2, field: "source_key" });
  else if (sourceKeys.has(sourceKey)) duplicateSourceKeys.push(sourceKey);
  else sourceKeys.add(sourceKey);

  if (!row.first_name) missingFields.push({ row: index + 2, field: "first_name" });
  if (!row.last_name) missingFields.push({ row: index + 2, field: "last_name" });
  if (!row.senior_level) missingFields.push({ row: index + 2, field: "senior_level" });
  if (!row.class_group) missingFields.push({ row: index + 2, field: "class_group" });

  const mapping = groupMapping(row.senior_level, row.class_group);
  if (!mapping) {
    invalidGroups.push(`${row.senior_level}/${row.class_group}`);
  } else {
    const key = `${mapping.seniorLevel} · ${mapping.className}`;
    byGroup.set(key, (byGroup.get(key) ?? 0) + 1);
    payload.push({
      source_key: sourceKey,
      first_name: row.first_name,
      last_name: row.last_name,
      senior_level: mapping.seniorLevel,
      class_name: mapping.className,
      source_serial_number: row.source_serial_number,
    });
  }
}

const preview = {
  totalRecords: data.length,
  classGroups: byGroup.size,
  studentsByGroup: Object.fromEntries([...byGroup.entries()].sort()),
  missingFields,
  duplicateSourceKeys,
  invalidGroups,
  awaitingPermanentIds: payload.filter((row) => row.source_key).length,
};

console.log(JSON.stringify(preview, null, 2));

const payloadArg = process.argv.find((argument) => argument.startsWith("--write-payload="));
if (payloadArg) {
  const outputPath = path.resolve(payloadArg.split("=", 2)[1]);
  fs.mkdirSync(path.dirname(outputPath), { recursive: true });
  fs.writeFileSync(outputPath, JSON.stringify(payload, null, 2), "utf8");
  console.log(`Payload written to ${outputPath}`);
}

if (process.argv.includes("--commit")) {
  const url = process.env.SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secretKey) {
    console.error("Commit requires SUPABASE_URL and SUPABASE_SECRET_KEY.");
    process.exit(2);
  }
  if (missingFields.length || duplicateSourceKeys.length || invalidGroups.length) {
    console.error("Refusing to commit: validation errors exist.");
    process.exit(3);
  }

  const { createClient } = await import("@supabase/supabase-js");
  const supabase = createClient(url, secretKey, { auth: { persistSession: false } });
  const { data: result, error } = await supabase.rpc("seed_initial_students", { p_payload: payload });
  if (error) {
    console.error(error.message);
    process.exit(4);
  }
  console.log(JSON.stringify({ commitResult: result }, null, 2));
}
