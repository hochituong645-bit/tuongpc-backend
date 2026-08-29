const { Op } = require('sequelize');
const { v4: uuidv4 } = require('uuid');
const { NguoiDung, DonHang, DanhSachDonHang, GioHang, DanhSachGioHang, SanPham, PhienBanSanPham } = require('../models');
const { sequelize } = require('../config/database');

/**
 * Tạo đơn hàng mới từ giỏ hàng hiện tại của người dùng
 */
const createOrder = async (req, res) => {
  const transaction = await sequelize.transaction();
  try {
    const { thong_tin_giao_hang, phuong_thuc_thanh_toan = 'cod' } = req.body;

    const cart = await GioHang.findOne({
      where: { nguoi_dung_id: req.user.id },
      include: [{
        model: DanhSachGioHang, as: 'items',
        include: [
          { model: SanPham, as: 'san_pham' },
          { model: PhienBanSanPham, as: 'phien_ban' },
        ],
      }],
      transaction
    });

    if (!cart || !cart.items || cart.items.length === 0) {
      await transaction.rollback();
      return res.status(400).json({ success: false, message: 'Giỏ hàng đang trống' });
    }

    // ─── KIỂM TRA TỒN KHO ───
    let allInStock = true;
    for (const item of cart.items) {
      let stock = 0;
      if (item.phien_ban) {
        stock = item.phien_ban.ton_kho || 0;
      } else {
        const defaultVar = await PhienBanSanPham.findOne({ 
          where: { san_pham_id: item.san_pham_id },
          transaction
        });
        stock = defaultVar ? (defaultVar.ton_kho || 0) : 0;
      }
      if (stock < item.so_luong) {
        allInStock = false;
        break;
      }
    }

    const ma_don_hang = `DH${Date.now()}${uuidv4().substring(0, 4).toUpperCase()}`;

    // Nếu tất cả sản phẩm đều còn đủ hàng -> tự động xác nhận (dang_xu_ly)
    // Nếu thiếu hàng -> chờ admin xác nhận (cho_xu_ly)
    const trang_thai = allInStock ? 'dang_xu_ly' : 'cho_xu_ly';

    const order = await DonHang.create({
      nguoi_dung_id: req.user.id,
      ma_don_hang,
      trang_thai,
      thong_tin_thanh_toan: {
        phuong_thuc: phuong_thuc_thanh_toan,
        thong_tin_giao_hang,
      },
    }, { transaction });

    const items = cart.items.map(item => ({
      don_hang_id: order.id,
      san_pham_id: item.san_pham_id,
      phien_ban_id: item.phien_ban_id,
      sku: item.san_pham?.sku || '',
      ten: item.san_pham?.ten || '',
      so_luong: item.so_luong,
      don_gia: item.gia_tai_thoi_diem,
      thanh_tien: item.so_luong * parseFloat(item.gia_tai_thoi_diem),
    }));

    await DanhSachDonHang.bulkCreate(items, { transaction });

    // Trừ kho nếu tự động xác nhận
    if (allInStock) {
      for (const item of cart.items) {
        let variant = item.phien_ban;
        if (!variant) {
          variant = await PhienBanSanPham.findOne({ 
            where: { san_pham_id: item.san_pham_id },
            transaction
          });
        }
        if (variant) {
          await variant.update({
            ton_kho: Math.max(0, variant.ton_kho - item.so_luong)
          }, { transaction });
        }
      }
    }

    // Cập nhật địa chỉ và số điện thoại mới nhất cho tài khoản người dùng
    if (thong_tin_giao_hang) {
      const { ho_ten, dien_thoai, dia_chi } = thong_tin_giao_hang;
      const userUpdates = {};
      if (ho_ten) userUpdates.ho_ten = ho_ten;
      if (dien_thoai) userUpdates.dien_thoai = dien_thoai;
      if (dia_chi) userUpdates.dia_chi = dia_chi;

      if (Object.keys(userUpdates).length > 0) {
        await NguoiDung.update(userUpdates, {
          where: { id: req.user.id },
          transaction
        });
      }
    }

    await DanhSachGioHang.destroy({ 
      where: { gio_hang_id: cart.id },
      transaction
    });

    await transaction.commit();

    return res.status(201).json({
      success: true,
      message: allInStock ? 'Đặt hàng và tự động xác nhận thành công' : 'Đặt hàng thành công, chờ xác nhận',
      data: { ma_don_hang, id: order.id },
    });
  } catch (error) {
    await transaction.rollback();
    console.error('createOrder error:', error);
    return res.status(500).json({ success: false, message: 'Lỗi server' });
  }
};

/**
 * Lấy danh sách lịch sử đơn hàng của người dùng hiện tại (Ẩn các đơn khách đã xóa)
 */
const getOrders = async (req, res) => {
  try {
    const orders = await DonHang.findAll({
      where: { 
        nguoi_dung_id: req.user.id,
        [Op.or]: [
          { an_nguoi_dung: 0 },
          { an_nguoi_dung: null }
        ]
      },
      include: [{ model: DanhSachDonHang, as: 'items' }],
      order: [['tao_luc', 'DESC']],
    });
    return res.json({ success: true, data: orders });
  } catch (error) {
    console.error('getOrders error:', error);
    return res.status(500).json({ success: false, message: 'Lỗi server' });
  }
};

/**
 * Lấy chi tiết một đơn hàng theo ID của người dùng
 */
const getOrderById = async (req, res) => {
  try {
    const order = await DonHang.findOne({
      where: { 
        id: req.params.id, 
        nguoi_dung_id: req.user.id,
        [Op.or]: [
          { an_nguoi_dung: 0 },
          { an_nguoi_dung: null }
        ]
      },
      include: [{ model: DanhSachDonHang, as: 'items' }],
    });
    if (!order) return res.status(404).json({ success: false, message: 'Không tìm thấy đơn hàng' });
    return res.json({ success: true, data: order });
  } catch (error) {
    console.error('getOrderById error:', error);
    return res.status(500).json({ success: false, message: 'Lỗi server' });
  }
};

// ─── CÁC HÀM DÀNH CHO QUẢN TRỊ VIÊN (ADMIN) ───────────────────

const getAllOrders = async (req, res) => {
  try {
    const orders = await DonHang.findAll({
      include: [
        { model: DanhSachDonHang, as: 'items' },
        { model: NguoiDung, as: 'nguoi_dung', attributes: ['id', 'ho_ten', 'email', 'dien_thoai', 'dia_chi'] },
      ],
      order: [['tao_luc', 'DESC']],
    });
    return res.json({ success: true, data: orders });
  } catch (error) {
    console.error('getAllOrders error:', error);
    return res.status(500).json({ success: false, message: 'Lỗi server: ' + error.message });
  }
};

const updateOrderStatus = async (req, res) => {
  const transaction = await sequelize.transaction();
  try {
    const { id } = req.params;
    const { trang_thai } = req.body;
    
    const order = await DonHang.findOne({
      where: { id },
      include: [{ model: DanhSachDonHang, as: 'items' }],
      transaction
    });
    
    if (!order) {
      await transaction.rollback();
      return res.status(404).json({ success: false, message: 'Không tìm thấy đơn hàng' });
    }

    const previousStatus = order.trang_thai;
    order.trang_thai = trang_thai;
    await order.save({ transaction });

    // Trừ kho khi chuyển từ 'cho_xu_ly' (chưa trừ) sang các trạng thái đã xác nhận / đang vận chuyển / hoàn thành
    const isConfirming = previousStatus === 'cho_xu_ly' && 
      ['dang_xu_ly', 'dang_giao', 'hoan_thanh'].includes(trang_thai);

    if (isConfirming && order.items) {
      for (const item of order.items) {
        let variant = null;
        if (item.phien_ban_id) {
          variant = await PhienBanSanPham.findByPk(item.phien_ban_id, { transaction });
        } else {
          variant = await PhienBanSanPham.findOne({ 
            where: { san_pham_id: item.san_pham_id },
            transaction
          });
        }
        if (variant) {
          await variant.update({
            ton_kho: Math.max(0, variant.ton_kho - item.so_luong)
          }, { transaction });
        }
      }
    }

    // Cộng trả lại kho nếu chuyển sang 'da_huy' từ trạng thái đã trừ kho
    const isCancelling = ['dang_xu_ly', 'dang_giao', 'hoan_thanh'].includes(previousStatus) && 
      trang_thai === 'da_huy';

    if (isCancelling && order.items) {
      for (const item of order.items) {
        let variant = null;
        if (item.phien_ban_id) {
          variant = await PhienBanSanPham.findByPk(item.phien_ban_id, { transaction });
        } else {
          variant = await PhienBanSanPham.findOne({ 
            where: { san_pham_id: item.san_pham_id },
            transaction
          });
        }
        if (variant) {
          await variant.update({
            ton_kho: variant.ton_kho + item.so_luong
          }, { transaction });
        }
      }
    }

    await transaction.commit();
    return res.json({ success: true, data: order, message: 'Cập nhật trạng thái thành công' });
  } catch (error) {
    await transaction.rollback();
    console.error('updateOrderStatus error:', error);
    return res.status(500).json({ success: false, message: 'Lỗi server' });
  }
};

const confirmOrderReceived = async (req, res) => {
  const transaction = await sequelize.transaction();
  try {
    const { id } = req.params;
    const order = await DonHang.findOne({
      where: { id, nguoi_dung_id: req.user.id },
      transaction
    });

    if (!order) {
      await transaction.rollback();
      return res.status(404).json({ success: false, message: 'Không tìm thấy đơn hàng' });
    }

    if (order.trang_thai !== 'dang_giao' && order.trang_thai !== 'dang_xu_ly') {
      await transaction.rollback();
      return res.status(400).json({ success: false, message: 'Chỉ có thể xác nhận khi đơn hàng đang giao' });
    }

    order.trang_thai = 'hoan_thanh';
    await order.save({ transaction });

    await transaction.commit();
    return res.json({ success: true, data: order, message: 'Xác nhận đã nhận hàng thành công' });
  } catch (error) {
    await transaction.rollback();
    console.error('confirmOrderReceived error:', error);
    return res.status(500).json({ success: false, message: 'Lỗi server' });
  }
};

const deleteOrder = async (req, res) => {
  const transaction = await sequelize.transaction();
  try {
    const { id } = req.params;
    const order = await DonHang.findOne({
      where: { id, nguoi_dung_id: req.user.id },
      include: [{ model: DanhSachDonHang, as: 'items' }],
      transaction
    });

    if (!order) {
      await transaction.rollback();
      return res.status(404).json({ success: false, message: 'Không tìm thấy đơn hàng cần xóa' });
    }

    // Nếu đơn hàng đang xử lý hoặc đang giao mà người dùng xóa khỏi lịch sử,
    // tự động hủy đơn và hoàn lại tồn kho
    if (['cho_xu_ly', 'dang_xu_ly', 'dang_giao'].includes(order.trang_thai)) {
      if (['dang_xu_ly', 'dang_giao'].includes(order.trang_thai) && order.items) {
        for (const item of order.items) {
          let variant = null;
          if (item.phien_ban_id) {
            variant = await PhienBanSanPham.findByPk(item.phien_ban_id, { transaction });
          } else {
            variant = await PhienBanSanPham.findOne({ 
              where: { san_pham_id: item.san_pham_id },
              transaction
            });
          }
          if (variant) {
            await variant.update({
              ton_kho: variant.ton_kho + item.so_luong
            }, { transaction });
          }
        }
      }
      order.trang_thai = 'da_huy';
    }

    // Ẩn đơn hàng phía người dùng (Soft Delete), KHÔNG xóa khỏi cơ sở dữ liệu để Admin vẫn quản lý được
    order.an_nguoi_dung = 1;
    await order.save({ transaction });

    await transaction.commit();
    return res.json({ success: true, message: 'Đã xóa đơn hàng khỏi lịch sử mua sắm thành công' });
  } catch (error) {
    await transaction.rollback();
    console.error('deleteOrder error:', error);
    return res.status(500).json({ success: false, message: 'Lỗi server khi xóa đơn hàng: ' + error.message });
  }
};

module.exports = { createOrder, getOrders, getOrderById, getAllOrders, updateOrderStatus, confirmOrderReceived, deleteOrder };
