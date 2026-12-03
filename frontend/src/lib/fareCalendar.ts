import {apiFetch} from './api';
export interface FareDay{date:string;price:number;availableSeats:number}
export const fareCalendarApi={get:(origin:string,destination:string,from?:string,cabin?:string)=>apiFetch<FareDay[]>(`/fare-calendar?origin=${encodeURIComponent(origin)}&destination=${encodeURIComponent(destination)}${from?`&from=${encodeURIComponent(from)}`:''}${cabin?`&cabin=${encodeURIComponent(cabin)}`:''}`)};
