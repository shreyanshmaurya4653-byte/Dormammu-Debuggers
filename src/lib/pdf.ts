import { jsPDF } from "jspdf";
import QRCode from "qrcode";
import type { Booking } from "./server";
import { AIRLINE_MAP, AIRPORT_MAP } from "./data";
import { fmtDateLong, fmtDur, fmtTime } from "./format";

export const qrDataUrl = (text: string, dark = "#0b2638") =>
  QRCode.toDataURL(text, { margin: 1, width: 360, errorCorrectionLevel: "M", color: { dark, light: "#ffffff" } });

export const eticketPayload = (b: Booking) =>
  `SKYBOOK|ETKT|${b.pnr}|${b.flight.flightNo}|${b.flight.date}|${b.flight.from}${b.flight.to}|${b.seats.join(",")}`;

const money = (n: number) => "INR " + Math.round(n).toLocaleString("en-IN");

export async function downloadETicket(b: Booking) {
  const doc = new jsPDF({ unit: "mm", format: "a4" });
  const f = b.flight;
  const al = AIRLINE_MAP.get(f.airline)?.name ?? f.airline;

  doc.setFillColor(11, 38, 56);
  doc.rect(0, 0, 210, 44, "F");
  doc.setFillColor(15, 122, 95);
  doc.rect(0, 44, 210, 2.2, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(24);
  doc.text("SKYBOOK", 14, 20);
  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(170, 195, 209);
  doc.text("ELECTRONIC TICKET  |  SANDBOX / TEST MODE - NOT A REAL TICKET", 14, 28);
  doc.setTextColor(240, 207, 106);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(9);
  doc.text("PNR", 150, 14);
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(26);
  doc.text(b.pnr ?? "------", 150, 26);
  doc.setFontSize(8);
  doc.setTextColor(170, 195, 209);
  doc.text("Status: CONFIRMED", 150, 33);

  // route
  doc.setTextColor(11, 38, 56);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(34);
  doc.text(f.from, 14, 68);
  doc.text(f.to, 196, 68, { align: "right" });
  doc.setFontSize(9);
  doc.setFont("helvetica", "normal");
  doc.setTextColor(79, 125, 152);
  doc.text(AIRPORT_MAP.get(f.from)?.city ?? "", 14, 74);
  doc.text(AIRPORT_MAP.get(f.to)?.city ?? "", 196, 74, { align: "right" });
  doc.setDrawColor(27, 150, 119);
  doc.setLineDashPattern([1.5, 1.5], 0);
  doc.line(52, 63, 158, 63);
  doc.setLineDashPattern([], 0);
  doc.setFontSize(9);
  doc.setTextColor(11, 38, 56);
  doc.text(`${fmtDur(f.duration)}  |  ${f.stops ? `1 stop via ${f.via}` : "Non-stop"}`, 105, 60, { align: "center" });

  const cell = (x: number, y: number, label: string, value: string) => {
    doc.setFontSize(7.5);
    doc.setTextColor(127, 163, 185);
    doc.setFont("helvetica", "bold");
    doc.text(label.toUpperCase(), x, y);
    doc.setFontSize(11);
    doc.setTextColor(11, 38, 56);
    doc.text(value, x, y + 6);
  };
  cell(14, 88, "Flight", `${al} ${f.flightNo}`);
  cell(75, 88, "Date", fmtDateLong(f.dep));
  cell(14, 104, "Departure", `${fmtTime(f.dep)}  ${f.terminal}`);
  cell(75, 104, "Arrival", fmtTime(f.arr));
  cell(130, 104, "Gate (tentative)", f.gate);
  cell(130, 88, "Aircraft", f.aircraft);

  // QR
  const qr = await qrDataUrl(eticketPayload(b));
  doc.addImage(qr, "PNG", 150, 112, 46, 46);
  doc.setFontSize(7);
  doc.setTextColor(127, 163, 185);
  doc.text("Scan at the airport", 173, 161, { align: "center" });

  // passengers
  doc.setFillColor(15, 122, 95);
  doc.rect(14, 116, 128, 8, "F");
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(8);
  doc.setFont("helvetica", "bold");
  doc.text("PASSENGER", 17, 121.2);
  doc.text("AGE", 88, 121.2);
  doc.text("SEAT", 106, 121.2);
  doc.text("CABIN", 122, 121.2);
  let y = 124;
  b.passengers.forEach((p, i) => {
    if (i % 2 === 0) {
      doc.setFillColor(243, 247, 249);
      doc.rect(14, y, 128, 8, "F");
    }
    doc.setTextColor(11, 38, 56);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(9.5);
    doc.text(`${p.firstName} ${p.lastName}`.toUpperCase(), 17, y + 5.4);
    doc.text(String(p.age), 88, y + 5.4);
    doc.setFont("helvetica", "bold");
    doc.text(p.seat, 106, y + 5.4);
    doc.setFont("helvetica", "normal");
    doc.text(b.fare.lines.find((l) => l.seat === p.seat)?.cabin === "BUSINESS" ? "Business" : "Economy", 122, y + 5.4);
    y += 8;
  });

  // fare
  y = Math.max(y + 12, 172);
  doc.setFont("helvetica", "bold");
  doc.setFontSize(10);
  doc.setTextColor(11, 38, 56);
  doc.text("FARE SUMMARY", 14, y);
  doc.setFont("helvetica", "normal");
  doc.setFontSize(9.5);
  const rows: [string, string][] = [
    ["Base fare", money(b.fare.base)],
    ["Taxes & GST (12%)", money(b.fare.gst)],
    ["Airport & user development fee", money(b.fare.fees)],
    ["Seat selection fees", money(b.fare.seatFees)],
  ];
  rows.forEach(([l, v], i) => {
    doc.text(l, 14, y + 8 + i * 6);
    doc.text(v, 100, y + 8 + i * 6, { align: "right" });
  });
  doc.setDrawColor(207, 222, 231);
  doc.line(14, y + 8 + 4 * 6 - 2, 100, y + 8 + 4 * 6 - 2);
  doc.setFont("helvetica", "bold");
  doc.text("TOTAL PAID", 14, y + 8 + 4 * 6 + 5);
  doc.text(money(b.fare.total), 100, y + 8 + 4 * 6 + 5, { align: "right" });

  doc.setFont("helvetica", "normal");
  doc.setFontSize(8);
  doc.setTextColor(79, 125, 152);
  doc.text(`Payment: ${b.payment?.method ?? "Sandbox"}  |  Order ${b.payment?.orderId ?? ""}  |  Payment ${b.payment?.paymentId ?? ""}`, 14, y + 46);
  doc.text("Payment signature verified server-side before this ticket was issued.", 14, y + 51);

  doc.setFillColor(11, 38, 56);
  doc.rect(0, 284, 210, 13, "F");
  doc.setTextColor(170, 195, 209);
  doc.setFontSize(7.5);
  doc.text("SkyBook - Dormammu Debuggers - WEB-M3. All airlines, fares and bookings are simulated. No real money was collected.", 105, 291, { align: "center" });

  doc.save(`SkyBook-ETicket-${b.pnr}.pdf`);
}

export async function downloadBoardingPass(b: Booking) {
  const passes = b.boardingPasses ?? [];
  if (!passes.length) return;
  const f = b.flight;
  const doc = new jsPDF({ unit: "mm", format: [210, 84], orientation: "landscape" });
  for (let i = 0; i < passes.length; i++) {
    if (i > 0) doc.addPage([210, 84], "landscape");
    const p = passes[i];
    doc.setFillColor(11, 38, 56);
    doc.rect(0, 0, 210, 84, "F");
    doc.setFillColor(15, 122, 95);
    doc.rect(0, 0, 210, 14, "F");
    doc.setTextColor(255, 255, 255);
    doc.setFont("helvetica", "bold");
    doc.setFontSize(14);
    doc.text("SKYBOOK  BOARDING PASS", 10, 9.5);
    doc.setFontSize(9);
    doc.text(`${AIRLINE_MAP.get(f.airline)?.name ?? ""}  ${f.flightNo}`, 200, 9.5, { align: "right" });

    doc.setFontSize(8);
    doc.setTextColor(127, 163, 185);
    doc.text("PASSENGER", 10, 24);
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(13);
    doc.text(p.passenger, 10, 31);

    doc.setFontSize(36);
    doc.text(f.from, 10, 52);
    doc.text(f.to, 90, 52, { align: "right" });
    doc.setFontSize(9);
    doc.setTextColor(170, 195, 209);
    doc.text(AIRPORT_MAP.get(f.from)?.city ?? "", 10, 58);
    doc.text(AIRPORT_MAP.get(f.to)?.city ?? "", 90, 58, { align: "right" });
    doc.setDrawColor(111, 202, 174);
    doc.setLineDashPattern([1.5, 1.5], 0);
    doc.line(36, 46, 64, 46);
    doc.setLineDashPattern([], 0);

    const cell = (x: number, label: string, value: string, gold = false) => {
      doc.setFontSize(7);
      doc.setTextColor(127, 163, 185);
      doc.setFont("helvetica", "bold");
      doc.text(label, x, 68);
      doc.setFontSize(13);
      doc.setTextColor(gold ? 240 : 255, gold ? 207 : 255, gold ? 106 : 255);
      doc.text(value, x, 75);
    };
    cell(10, "DATE", new Date(f.dep).toLocaleDateString("en-IN", { day: "2-digit", month: "short" }).toUpperCase());
    cell(34, "DEPARTS", fmtTime(f.dep));
    cell(58, "BOARDING", fmtTime(p.boardingTime));
    cell(84, "GATE", p.gate, true);
    cell(104, "SEAT", p.seat, true);
    cell(124, "ZONE", p.zone);

    const qr = await qrDataUrl(p.qr, "#000000");
    doc.setFillColor(255, 255, 255);
    doc.roundedRect(150, 20, 50, 50, 3, 3, "F");
    doc.addImage(qr, "PNG", 152, 22, 46, 46);
    doc.setFontSize(7);
    doc.setTextColor(170, 195, 209);
    doc.text(`PNR ${b.pnr}   SEQ ${String(p.seq).padStart(3, "0")}`, 175, 76, { align: "center" });
    doc.setDrawColor(100, 130, 150);
    doc.setLineDashPattern([1, 1.5], 0);
    doc.line(140, 16, 140, 84);
    doc.setLineDashPattern([], 0);
  }
  doc.save(`SkyBook-BoardingPass-${b.pnr}.pdf`);
}
