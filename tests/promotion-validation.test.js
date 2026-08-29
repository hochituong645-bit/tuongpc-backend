const test = require('node:test');
const assert = require('node:assert/strict');
const { validatePromotionPayload } = require('../src/utils/promotionValidation');

test('voucher code must be unique across promotions', () => {
  const result = validatePromotionPayload({
    ma_code: 'SAVE20',
    san_pham_id: 'p-1',
    ngay_bat_dau: '2026-08-10T09:00',
    ngay_ket_thuc: '2026-08-20T09:00',
    gioi_han_voucher: 50,
    existingPromotions: [{ id: 'old-1', ma_code: 'save20', san_pham_id: 'p-1', gioi_han_voucher: 100 }],
  });

  assert.equal(result.valid, false);
  assert.match(result.message, /trùng/i);
});

test('total voucher cap per product cannot exceed 500', () => {
  const result = validatePromotionPayload({
    ma_code: 'SAVE30',
    san_pham_id: 'p-2',
    ngay_bat_dau: '2026-08-10T09:00',
    ngay_ket_thuc: '2026-08-20T09:00',
    gioi_han_voucher: 300,
    existingPromotions: [
      { id: 'old-2', ma_code: 'SAVE10', san_pham_id: 'p-2', gioi_han_voucher: 250 },
      { id: 'old-3', ma_code: 'SAVE20', san_pham_id: 'p-2', gioi_han_voucher: 100 },
    ],
  });

  assert.equal(result.valid, false);
  assert.match(result.message, /500/i);
});

test('valid voucher payload passes validation', () => {
  const result = validatePromotionPayload({
    ma_code: 'SAVE40',
    san_pham_id: 'p-3',
    ngay_bat_dau: '2026-08-10T09:00',
    ngay_ket_thuc: '2026-08-20T09:00',
    gioi_han_voucher: 50,
    existingPromotions: [{ id: 'old-4', ma_code: 'SAVE99', san_pham_id: 'p-3', gioi_han_voucher: 150 }],
  });

  assert.equal(result.valid, true);
});
