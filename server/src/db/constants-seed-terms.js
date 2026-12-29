// Kept separate to avoid circular require between migrate.js and seed.js
const DEFAULT_TERMS = [
  '1. 50% advance payment is required to confirm the booking; balance before final delivery.',
  '2. Prices and offers are valid only until the validity date mentioned.',
  '3. Delivery timelines will be confirmed at the time of order confirmation.',
  '4. Up to 2 minor revisions are included; additional revisions may incur extra charges.',
  '5. GST / applicable taxes extra unless mentioned otherwise.',
].join('\n');

module.exports = { DEFAULT_TERMS };
