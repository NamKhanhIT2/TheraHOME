// What a gift voucher takes off an order (src/lib/vouchers.ts). The database
// function voucher_discount() in 202612102330_gift_vouchers.sql applies the
// same rule to the money; these are the cases the two must agree on.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadModule } = require('./call-test-helpers.cjs');

const { voucherDiscount, parseVoucher, rejectionReason, normaliseVoucherCode } = loadModule('src/lib/vouchers.ts', {});

const amount = (value) => ({ code: 'TET50', market: 'VN', discountType: 'amount', discountValue: value, maxDiscount: null, expiresAt: '2027-01-01T00:00:00Z' });
const percent = (value, max = null) => ({ ...amount(0), discountType: 'percent', discountValue: value, maxDiscount: max });

test('an amount voucher takes its amount off', () => {
  assert.equal(voucherDiscount(amount(50000), 890000, 'VN'), 50000);
  // On a Quà Tết order too: the voucher does not care what is in the order.
  assert.equal(voucherDiscount(amount(50000), 790000, 'VN'), 50000);
});

test('a voucher never takes off more than the order costs', () => {
  assert.equal(voucherDiscount(amount(1000000), 845000, 'VN'), 845000);
  assert.equal(voucherDiscount(amount(50000), 0, 'VN'), 0);
});

test('a percentage voucher is capped and rounded to whole đồng', () => {
  assert.equal(voucherDiscount(percent(10), 1245000, 'VN'), 124500);
  assert.equal(voucherDiscount(percent(10, 100000), 1245000, 'VN'), 100000);
  assert.equal(voucherDiscount(percent(7), 845000, 'VN'), 59150);
  assert.equal(voucherDiscount(percent(3), 845333, 'VN'), 25360);
});

test('outside VN a voucher keeps cents', () => {
  assert.equal(voucherDiscount({ ...percent(15), market: 'US' }, 99.99, 'US'), 15);
  assert.equal(voucherDiscount({ ...percent(12.5), market: 'US' }, 120, 'US'), 15);
});

test('what the server returns is read strictly', () => {
  const row = { code: 'TET50', market: 'VN', discount_type: 'percent', discount_value: '10', max_discount: '100000', expires_at: '2027-01-01T00:00:00Z' };
  assert.deepEqual({ ...parseVoucher(row) }, {
    campaignId: null, code: 'TET50', market: 'VN', discountType: 'percent', discountValue: 10, maxDiscount: 100000, expiresAt: '2027-01-01T00:00:00Z',
  });
  // my_vouchers() names the round, so a voucher notification can find it.
  assert.equal(parseVoucher({ ...row, campaign_id: 'c-1' }).campaignId, 'c-1');
  assert.equal(parseVoucher({ ...row, discount_type: 'free' }), null);
  assert.equal(parseVoucher({ ...row, discount_value: 0 }), null);
  assert.equal(parseVoucher({ ...row, market: 'JP' }), null);
  assert.equal(parseVoucher({ ...row, max_discount: null }).maxDiscount, null);
});

test('an unknown refusal reads as a failed check, never as a valid code', () => {
  assert.equal(rejectionReason('expired'), 'expired');
  assert.equal(rejectionReason('something_new'), 'failed');
  assert.equal(rejectionReason(undefined), 'failed');
});

test('a typed code is upper-cased and loses its spaces', () => {
  assert.equal(normaliseVoucherCode(' tet 50 '), 'TET50');
});
