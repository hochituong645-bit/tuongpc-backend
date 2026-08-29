const normalizeCode = (value = '') => String(value).trim().toUpperCase();

function validatePromotionPayload({
  ma_code,
  san_pham_id,
  gioi_han_voucher = 500,
  existingPromotions = [],
  ngay_bat_dau,
  ngay_ket_thuc,
  id,
}) {
  const code = normalizeCode(ma_code);
  if (!code) {
    return { valid: false, message: 'Mã voucher là bắt buộc.' };
  }

  if (!ngay_bat_dau || !ngay_ket_thuc) {
    return { valid: false, message: 'Ngày bắt đầu và ngày kết thúc là bắt buộc.' };
  }

  const start = new Date(ngay_bat_dau);
  const end = new Date(ngay_ket_thuc);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    return { valid: false, message: 'Ngày bắt đầu hoặc ngày kết thúc không hợp lệ.' };
  }

  if (start >= end) {
    return { valid: false, message: 'Ngày kết thúc phải sau ngày bắt đầu.' };
  }

  const limit = Number(gioi_han_voucher);
  if (!Number.isFinite(limit) || limit <= 0 || limit > 500) {
    return { valid: false, message: 'Giới hạn voucher phải nằm trong khoảng 1 đến 500.' };
  }

  const duplicate = existingPromotions.some((promo) => {
    if (promo.id && id && String(promo.id) === String(id)) return false;
    return normalizeCode(promo.ma_code) === code;
  });

  if (duplicate) {
    return { valid: false, message: 'Mã voucher này đã tồn tại trên hệ thống. Vui lòng chọn mã khác.' };
  }

  return { valid: true, normalizedCode: code, limit };
}

module.exports = { validatePromotionPayload, normalizeCode };
