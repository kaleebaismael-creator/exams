"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Search } from "lucide-react";

export type AllocationLocationRecord = {
  allocationId: string;
  studentName: string;
  studentId: string;
  className: string;
  roomName: string;
  allocationDisplayId: string;
  allocationVersion: number;
  isCurrent: boolean;
  examinationName: string;
  examinationDisplayId: string;
  academicYear: string;
  term: string;
};

export function AllocationLocationSearch({
  locations,
}: {
  locations: AllocationLocationRecord[];
}) {
  const [query, setQuery] = useState("");
  const normalizedQuery = query.trim().toLowerCase();

  const matches = useMemo(() => {
    if (!normalizedQuery) return [];
    return locations
      .filter((location) =>
        `${location.studentName} ${location.studentId}`.toLowerCase().includes(normalizedQuery)
      )
      .sort((a, b) =>
        Number(b.isCurrent) - Number(a.isCurrent)
        || a.academicYear.localeCompare(b.academicYear)
        || b.allocationVersion - a.allocationVersion
      );
  }, [locations, normalizedQuery]);

  return (
    <section className="mt-6 rounded-lg border border-[#dde5ed] bg-white p-5">
      <label htmlFor="allocation-student-search" className="block">
        <span className="font-bold text-[#102a43]">Find a student&apos;s allocation</span>
        <span className="mt-1 block text-sm text-[#627d98]">
          Search by student name or student ID to see assigned rooms across allocation versions.
        </span>
        <span className="mt-3 flex items-center rounded-md border border-[#cbd5e1] bg-white px-3 focus-within:border-[#486581] focus-within:ring-1 focus-within:ring-[#486581]">
          <Search className="mr-2 h-4 w-4 text-[#829ab1]" />
          <input
            id="allocation-student-search"
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            className="h-10 w-full bg-transparent text-sm outline-none"
            placeholder="Search name or student ID..."
            autoComplete="off"
          />
        </span>
      </label>

      {normalizedQuery && (
        <div className="mt-4">
          <p className="text-sm text-[#627d98]">
            {matches.length} {matches.length === 1 ? "allocation match" : "allocation matches"}
          </p>
          {matches.length ? (
            <div className="mt-3 overflow-hidden rounded-md border border-[#dde5ed]">
              {matches.map((location) => (
                <Link
                  key={`${location.allocationId}-${location.studentId}-${location.studentName}`}
                  href={`/allocations/${location.allocationId}`}
                  className="block border-b border-[#edf2f7] px-4 py-3 last:border-0 hover:bg-[#f8fafc]"
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <p className="font-bold text-[#243b53]">{location.studentName}</p>
                      <p className="mt-1 font-mono text-xs text-[#627d98]">{location.studentId || "Awaiting ID"}</p>
                      <p className="mt-1 text-sm text-[#486581]">
                        {location.className || "Class unavailable"} · Room <strong>{location.roomName}</strong>
                      </p>
                    </div>
                    <div className="text-right">
                      {location.isCurrent && (
                        <span className="block rounded-full bg-[#e8f4ed] px-2.5 py-1 text-xs font-semibold text-[#277a50]">
                          Current
                        </span>
                      )}
                      <p className="mt-1 text-xs text-[#829ab1]">
                        {location.allocationDisplayId} · V{location.allocationVersion}
                      </p>
                    </div>
                  </div>
                  <p className="mt-2 text-xs text-[#829ab1]">
                    {location.examinationName} ({location.examinationDisplayId}) · {location.academicYear} · {location.term}
                  </p>
                </Link>
              ))}
            </div>
          ) : (
            <p className="mt-3 rounded-md border border-dashed border-[#cbd5e1] p-5 text-center text-sm text-[#829ab1]">
              No allocated student matches “{query.trim()}”.
            </p>
          )}
        </div>
      )}
    </section>
  );
}
