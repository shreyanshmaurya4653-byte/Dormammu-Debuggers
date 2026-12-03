import { apiFetch } from './api';
import type { Cabin } from './data';
export type BookingStatus='PENDING'|'CONFIRMED'|'CANCELLED'|'FAILED'|'REFUNDED';
export interface PassengerInput{firstName:string;lastName:string;age?:number;gender?:'Male'|'Female'|'Other';seatId:string}
export interface BookingSummary{id:string;pnr:string;status:BookingStatus;cabinClass:Cabin;totalFare:number;bookedAt:string;[key:string]:unknown}
export const bookingsApi={
 createBooking:(token:string,payload:{flightId:string;cabinClass:Cabin;passengers:PassengerInput[];contactEmail?:string;contactPhone?:string})=>apiFetch<BookingSummary>('/bookings',{method:'POST',token,body:payload}),
 getMyBookings:(token:string)=>apiFetch<BookingSummary[]>('/bookings/my',{token}),
 getBookingByPnr:(token:string,pnr:string)=>apiFetch<BookingSummary>(`/bookings/${encodeURIComponent(pnr)}`,{token}),
 cancelBooking:(token:string,pnr:string,reason?:string)=>apiFetch<BookingSummary>(`/bookings/${encodeURIComponent(pnr)}/cancel`,{method:'POST',token,body:{reason}}),
 checkIn:(token:string,pnr:string)=>apiFetch(`/checkin/${encodeURIComponent(pnr)}`,{method:'POST',token,body:{}}),
 getBoardingPass:(token:string,pnr:string)=>apiFetch(`/checkin/${encodeURIComponent(pnr)}/boarding-pass`,{token}),
 getDisruptionOffers:(token:string)=>apiFetch('/disruption-offers',{token}),
 respondDisruptionOffer:(token:string,id:string,decision:'ACCEPT'|'REJECT')=>apiFetch(`/disruption-offers/${id}/respond`,{method:'POST',token,body:{decision}})
};
