import type { RoadmapDay } from "@/lib/types";

function pad2(n: number): string {
  return String(n).padStart(2, "0");
}

function formatGCalDateLocal(date: Date): string {
  return (
    `${date.getFullYear()}${pad2(date.getMonth() + 1)}${pad2(date.getDate())}` +
    `T${pad2(date.getHours())}${pad2(date.getMinutes())}00`
  );
}

function escapeIcsText(text: string): string {
  return text
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/,/g, "\\,")
    .replace(/;/g, "\\;");
}

function buildDayDescription(targetRole: string, day: RoadmapDay): string {
  const lines: string[] = [
    `PathForge Kariyer Yol Haritası — ${targetRole}`,
    `Gün ${day.day_number}: ${day.topic} (${day.estimated_minutes} dk)`,
    "",
  ];
  if (day.tasks && day.tasks.length > 0) {
    lines.push("Günün Görevleri:");
    for (const task of day.tasks) {
      lines.push(`• ${task}`);
    }
    lines.push("");
  }
  if (day.resources && day.resources.length > 0) {
    lines.push("Doğrulanmış Kaynaklar:");
    for (const res of day.resources) {
      lines.push(`• ${res.title}: ${res.url}`);
    }
  }
  return lines.join("\n");
}

function computeDayStartEnd(
  startDateIso: string,
  dayNumber: number,
  startTimeHHMM: string,
  estimatedMinutes: number
): { start: Date; end: Date } {
  const [year, month, day] = startDateIso.split("-").map(Number);
  const [hour, minute] = startTimeHHMM.split(":").map(Number);
  const start = new Date(
    year || new Date().getFullYear(),
    (month || new Date().getMonth() + 1) - 1,
    (day || new Date().getDate()) + Math.max(0, dayNumber - 1),
    Number.isFinite(hour) ? hour : 19,
    Number.isFinite(minute) ? minute : 0,
    0
  );
  const durationMin = Math.max(30, Math.min(480, estimatedMinutes || 60));
  const end = new Date(start.getTime() + durationMin * 60 * 1000);
  return { start, end };
}

export function getTodayIsoLocal(): string {
  const d = new Date();
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function buildGoogleCalendarDayUrl(params: {
  targetRole: string;
  day: RoadmapDay;
  startDateIso?: string;
  startTimeHHMM?: string;
}): string {
  const startDateIso = params.startDateIso || getTodayIsoLocal();
  const startTimeHHMM = params.startTimeHHMM || "19:00";
  const { start, end } = computeDayStartEnd(
    startDateIso,
    params.day.day_number,
    startTimeHHMM,
    params.day.estimated_minutes
  );

  const title = `PathForge ${params.day.day_number}. Gün: ${params.day.topic}`;
  const details = buildDayDescription(params.targetRole, params.day);
  // Google Calendar requires an UNENCODED "/" between start and end timestamps
  const dates = `${formatGCalDateLocal(start)}/${formatGCalDateLocal(end)}`;
  const tz =
    typeof Intl !== "undefined"
      ? Intl.DateTimeFormat().resolvedOptions().timeZone || "Europe/Istanbul"
      : "Europe/Istanbul";

  const paramsList = [
    `action=TEMPLATE`,
    `text=${encodeURIComponent(title)}`,
    `dates=${dates}`,
    `ctz=${encodeURIComponent(tz)}`,
    `details=${encodeURIComponent(details)}`,
  ];
  return `https://calendar.google.com/calendar/render?${paramsList.join("&")}`;
}

export function buildRoadmapIcs(params: {
  planId: string;
  targetRole: string;
  days: RoadmapDay[];
  startDateIso?: string;
  startTimeHHMM?: string;
}): string {
  const startDateIso = params.startDateIso || getTodayIsoLocal();
  const startTimeHHMM = params.startTimeHHMM || "19:00";
  const dtStamp = `${formatGCalDateLocal(new Date())}Z`;

  const lines: string[] = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//PathForge//Kariyer Yol Haritasi//TR",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${escapeIcsText(`PathForge — ${params.targetRole}`)}`,
  ];

  for (const day of params.days) {
    const { start, end } = computeDayStartEnd(
      startDateIso,
      day.day_number,
      startTimeHHMM,
      day.estimated_minutes
    );
    const summary = `PathForge ${day.day_number}. Gün: ${day.topic}`;
    const description = buildDayDescription(params.targetRole, day);

    lines.push(
      "BEGIN:VEVENT",
      `UID:pathforge-${params.planId}-day-${day.day_number}@pathforge.app`,
      `DTSTAMP:${dtStamp}`,
      `DTSTART:${formatGCalDateLocal(start)}`,
      `DTEND:${formatGCalDateLocal(end)}`,
      `SUMMARY:${escapeIcsText(summary)}`,
      `DESCRIPTION:${escapeIcsText(description)}`,
      "BEGIN:VALARM",
      "TRIGGER:-PT15M",
      "ACTION:DISPLAY",
      `DESCRIPTION:${escapeIcsText(`${day.day_number}. Gün çalışması 15 dakika sonra başlıyor.`)}`,
      "END:VALARM",
      "END:VEVENT"
    );
  }

  lines.push("END:VCALENDAR");
  return lines.join("\r\n");
}

export function downloadRoadmapIcs(params: {
  planId: string;
  targetRole: string;
  days: RoadmapDay[];
  startDateIso?: string;
  startTimeHHMM?: string;
}): void {
  const icsContent = buildRoadmapIcs(params);
  const blob = new Blob([icsContent], {
    type: "text/calendar;charset=utf-8",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  const slug = params.targetRole
    .toLowerCase()
    .replace(/[^a-z0-9çğıöşü]+/gi, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 36);
  a.href = url;
  a.download = `pathforge-${slug || "yol-haritasi"}.ics`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const GOOGLE_CALENDAR_IMPORT_URL =
  "https://calendar.google.com/calendar/u/0/r/settings/export";
