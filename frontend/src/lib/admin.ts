import { apiFetch } from "./api";
export interface AdminStats { confirmedBookings: number; totalFlights: number; revenue: number; popularFlights: { flightId: string; bookings: number; flight?: { flightNumber: string; route?: { originAirport: { code: string }; destinationAirport: { code: string } } } | null }[] }
export interface AdminBooking { id: string; pnr: string; status: string; totalFare: number; bookedAt: string; user?: { email: string; fullName: string }; flight?: { flightNumber: string; departureTime: string; airline?: { name: string }; route?: { originAirport: { code: string }; destinationAirport: { code: string } } }; passengers?: { firstName: string; lastName: string }[]; payments?: { status: string; amount: number }[]; refunds?: { status: string; amount: number }[] }
export const adminApi = {
 stats: (token: string) => apiFetch<AdminStats>("/admin/stats", { token }),
 bookings: (token: string) => apiFetch<AdminBooking[]>("/admin/bookings", { token }),
};
