import { apiFetch } from "./api";
import type { Cabin } from "./data";

export interface AirportItem {
  id: string;
  code: string;
  name: string;
  city: string;
  country: string;
}

export interface AirlineItem {
  id: string;
  code: string;
  name: string;
  logoUrl?: string | null;
}

export interface FlightSearchItem {
  id: string;
  flightNumber: string;
  airline: AirlineItem;
  originAirport: AirportItem;
  destinationAirport: AirportItem;
  departureTime: string;
  arrivalTime: string;
  durationMinutes: number;
  stops: number;
  status: string;
  cabinClass: Cabin;
  fare: number;
  taxes: number;
  totalFarePerPassenger: number;
  totalFare: number;
  availableSeats: number;
  totalSeats: number;
}

export interface FlightSearchResponse {
  origin: AirportItem;
  destination: AirportItem;
  date: string;
  passengers: number;
  cabinClass: Cabin;
  count: number;
  flights: FlightSearchItem[];
}

export interface FlightDetailResponse {
  id: string;
  flightNumber: string;
  airline: AirlineItem;
  originAirport: AirportItem;
  destinationAirport: AirportItem;
  departureTime: string;
  arrivalTime: string;
  durationMinutes: number;
  stops: number;
  status: string;
  fares: {
    baseFare: number;
    taxes: number;
    ECONOMY: number;
    PREMIUM_ECONOMY: number;
    BUSINESS: number;
    FIRST: number;
  };
  availableSeats: number;
  totalSeats: number;
}

export interface AdminFlightItem {
  id: string;
  flightNumber: string;
  airlineId: string;
  routeId: string;
  departureTime: string;
  arrivalTime: string;
  baseFare: string | number;
  taxes: string | number;
  economyFare?: string | number | null;
  businessFare?: string | number | null;
  stops: number;
  status: string;
  totalSeats: number;
  availableSeats: number;
  airline: AirlineItem;
  route: {
    id: string;
    originAirport: AirportItem;
    destinationAirport: AirportItem;
  };
}

export const flightsApi = {
  listAirports() {
    return apiFetch<AirportItem[]>("/airports");
  },
  searchAirports(q: string) {
    const query = encodeURIComponent(q.trim());
    return apiFetch<AirportItem[]>(`/airports/search?q=${query}`);
  },
  searchFlights(params: {
    origin: string;
    destination: string;
    date: string;
    passengers: number;
    cabinClass: Cabin;
  }) {
    const qs = new URLSearchParams({
      origin: params.origin,
      destination: params.destination,
      date: params.date,
      passengers: String(params.passengers),
      cabinClass: params.cabinClass,
    });
    return apiFetch<FlightSearchResponse>(`/flights/search?${qs.toString()}`);
  },
  getFlight(id: string) {
    return apiFetch<FlightDetailResponse>(`/flights/${encodeURIComponent(id)}`);
  },
  adminListFlights(token: string) {
    return apiFetch<AdminFlightItem[]>("/admin/flights", { token });
  },
  adminCreateFlight(
    token: string,
    payload: {
      flightNumber: string;
      airlineId: string;
      routeId: string;
      departureTime: string;
      arrivalTime: string;
      baseFare: number;
      taxes?: number;
      economyFare?: number;
      businessFare?: number;
      stops?: number;
      totalSeats?: number;
    }
  ) {
    return apiFetch<AdminFlightItem>("/admin/flights", {
      method: "POST",
      token,
      body: payload,
    });
  },
  adminCancelFlight(token: string, id: string) {
    return apiFetch<AdminFlightItem>(
      `/admin/flights/${encodeURIComponent(id)}/cancel`,
      {
        method: "PATCH",
        token,
      }
    );
  },
};
