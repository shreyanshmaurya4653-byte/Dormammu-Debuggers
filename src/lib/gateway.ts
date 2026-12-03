import { hmacHex } from "./auth";

/**
 * Sandbox payment gateway (Test Mode). Mirrors the shape of a standard-checkout
 * flow: server creates an order -> checkout returns {order_id, payment_id, signature}
 * -> server re-computes HMAC-SHA256(order_id|payment_id) and compares.
 * No real money moves. All transactions remain in sandbox mode.
 */
const KEY_SECRET = "rzp_test_sandbox_key_secret_skybook";
export const KEY_ID = "rzp_test_SkyBookSBX01";

const rand = (n: number) => {
  const c = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";
  let s = "";
  for (let i = 0; i < n; i++) s += c[Math.floor(Math.random() * c.length)];
  return s;
};

export const newOrderId = () => "order_" + rand(14);
export const newPaymentId = () => "pay_" + rand(14);

export const signPayment = (orderId: string, paymentId: string) => hmacHex(KEY_SECRET, `${orderId}|${paymentId}`);

export const verifySignature = (orderId: string, paymentId: string, signature: string) =>
  signPayment(orderId, paymentId) === signature;

export interface PaymentResponse {
  razorpay_order_id: string;
  razorpay_payment_id: string;
  razorpay_signature: string;
}

/** What the gateway returns to the browser once a sandbox payment is authorised. */
export function authorisePayment(orderId: string, opts?: { tamper?: boolean }): PaymentResponse {
  const paymentId = newPaymentId();
  let sig = signPayment(orderId, paymentId);
  if (opts?.tamper) sig = sig.slice(0, -6) + "deadbe";
  return { razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: sig };
}

export const TEST_CARDS = {
  success: "4111 1111 1111 1111",
  successMc: "5104 0600 0000 0008",
  declined: "4000 0000 0000 0002",
  insufficient: "4000 0000 0000 9995",
};
