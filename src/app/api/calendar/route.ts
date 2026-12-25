export function GET() {
  const content = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Wed Cap Moment//Demo Invitation//ID", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    "BEGIN:VEVENT", "UID:ivory-garden-demo-20270620@wed-cap-moment.local", "DTSTAMP:20260101T000000Z",
    "DTSTART:20270620T030000Z", "DTEND:20270620T080000Z",
    "SUMMARY:DEMO - Pernikahan Alya dan Raka", "LOCATION:Kebun Raya Bogor\\, Bogor",
    "DESCRIPTION:Contoh jadwal undangan. Bukan acara nyata.", "END:VEVENT", "END:VCALENDAR", "",
  ].join("\r\n");
  return new Response(content, { headers: { "Content-Type": "text/calendar; charset=utf-8", "Content-Disposition": 'attachment; filename="alya-raka-demo.ics"' } });
}
