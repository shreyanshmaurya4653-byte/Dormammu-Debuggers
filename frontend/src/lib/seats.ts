import { apiFetch } from "./api";
import type { Cabin } from "./data";

export type SeatStatus = "AVAILABLE" | "LOCKED" | "BOOKED" | "BLOCKED";

export interface SeatItem {
  id: string;
  seatNumber: string;
  cabinClass: Cabin;
  status: SeatStatus;
  price: number | null;
  isLocked: boolean;
  lockedUntil: string | null;
}

export interface FlightSeatsResponse {
  flightId: string;
  flightNumber: string;
  totalSeats: number;
  availableSeats: number;
  cabins: {
    FIRST: SeatItem[];
    BUSINESS: SeatItem[];
    PREMIUM_ECONOMY: SeatItem[];
    ECONOMY: SeatItem[];
  };
}

export const seatsApi = {
  getFlightSeats(flightId: string) {
    return apiFetch<FlightSeatsResponse>(
      `/flights/${encodeURIComponent(flightId)}/seats`
    );
  },
  lockSeat(token: string, seatId: string) {
    return apiFetch<{ seat: SeatItem }>("/seats/lock", {
      method: "POST",
      token,
      body: { seatId },
    });
  },
  releaseSeat(token: string, seatId: string) {
    return apiFetch<{ seat: SeatItem }>("/seats/release", {
      method: "POST",
      token,
      body: { seatId },
    });
  },
};
