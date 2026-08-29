const { Op } = require('sequelize');
const {
  NguoiDung, DonHang, DanhSachDonHang,
  KhuyenMai, QuangCao, CauHinhHeThong, SanPham, DanhMuc,
  PhienChat, TinNhanChat
} = require('../models');
const { validatePromotionPayload } = require('../utils/promotionValidation');
const { syncAllProductsToWoo } = require('../services/woocommerceService');

// ─── QUẢN LÝ TÀI KHOẢN NGƯỜI DÙNG (USER MANAGEMENT) ────────────
const getUsers = async (req, res) => {
  try {
    const users = await NguoiDung.findAll({
      attributes: { exclude: ['mat_khau_hash'] },
      order: [['tao_luc', 'DESC']],
    });
    res.json({ success: true, data: users });
  } catch (error) {
    console.error('getUsers error:', error);
    res.status(500).json({ success: false, message: 'Lỗi server' });
  }
};

const updateUserRole = async (req, res) => {
  try {
    const { id } = req.params;
    const { vai_tro } = req.body;
    const user = await NguoiDung.findByPk(id);
    if (!user) return res.status(404).json({ success: false, message: 'Không tìm thấy người dùng' });

    user.vai_tro = vai_tro;
    await user.save();
    res.json({ success: true, message: 'Cập nhật quyền thành công' });
  } catch (error) {
    console.error('updateUserRole error:', error);
    res.status(500).json({ success: false, message: 'Lỗi server' });
  }
};

const deleteUser = async (req, res) => {
  try {
    const { id } = req.params;
    const user = await NguoiDung.findByPk(id);
    if (!user) return res.status(404).json({ success: false, message: 'Không tìm thấy người dùng' });

    await user.destroy();
    res.json({ success: true, message: 'Xóa người dùng thành công' });
  } catch (error) {
    console.error('deleteUser error:', error);
    res.status(500).json({ success: false, message: 'Lỗi server' });
  }
};

// ─── THỐNG KÊ DOANH THU & TỔNG QUAN HỆ THỐNG (STATISTICS) ─────
const getStatistics = async (req, res) => {
  try {
    // Chạy song song để tăng hiệu năng
    const [totalUsers, totalProducts, totalOrders, completedOrders, recentOrdersRaw] = await Promise.all([
      NguoiDung.count(),
      SanPham.count({ where: { hien_thi: 1 } }),
      DonHang.count(),
      // CHỈ lấy các đơn hàng ĐÃ GIAO THÀNH CÔNG (hoan_thanh) để tính tổng doanh thu
      DonHang.findAll({
        where: { trang_thai: 'hoan_thanh' },
        include: [{
          model: DanhSachDonHang,
          as: 'items',
          attributes: ['thanh_tien'],
        }],
      }),
      // Đơn hàng gần đây với thông tin người dùng và chi tiết sản phẩm
      DonHang.findAll({
        limit: 5,
        order: [['tao_luc', 'DESC']],
        include: [
          {
            model: NguoiDung,
            as: 'nguoi_dung',
            attributes: ['ho_ten', 'email', 'dien_thoai'],
          },
          {
            model: DanhSachDonHang,
            as: 'items',
            attributes: ['thanh_tien', 'so_luong', 'ten'],
          }
        ],
      }),
    ]);

    // Tính tổng doanh thu từ các đơn hàng giao thành công
    const totalRevenue = completedOrders.reduce((sum, order) => {
      const orderTotal = (order.items || []).reduce((s, it) => s + parseFloat(it.thanh_tien || 0), 0);
      return sum + orderTotal;
    }, 0);

    const recentOrders = recentOrdersRaw.map(o => {
      const plain = o.toJSON();
      const tongTien = (plain.items || []).reduce((s, it) => s + parseFloat(it.thanh_tien || 0), 0);
      return {
        ...plain,
        tong_tien: tongTien,
        phuong_thuc_thanh_toan: plain.thong_tin_thanh_toan?.phuong_thuc || 'COD',
        trang_thai_thanh_toan: plain.thong_tin_thanh_toan?.trang_thai || 'Chưa thanh toán',
      };
    });

    res.json({
      success: true,
      data: { totalUsers, totalProducts, totalOrders, totalRevenue, recentOrders },
    });
  } catch (error) {
    console.error('getStatistics error:', error);
    res.status(500).json({ success: false, message: 'Lỗi server: ' + error.message });
  }
};

// ─── QUẢN LÝ MÃ GIẢM GIÁ KHUYẾN MÃI (PROMOTIONS) ───────────────
const getPromotions = async (req, res) => {
  try {
    const promos = await KhuyenMai.findAll({
      order: [['tao_luc', 'DESC']],
      include: [{ model: SanPham, as: 'san_pham', attributes: ['id', 'ten', 'sku'] }],
    });
    res.json({ success: true, data: promos });
  } catch (error) {
    console.error('getPromotions error:', error);
    res.status(500).json({ success: false, message: 'Lỗi server: ' + error.message });
  }
};

const createPromotion = async (req, res) => {
  try {
    const payload = {
      ...req.body,
      ma_code: String(req.body.ma_code || '').trim().toUpperCase(),
      san_pham_id: req.body.san_pham_id || null,
      ten_chuong_trinh: req.body.ten_chuong_trinh || 'Chương trình khuyến mãi',
      phan_tram_giam: req.body.phan_tram_giam ? parseFloat(req.body.phan_tram_giam) : null,
      so_tien_giam: req.body.so_tien_giam ? parseFloat(req.body.so_tien_giam) : null,
      don_toi_thieu: req.body.don_toi_thieu !== undefined ? parseFloat(req.body.don_toi_thieu) : 0,
      gioi_han_voucher: Number(req.body.gioi_han_voucher ?? 500),
      ngay_bat_dau: req.body.ngay_bat_dau,
      ngay_ket_thuc: req.body.ngay_ket_thuc,
      trang_thai: req.body.trang_thai !== undefined ? (req.body.trang_thai ? 1 : 0) : 1,
    };

    const existingPromotions = await KhuyenMai.findAll();
    const validation = validatePromotionPayload({ ...payload, existingPromotions });
    if (!validation.valid) {
      return res.status(400).json({ success: false, message: validation.message });
    }

    const promo = await KhuyenMai.create({
      ...payload,
      ma_code: validation.normalizedCode,
      gioi_han_voucher: validation.limit,
    });

    const promoWithProduct = await KhuyenMai.findByPk(promo.id, {
      include: [{ model: SanPham, as: 'san_pham', attributes: ['id', 'ten', 'sku'] }],
    });

    res.json({ success: true, data: promoWithProduct || promo, message: 'Tạo khuyến mãi thành công' });
  } catch (error) {
    console.error('createPromotion error:', error);
    res.status(500).json({ success: false, message: 'Lỗi server: ' + error.message });
  }
};

const deletePromotion = async (req, res) => {
  try {
    await KhuyenMai.destroy({ where: { id: req.params.id } });
    res.json({ success: true, message: 'Xóa khuyến mãi thành công' });
  } catch (error) {
    console.error('deletePromotion error:', error);
    res.status(500).json({ success: false, message: 'Lỗi server: ' + error.message });
  }
};

// ─── QUẢN LÝ BANNER QUẢNG CÁO (ADS & BANNERS) ─────────────────
const getAds = async (req, res) => {
  try {
    const ads = await QuangCao.findAll({ order: [['thu_tu', 'ASC'], ['tao_luc', 'DESC']] });
    res.json({ success: true, data: ads });
  } catch (error) {
    console.error('getAds error:', error);
    res.status(500).json({ success: false, message: 'Lỗi server: ' + error.message });
  }
};

const createAd = async (req, res) => {
  try {
    const { tieu_de, hinh_anh_url, lien_ket, vi_tri, thu_tu, trang_thai } = req.body;
    if (!tieu_de || !String(tieu_de).trim()) {
      return res.status(400).json({ success: false, message: 'Tiêu đề banner là bắt buộc' });
    }
    if (!hinh_anh_url || !String(hinh_anh_url).trim()) {
      return res.status(400).json({ success: false, message: 'Hình ảnh banner là bắt buộc' });
    }

    const ad = await QuangCao.create({
      tieu_de: String(tieu_de).trim(),
      hinh_anh_url: String(hinh_anh_url).trim(),
      lien_ket: lien_ket ? String(lien_ket).trim() : null,
      vi_tri: vi_tri || 'home_banner',
      thu_tu: Number(thu_tu || 0),
      trang_thai: trang_thai !== undefined ? Number(trang_thai) : 1,
    });
    res.json({ success: true, data: ad, message: 'Tạo quảng cáo thành công' });
  } catch (error) {
    console.error('createAd error:', error);
    res.status(500).json({ success: false, message: 'Lỗi server: ' + error.message });
  }
};

const updateAd = async (req, res) => {
  try {
    const { id } = req.params;
    const ad = await QuangCao.findByPk(id);
    if (!ad) return res.status(404).json({ success: false, message: 'Không tìm thấy banner quảng cáo' });

    const { tieu_de, hinh_anh_url, lien_ket, vi_tri, thu_tu, trang_thai } = req.body;
    await ad.update({
      tieu_de: tieu_de !== undefined ? String(tieu_de).trim() : ad.tieu_de,
      hinh_anh_url: hinh_anh_url !== undefined ? String(hinh_anh_url).trim() : ad.hinh_anh_url,
      lien_ket: lien_ket !== undefined ? (lien_ket ? String(lien_ket).trim() : null) : ad.lien_ket,
      vi_tri: vi_tri !== undefined ? vi_tri : ad.vi_tri,
      thu_tu: thu_tu !== undefined ? Number(thu_tu) : ad.thu_tu,
      trang_thai: trang_thai !== undefined ? Number(trang_thai) : ad.trang_thai,
    });
    res.json({ success: true, data: ad, message: 'Cập nhật banner thành công' });
  } catch (error) {
    console.error('updateAd error:', error);
    res.status(500).json({ success: false, message: 'Lỗi server: ' + error.message });
  }
};

const deleteAd = async (req, res) => {
  try {
    await QuangCao.destroy({ where: { id: req.params.id } });
    res.json({ success: true, message: 'Xóa quảng cáo thành công' });
  } catch (error) {
    console.error('deleteAd error:', error);
    res.status(500).json({ success: false, message: 'Lỗi server: ' + error.message });
  }
};

// ─── CẤU HÌNH THÔNG TIN CỬA HÀNG (STORE SETTINGS) ─────────────
const getSettings = async (req, res) => {
  try {
    let settings = await CauHinhHeThong.findOne();
    if (!settings) {
      settings = await CauHinhHeThong.create({ ten_cua_hang: 'Tường PC solutions' });
    }
    const plain = settings.toJSON();
    res.json({ 
      success: true, 
      data: {
        ...plain,
        dien_thoai: plain.so_dien_thoai || plain.dien_thoai || '',
        so_dien_thoai: plain.so_dien_thoai || plain.dien_thoai || '',
      }
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Lỗi server' });
  }
};

const updateSettings = async (req, res) => {
  try {
    let settings = await CauHinhHeThong.findOne();
    const phone = req.body.so_dien_thoai || req.body.dien_thoai || '';
    const payload = {
      ...req.body,
      so_dien_thoai: phone,
    };
    if (!settings) {
      settings = await CauHinhHeThong.create(payload);
    } else {
      await settings.update(payload);
    }
    const plain = settings.toJSON();
    res.json({ 
      success: true, 
      data: {
        ...plain,
        dien_thoai: plain.so_dien_thoai || plain.dien_thoai || '',
        so_dien_thoai: plain.so_dien_thoai || plain.dien_thoai || '',
      }, 
      message: 'Cập nhật thành công' 
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Lỗi server' });
  }
};

const updatePromotion = async (req, res) => {
  try {
    const promo = await KhuyenMai.findByPk(req.params.id);
    if (!promo) return res.status(404).json({ success: false, message: 'Không tìm thấy khuyến mãi' });

    const payload = {
      ...promo.toJSON(),
      ...req.body,
      ma_code: req.body.ma_code !== undefined ? String(req.body.ma_code).trim().toUpperCase() : promo.ma_code,
      san_pham_id: req.body.san_pham_id !== undefined ? req.body.san_pham_id : promo.san_pham_id,
      ten_chuong_trinh: req.body.ten_chuong_trinh !== undefined ? req.body.ten_chuong_trinh : promo.ten_chuong_trinh,
      phan_tram_giam: req.body.phan_tram_giam !== undefined ? (req.body.phan_tram_giam ? parseFloat(req.body.phan_tram_giam) : null) : promo.phan_tram_giam,
      so_tien_giam: req.body.so_tien_giam !== undefined ? (req.body.so_tien_giam ? parseFloat(req.body.so_tien_giam) : null) : promo.so_tien_giam,
      don_toi_thieu: req.body.don_toi_thieu !== undefined ? parseFloat(req.body.don_toi_thieu) : promo.don_toi_thieu,
      gioi_han_voucher: req.body.gioi_han_voucher !== undefined ? Number(req.body.gioi_han_voucher) : promo.gioi_han_voucher,
      ngay_bat_dau: req.body.ngay_bat_dau !== undefined ? req.body.ngay_bat_dau : promo.ngay_bat_dau,
      ngay_ket_thuc: req.body.ngay_ket_thuc !== undefined ? req.body.ngay_ket_thuc : promo.ngay_ket_thuc,
      trang_thai: req.body.trang_thai !== undefined ? (req.body.trang_thai ? 1 : 0) : promo.trang_thai,
    };

    const existingPromotions = await KhuyenMai.findAll({ where: { id: { [Op.ne]: req.params.id } } });
    const validation = validatePromotionPayload({ ...payload, existingPromotions, id: req.params.id });
    if (!validation.valid) {
      return res.status(400).json({ success: false, message: validation.message });
    }

    await promo.update({
      ...payload,
      ma_code: validation.normalizedCode,
      gioi_han_voucher: validation.limit,
    });

    const updated = await KhuyenMai.findByPk(promo.id, {
      include: [{ model: SanPham, as: 'san_pham', attributes: ['id', 'ten', 'sku'] }],
    });

    res.json({ success: true, data: updated || promo, message: 'Cập nhật khuyến mãi thành công' });
  } catch (error) {
    console.error('updatePromotion error:', error);
    res.status(500).json({ success: false, message: 'Lỗi server: ' + error.message });
  }
};

// ─── QUẢN LÝ PHIÊN TRÒ CHUYỆN VỚI CHATBOT AI ───────────────────
const getChatbotSessions = async (req, res) => {
  try {
    const sessions = await PhienChat.findAll({
      order: [['bat_dau', 'DESC']],
      include: [
        { model: NguoiDung, as: 'nguoi_dung', attributes: ['id', 'ho_ten', 'email', 'dien_thoai'] },
      ],
    });

    const now = Date.now();
    const ACTIVE_TIMEOUT_MS = 20 * 60 * 1000; // 20 phút gần nhất kể từ tin nhắn cuối

    // Đếm số tin nhắn và xác định trạng thái tương tác thực tế
    const sessionsWithDetails = await Promise.all(
      sessions.map(async (s) => {
        const count = await TinNhanChat.count({ where: { phien_id: s.id } });
        const lastMsg = await TinNhanChat.findOne({
          where: { phien_id: s.id },
          order: [['tao_luc', 'DESC']],
        });

        const lastActiveTime = lastMsg ? new Date(lastMsg.tao_luc).getTime() : new Date(s.bat_dau).getTime();
        // Đang hoạt động khi có tương tác trong 20 phút gần đây và chưa bị kết thúc
        const isRecentlyActive = (now - lastActiveTime) < ACTIVE_TIMEOUT_MS && !s.ket_thuc;

        return {
          ...s.toJSON(),
          so_tin_nhan: count,
          tin_nhan_cuoi: lastMsg ? lastMsg.van_ban : null,
          thoi_gian_cuoi: lastMsg ? lastMsg.tao_luc : s.bat_dau,
          dang_hoat_dong: isRecentlyActive,
          da_dang_nhap: !!s.nguoi_dung,
        };
      })
    );

    res.json({ success: true, data: sessionsWithDetails });
  } catch (error) {
    console.error('getChatbotSessions error:', error);
    res.status(500).json({ success: false, message: 'Lỗi server: ' + error.message });
  }
};

const getChatbotSessionDetail = async (req, res) => {
  try {
    const { id } = req.params;
    const session = await PhienChat.findByPk(id, {
      include: [
        { model: NguoiDung, as: 'nguoi_dung', attributes: ['id', 'ho_ten', 'email', 'dien_thoai'] },
      ],
    });

    if (!session) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy phiên chat' });
    }

    const messages = await TinNhanChat.findAll({
      where: { phien_id: id },
      order: [['tao_luc', 'ASC']],
    });

    const plain = session.toJSON();
    plain.tin_nhan = messages;

    return res.json({ success: true, data: plain });
  } catch (error) {
    console.error('getChatbotSessionDetail error:', error);
    return res.status(500).json({ success: false, message: 'Lỗi server: ' + error.message });
  }
};

// ─── ĐỒNG BỘ SẢN PHẨM SANG WOOCOMMERCE ─────────────────────────
const syncAllProductsToWooCommerce = async (req, res) => {
  try {
    const result = await syncAllProductsToWoo();
    if (result.success) {
      return res.json({ 
        success: true, 
        message: `Đã đồng bộ thành công ${result.successCount}/${result.total} sản phẩm sang WooCommerce.`,
        details: result.details
      });
    } else {
      return res.status(400).json({ success: false, message: result.message });
    }
  } catch (error) {
    console.error("syncAllProductsToWooCommerce error:", error);
    res.status(500).json({ success: false, message: "Lỗi server: " + error.message });
  }
};

module.exports = {
  getUsers, updateUserRole, deleteUser,
  getStatistics,
  getPromotions, createPromotion, updatePromotion, deletePromotion,
  getAds, createAd, updateAd, deleteAd,
  getSettings, updateSettings,
  getChatbotSessions, getChatbotSessionDetail,
  syncAllProductsToWooCommerce
};
