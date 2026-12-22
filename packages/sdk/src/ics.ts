export interface Reminder {
  /** Unix seconds of the deadline. */
  deadline: number;
  title: string;
  description: string;
  url?: string;
}

const stamp = (unix: number) =>
  new Date(unix * 1000).toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");

/** Escape text per RFC 5545. */
const esc = (s: string) => s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

/** Fold lines longer than 75 octets, per RFC 5545. */
function fold(line: string): string {
  const out: string[] = [];
  let rest = line;
  while (rest.length > 74) {
    out.push(rest.slice(0, 74));
    rest = " " + rest.slice(74);
  }
  out.push(rest);
  return out.join("\r\n");
}

/**
 * A calendar file with one event per deadline. Each event lasts the hour
 * before the deadline and has alarms one day and one hour before.
 */
export function buildIcs(uidPrefix: string, reminders: Reminder[], now = Math.floor(Date.now() / 1000)): string {
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//CircleSave//Reminders//EN", "CALSCALE:GREGORIAN"];
  for (const [i, r] of reminders.entries()) {
    lines.push(
      "BEGIN:VEVENT",
      `UID:${uidPrefix}-${i}@circlesave`,
      `DTSTAMP:${stamp(now)}`,
      `DTSTART:${stamp(r.deadline - 3600)}`,
      `DTEND:${stamp(r.deadline)}`,
      `SUMMARY:${esc(r.title)}`,
      `DESCRIPTION:${esc(r.description)}`,
      ...(r.url ? [`URL:${r.url}`] : []),
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `DESCRIPTION:${esc(r.title)}`,
      "TRIGGER:-P1D",
      "END:VALARM",
      "BEGIN:VALARM",
      "ACTION:DISPLAY",
      `DESCRIPTION:${esc(r.title)}`,
      "TRIGGER:-PT1H",
      "END:VALARM",
      "END:VEVENT",
    );
  }
  lines.push("END:VCALENDAR");
  return lines.map(fold).join("\r\n") + "\r\n";
}
