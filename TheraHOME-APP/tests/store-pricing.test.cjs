// The two prices of the in-app store (src/lib/storePricing.ts, owner
// 2026-12-10): customers who have activated a device pay the member price,
// customers who have not pay the item's non-member price. The numbers are
// the owner's: TheraNECK+ and the combo, in the catalog and in Quà Tết.
const test = require('node:test');
const assert = require('node:assert/strict');
const { loadModule } = require('./call-test-helpers.cjs');

const { itemPrice } = loadModule('src/lib/storePricing.ts', {}, { Intl });

const NECK = { priceText: '1.690.000đ', discountPercent: 50, nonMemberPrice: 890000 };
const COMBO = { priceText: '2.490.000đ', discountPercent: 50, nonMemberPrice: 1390000 };
const NECK_TET = { ...NECK, salePrice: 790000, saleLabel: 'Quà Tết', nonMemberPrice: 845000 };
const COMBO_TET = { ...COMBO, salePrice: 1190000, saleLabel: 'Quà Tết', nonMemberPrice: 1245000 };

test('members keep today\'s prices', () => {
  assert.equal(itemPrice(NECK, 'VN', true).discounted, 845000);
  assert.equal(itemPrice(COMBO, 'VN', true).discounted, 1245000);
  assert.equal(itemPrice(NECK_TET, 'VN', true).discounted, 790000);
  assert.equal(itemPrice(COMBO_TET, 'VN', true).discounted, 1190000);
  for (const item of [NECK, COMBO, NECK_TET, COMBO_TET]) {
    const price = itemPrice(item, 'VN', true);
    assert.equal(price.tier, 'member');
    assert.equal(price.memberPrice, null);
  }
});

test('customers who have not activated pay the non-member prices', () => {
  assert.equal(itemPrice(NECK, 'VN', false).discounted, 890000);
  assert.equal(itemPrice(COMBO, 'VN', false).discounted, 1390000);
  assert.equal(itemPrice(NECK_TET, 'VN', false).discounted, 845000);
  assert.equal(itemPrice(COMBO_TET, 'VN', false).discounted, 1245000);
});

test('a guest price says what members pay and keeps the campaign label', () => {
  const neck = itemPrice(NECK, 'VN', false);
  assert.equal(neck.tier, 'guest');
  assert.equal(neck.memberPrice, 845000);
  assert.equal(neck.campaignLabel, null);
  assert.equal(neck.saving, 800000);
  assert.equal(neck.percent, 47);

  const tet = itemPrice(COMBO_TET, 'VN', false);
  assert.equal(tet.tier, 'guest');
  assert.equal(tet.memberPrice, 1190000);
  assert.equal(tet.campaignLabel, 'Quà Tết');
});

test('an item with no non-member price costs everyone the member price', () => {
  const pillow = { priceText: '720.000đ', discountPercent: 30, nonMemberPrice: null };
  const guest = itemPrice(pillow, 'VN', false);
  assert.equal(guest.discounted, 504000);
  assert.equal(guest.tier, 'member');
  assert.equal(guest.percent, 30);
});

test('a non-member price that is not a real price is ignored, never charged', () => {
  for (const nonMemberPrice of [0, -5, NaN, 1690001]) {
    assert.equal(itemPrice({ ...NECK, nonMemberPrice }, 'VN', false).discounted, 845000, String(nonMemberPrice));
  }
  // A campaign guest price must be strictly below the list price, as the
  // campaign price itself must be (place-app-order refuses otherwise).
  assert.equal(itemPrice({ ...NECK_TET, nonMemberPrice: 1690000 }, 'VN', false).discounted, 790000);
});

test('a campaign without its own non-member price is the campaign price for everyone', () => {
  const tet = { ...NECK_TET, nonMemberPrice: null };
  assert.equal(itemPrice(tet, 'VN', false).discounted, 790000);
  assert.equal(itemPrice(tet, 'VN', false).tier, 'member');
});
