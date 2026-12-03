// All SkyBook rules in ONE place (twist-ready). Change a rule here, not in routes.
const FEATURES = {
  fare_calendar: true,
  price_insight: true,
  seat_hold: true,
  web_checkin: true,
  loyalty_points: false,
  promo_codes: false,
  group_booking: false,
  dynamic_pricing: false,
  meal_addons: false,
};

const SEAT_HOLD_MINUTES = 10;
const TAX_PERCENT = 12;
const REFUND_PERCENT = 90;
const CHECKIN_OPEN_HOURS = 48;
const CHECKIN_CLOSE_HOURS = 1;
const BUSINESS_ROWS = [1, 3];
const ECONOMY_ROWS = [4, 15];

module.exports = { FEATURES, SEAT_HOLD_MINUTES, TAX_PERCENT, REFUND_PERCENT, CHECKIN_OPEN_HOURS, CHECKIN_CLOSE_HOURS, BUSINESS_ROWS, ECONOMY_ROWS, DEMO_MODE: (process.env.DEMO_MODE || 'true') === 'true' };
