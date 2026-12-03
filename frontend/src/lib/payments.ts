import {apiFetch} from './api';
export interface RazorpayOrderResponse{orderId:string;amount:number;currency:string;keyId:string}
export interface RazorpayVerifyPayload{bookingId:string;razorpayOrderId:string;razorpayPaymentId:string;razorpaySignature:string}
export const paymentsApi={createOrder:(token:string,bookingId:string)=>apiFetch<RazorpayOrderResponse>('/payments/create-order',{method:'POST',token,body:{bookingId}}),verifyPayment:(token:string,payload:RazorpayVerifyPayload)=>apiFetch<{verified:boolean;booking:unknown}>('/payments/verify',{method:'POST',token,body:payload})};
