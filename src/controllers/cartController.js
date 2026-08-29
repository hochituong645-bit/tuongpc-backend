const { GioHang, DanhSachGioHang, SanPham, PhienBanSanPham, AnhSanPham } = require('../models');

/**
 * Lấy thông tin giỏ hàng của người dùng hiện tại
 */
const getCart = async (req, res) => {
  try {
    let cart = await GioHang.findOne({
      where: { nguoi_dung_id: req.user.id },
      include: [{
        model: DanhSachGioHang, as: 'items',
        include: [
          {
            model: SanPham, as: 'san_pham',
            include: [{ model: AnhSanPham, as: 'anh_san_pham', limit: 1 }],
          },
          { model: PhienBanSanPham, as: 'phien_ban' },
        ],
      }],
    });

    if (!cart) {
      cart = await GioHang.create({ nguoi_dung_id: req.user.id });
      cart.items = [];
    }

    return res.json({ success: true, data: cart });
  } catch (error) {
    console.error('getCart error:', error);
    return res.status(500).json({ success: false, message: 'Lỗi server' });
  }
};

/**
 * Thêm sản phẩm vào giỏ hàng
 */
const addToCart = async (req, res) => {
  try {
    const { san_pham_id, phien_ban_id, so_luong = 1 } = req.body;

    if (!san_pham_id) {
      return res.status(400).json({ success: false, message: 'san_pham_id là bắt buộc' });
    }

    const product = await SanPham.findByPk(san_pham_id);
    if (!product) return res.status(404).json({ success: false, message: 'Sản phẩm không tồn tại' });

    let gia = parseFloat(product.gia);
    if (phien_ban_id) {
      const variant = await PhienBanSanPham.findByPk(phien_ban_id);
      if (variant) gia = parseFloat(variant.gia);
    }

    let cart = await GioHang.findOne({ where: { nguoi_dung_id: req.user.id } });
    if (!cart) cart = await GioHang.create({ nguoi_dung_id: req.user.id });

    const whereItem = { gio_hang_id: cart.id, san_pham_id };
    if (phien_ban_id) whereItem.phien_ban_id = phien_ban_id;

    const existing = await DanhSachGioHang.findOne({ where: whereItem });
    if (existing) {
      await existing.update({ so_luong: existing.so_luong + parseInt(so_luong), gia_tai_thoi_diem: gia });
    } else {
      await DanhSachGioHang.create({ ...whereItem, so_luong: parseInt(so_luong), gia_tai_thoi_diem: gia });
    }

    return res.json({ success: true, message: 'Đã thêm vào giỏ hàng' });
  } catch (error) {
    console.error('addToCart error:', error);
    return res.status(500).json({ success: false, message: 'Lỗi server' });
  }
};

/**
 * Cập nhật số lượng sản phẩm trong giỏ hàng
 */
const updateCartItem = async (req, res) => {
  try {
    const { id } = req.params;
    const { so_luong } = req.body;

    const cart = await GioHang.findOne({ where: { nguoi_dung_id: req.user.id } });
    if (!cart) return res.status(404).json({ success: false, message: 'Giỏ hàng không tồn tại' });

    const item = await DanhSachGioHang.findOne({ where: { id, gio_hang_id: cart.id } });
    if (!item) return res.status(404).json({ success: false, message: 'Sản phẩm không có trong giỏ' });

    if (parseInt(so_luong) <= 0) {
      await item.destroy();
      return res.json({ success: true, message: 'Đã xóa sản phẩm khỏi giỏ hàng' });
    }

    await item.update({ so_luong: parseInt(so_luong) });
    return res.json({ success: true, message: 'Đã cập nhật giỏ hàng' });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Lỗi server' });
  }
};

/**
 * Xóa một sản phẩm khỏi giỏ hàng
 */
const removeCartItem = async (req, res) => {
  try {
    const { id } = req.params;
    const cart = await GioHang.findOne({ where: { nguoi_dung_id: req.user.id } });
    if (!cart) return res.status(404).json({ success: false, message: 'Giỏ hàng không tồn tại' });

    await DanhSachGioHang.destroy({ where: { id, gio_hang_id: cart.id } });
    return res.json({ success: true, message: 'Đã xóa sản phẩm' });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Lỗi server' });
  }
};

/**
 * Xóa toàn bộ sản phẩm trong giỏ hàng
 */
const clearCart = async (req, res) => {
  try {
    const cart = await GioHang.findOne({ where: { nguoi_dung_id: req.user.id } });
    if (cart) await DanhSachGioHang.destroy({ where: { gio_hang_id: cart.id } });
    return res.json({ success: true, message: 'Đã xóa toàn bộ giỏ hàng' });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Lỗi server' });
  }
};

// ─── CÁC HÀM DÀNH CHO QUẢN TRỊ VIÊN (ADMIN) ───────────────────
/**
 * Lấy danh sách toàn bộ giỏ hàng của tất cả người dùng
 */
const getAllCarts = async (req, res) => {
  try {
    const carts = await GioHang.findAll({
      include: [
        { model: require('../models').NguoiDung, as: 'nguoi_dung', attributes: ['id', 'ho_ten', 'email'] },
        { model: DanhSachGioHang, as: 'items', include: [{ model: SanPham, as: 'san_pham', attributes: ['ten', 'sku'] }] }
      ],
      order: [['cap_nhat_luc', 'DESC']]
    });
    return res.json({ success: true, data: carts });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Lỗi server' });
  }
};

module.exports = { getCart, addToCart, updateCartItem, removeCartItem, clearCart, getAllCarts };
