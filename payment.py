"""Payment gateway interface. Swap gateway by config PAYMENT_GATEWAY.

SimulatedGateway works offline. Test cards:
  4111 1111 1111 1111 -> success
  4000 0000 0000 0002 -> decline
RazorpayGateway is a stub with the same interface (plug real test keys
from .env). PS allows a simulated page if gateway unavailable on the day.
"""
import hashlib, hmac, secrets


class SimulatedGateway:
    def __init__(self, secret):
        self.secret = secret

    def create_order(self, amount):
        return "order_" + secrets.token_hex(8)

    def make_payment_id(self):
        return "pay_" + secrets.token_hex(8)

    def sign(self, order_id, payment_id):
        msg = f"{order_id}|{payment_id}".encode()
        return hmac.new(self.secret.encode(), msg, hashlib.sha256).hexdigest()

    def verify(self, order_id, payment_id, signature):
        return hmac.compare_digest(self.sign(order_id, payment_id), signature or "")

    def charge_card(self, card_number):
        digits = "".join(c for c in (card_number or "") if c.isdigit())
        if digits == "4111111111111111":
            return True, "Payment successful (test mode)"
        if digits == "4000000000000002":
            return False, "Card declined (test decline card)"
        return False, "Invalid test card. Use 4111 1111 1111 1111 for success."


class RazorpayGateway(SimulatedGateway):
    """Stub — replace charge_card/create_order with Razorpay test API calls."""
    pass


def get_gateway(name, secret):
    return RazorpayGateway(secret) if name == "razorpay" else SimulatedGateway(secret)
