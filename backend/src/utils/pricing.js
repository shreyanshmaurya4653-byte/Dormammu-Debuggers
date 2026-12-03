// Pure pricing functions — unit-testable without DB/HTTP.
const { TAX_PERCENT } = require('../config');

function calculateFare(baseFare, passengers = 1) {
  const base = baseFare * passengers;
  const taxes = Math.round(base * TAX_PERCENT / 100);
  return { base, taxes, total: base + taxes };
}
function median(nums) {
  if (!nums.length) return 0;
  const s = [...nums].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
}
function priceInsight(fare, allFares) {
  const m = median(allFares);
  if (!m) return 'Typical';
  if (fare < 0.9 * m) return 'Low';
  if (fare > 1.1 * m) return 'High';
  return 'Typical';
}
module.exports = { calculateFare, priceInsight, median };
