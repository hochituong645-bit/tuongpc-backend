const { Op } = require('sequelize');
const { SanPham, PhienBanSanPham, AnhSanPham, DanhMuc, DanhGiaSanPham, SanPhamDanhMuc, DanhSachGioHang, DanhSachDonHang, KhuyenMai } = require('../models');
const { syncProductToWoo } = require('../services/woocommerceService');

/**
 * Lấy danh sách sản phẩm hiển thị công khai (Có phân trang, lọc theo danh mục, giá, thương hiệu, tìm kiếm)
 */
const getProducts = async (req, res) => {
  try {
    const {
      page = 1, limit = 12,
      search = '',
      danh_muc,
      thuong_hieu,
      gia_min, gia_max,
      sort = 'tao_luc',
      order = 'DESC',
    } = req.query;

    const offset = (parseInt(page) - 1) * parseInt(limit);
    const where = { hien_thi: 1 };

    if (search) {
      where[Op.or] = [
        { ten: { [Op.like]: `%${search}%` } },
        { thuong_hieu: { [Op.like]: `%${search}%` } },
        { sku: { [Op.like]: `%${search}%` } },
      ];
    }
    if (thuong_hieu) where.thuong_hieu = thuong_hieu;
    if (gia_min || gia_max) {
      where.gia = {};
      if (gia_min) where.gia[Op.gte] = parseFloat(gia_min);
      if (gia_max) where.gia[Op.lte] = parseFloat(gia_max);
    }

    const validSorts = ['gia', 'ten', 'tao_luc'];
    const sortField = validSorts.includes(sort) ? sort : 'tao_luc';
    const sortOrder = order.toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

    const includeOpts = [
      { model: AnhSanPham, as: 'anh_san_pham', limit: 1, order: [['thu_tu_hien_thi', 'ASC']] },
      { model: DanhMuc, as: 'danh_muc', attributes: ['id', 'ten', 'slug'], through: { attributes: [] } },
    ];

    if (danh_muc) {
      includeOpts.push({
        model: DanhMuc,
        as: 'danh_muc',
        where: { slug: danh_muc },
        attributes: ['id', 'ten', 'slug'],
        through: { attributes: [] },
        required: true,
      });
    }

    const { count, rows } = await SanPham.findAndCountAll({
      where,
      include: includeOpts,
      order: [[sortField, sortOrder]],
      limit: parseInt(limit),
      offset,
      distinct: true,
    });

    return res.json({
      success: true,
      data: rows,
      pagination: {
        total: count,
        page: parseInt(page),
        limit: parseInt(limit),
        totalPages: Math.ceil(count / parseInt(limit)),
      },
    });
  } catch (error) {
    console.error('getProducts error:', error);
    return res.status(500).json({ success: false, message: 'Lỗi server' });
  }
};

const getProductById = async (req, res) => {
  try {
    const product = await SanPham.findOne({
      where: { id: req.params.id, hien_thi: 1 },
      include: [
        { model: AnhSanPham, as: 'anh_san_pham', order: [['thu_tu_hien_thi', 'ASC']] },
        { model: PhienBanSanPham, as: 'phien_ban', where: { hien_thi: 1 }, required: false },
        { model: DanhMuc, as: 'danh_muc', attributes: ['id', 'ten', 'slug'], through: { attributes: [] } },
        {
          model: DanhGiaSanPham, as: 'danh_gia',
          limit: 10, order: [['tao_luc', 'DESC']],
        },
      ],
    });

    if (!product) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy sản phẩm' });
    }

    return res.json({ success: true, data: product });
  } catch (error) {
    console.error('getProductById error:', error);
    return res.status(500).json({ success: false, message: 'Lỗi server' });
  }
};

const getCategories = async (req, res) => {
  try {
    const categories = await DanhMuc.findAll({ order: [['ten', 'ASC']] });
    return res.json({ success: true, data: categories });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Lỗi server' });
  }
};

const getFeaturedProducts = async (req, res) => {
  try {
    const limit = parseInt(req.query.limit) || 10;
    const products = await SanPham.findAll({
      where: { hien_thi: 1 },
      include: [
        { model: AnhSanPham, as: 'anh_san_pham', limit: 1, order: [['thu_tu_hien_thi', 'ASC']] },
      ],
      order: [['tao_luc', 'DESC']],
      limit,
    });
    return res.json({ success: true, data: products });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Lỗi server' });
  }
};

const getBrands = async (req, res) => {
  try {
    const { sequelize } = require('../config/database');
    const [brands] = await sequelize.query(
      'SELECT DISTINCT thuong_hieu FROM san_pham WHERE thuong_hieu IS NOT NULL AND hien_thi = 1 ORDER BY thuong_hieu'
    );
    
    const uniqueBrands = new Set();
    const finalBrands = [];
    
    for (const b of brands) {
      if (!b.thuong_hieu) continue;
      // Chuẩn hóa chuỗi: xóa khoảng trắng thừa ở 2 đầu
      const normalized = b.thuong_hieu.trim();
      // Chuyển về chữ thường để gom nhóm không phân biệt hoa thường
      const lower = normalized.toLowerCase();
      
      if (normalized && !uniqueBrands.has(lower)) {
        uniqueBrands.add(lower);
        finalBrands.push(normalized);
      }
    }
    
    // Sắp xếp lại mảng cuối cùng theo thứ tự alphabet
    finalBrands.sort((a, b) => a.localeCompare(b));
    
    return res.json({ success: true, data: finalBrands });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Lỗi server' });
  }
};

// ─── ADMIN FUNCTIONS ────────────────────────────────────────────
const getAdminProducts = async (req, res) => {
  try {
    const {
      page = 1,
      limit = 20,
      search = '',
      status = 'all',
    } = req.query;

    const offset = (parseInt(page) - 1) * parseInt(limit);
    const where = {};

    if (search) {
      where[Op.or] = [
        { ten: { [Op.like]: `%${search}%` } },
        { thuong_hieu: { [Op.like]: `%${search}%` } },
        { sku: { [Op.like]: `%${search}%` } },
      ];
    }

    // Thống kê tồn kho của tất cả sản phẩm
    const allProducts = await SanPham.findAll({
      include: [{ model: PhienBanSanPham, as: 'phien_ban', attributes: ['ton_kho'] }]
    });

    let total = allProducts.length;
    let conHang = 0;
    let sapHetHang = 0;
    let hetHang = 0;

    allProducts.forEach(p => {
      const totalStock = p.phien_ban ? p.phien_ban.reduce((sum, pb) => sum + (pb.ton_kho || 0), 0) : 0;
      if (totalStock > 5) {
        conHang++;
      } else if (totalStock > 0) {
        sapHetHang++;
      } else {
        hetHang++;
      }
    });

    // Lọc theo trạng thái
    if (status && status !== 'all') {
      if (status === 'da_an') {
        where.hien_thi = 0;
      } else {
        const matchedIds = allProducts.filter(p => {
          const totalStock = p.phien_ban ? p.phien_ban.reduce((sum, pb) => sum + (pb.ton_kho || 0), 0) : 0;
          if (status === 'con_hang') return totalStock > 5;
          if (status === 'sap_het_hang') return totalStock > 0 && totalStock <= 5;
          if (status === 'het_hang') return totalStock === 0;
          return true;
        }).map(p => p.id);
        where.id = matchedIds;
      }
    }

    const { count, rows } = await SanPham.findAndCountAll({
      where,
      include: [
        { model: AnhSanPham, as: 'anh_san_pham', limit: 1, order: [['thu_tu_hien_thi', 'ASC']] },
        { model: DanhMuc, as: 'danh_muc', attributes: ['id', 'ten', 'slug'], through: { attributes: [] } },
        { model: PhienBanSanPham, as: 'phien_ban', attributes: ['id', 'sku', 'ten', 'gia', 'ton_kho', 'hien_thi'] },
      ],
      order: [['tao_luc', 'DESC']],
      limit: parseInt(limit),
      offset,
      distinct: true,
    });

    return res.json({
      success: true,
      data: rows,
      stats: {
        total,
        conHang,
        sapHetHang,
        hetHang,
      },
      pagination: {
        total: count,
        page: parseInt(page),
        limit: parseInt(limit),
        totalPages: Math.ceil(count / parseInt(limit)),
      },
    });
  } catch (error) {
    console.error('getAdminProducts error:', error);
    return res.status(500).json({ success: false, message: 'Lỗi server' });
  }
};

const createProduct = async (req, res) => {
  try {
    const { ten, sku, gia, thuong_hieu, hien_thi, mo_ta_ngan, mo_ta, thong_so_ky_thuat, danh_muc_ids, anh_san_pham, ton_kho } = req.body;
    const product = await SanPham.create({ ten, sku, gia, thuong_hieu, hien_thi, mo_ta_ngan, mo_ta, thong_so_ky_thuat });

    // Liên kết với danh mục
    if (danh_muc_ids && Array.isArray(danh_muc_ids)) {
      for (const catId of danh_muc_ids) {
        await SanPhamDanhMuc.create({ san_pham_id: product.id, danh_muc_id: catId });
      }
    }

    // Tạo phiên bản mặc định để quản lý tồn kho
    await PhienBanSanPham.create({
      san_pham_id: product.id,
      sku: `${sku}-DEF`,
      ten: 'Mặc định',
      gia: gia,
      ton_kho: ton_kho || 0,
      hien_thi: 1
    });

    // Lưu các URL hình ảnh sản phẩm
    if (anh_san_pham && Array.isArray(anh_san_pham)) {
      for (let i = 0; i < anh_san_pham.length; i++) {
        if (anh_san_pham[i]) {
          await AnhSanPham.create({
            san_pham_id: product.id,
            url: anh_san_pham[i],
            thu_tu_hien_thi: i
          });
        }
      }
    }
    
    // Tự động đồng bộ sang WooCommerce trong nền (background)
    syncProductToWoo(product).catch(err => console.error("Auto-sync to WooCommerce failed:", err));

    res.json({ success: true, data: product, message: 'Tạo sản phẩm thành công' });
  } catch (error) {
    console.error('createProduct error:', error);
    res.status(500).json({ success: false, message: 'Lỗi server' });
  }
};

const updateProduct = async (req, res) => {
  try {
    const { id } = req.params;
    const { ten, sku, gia, thuong_hieu, hien_thi, mo_ta_ngan, mo_ta, thong_so_ky_thuat, danh_muc_ids, anh_san_pham, ton_kho } = req.body;
    const product = await SanPham.findByPk(id);
    if (!product) return res.status(404).json({ success: false, message: 'Không tìm thấy sản phẩm' });

    await product.update({ ten, sku, gia, thuong_hieu, hien_thi, mo_ta_ngan, mo_ta, thong_so_ky_thuat });

    // Cập nhật danh mục
    if (danh_muc_ids && Array.isArray(danh_muc_ids)) {
      await SanPhamDanhMuc.destroy({ where: { san_pham_id: id } });
      for (const catId of danh_muc_ids) {
        await SanPhamDanhMuc.create({ san_pham_id: id, danh_muc_id: catId });
      }
    }

    // Cập nhật tồn kho của phiên bản mặc định
    let defaultVariant = await PhienBanSanPham.findOne({ where: { san_pham_id: id } });
    if (defaultVariant) {
      await defaultVariant.update({ ton_kho: ton_kho || 0, gia: gia, sku: `${sku}-DEF` });
    } else {
      await PhienBanSanPham.create({
        san_pham_id: id,
        sku: `${sku}-DEF`,
        ten: 'Mặc định',
        gia: gia,
        ton_kho: ton_kho || 0,
        hien_thi: 1
      });
    }

    // Cập nhật hình ảnh sản phẩm
    if (anh_san_pham && Array.isArray(anh_san_pham)) {
      await AnhSanPham.destroy({ where: { san_pham_id: id } });
      for (let i = 0; i < anh_san_pham.length; i++) {
        if (anh_san_pham[i]) {
          await AnhSanPham.create({
            san_pham_id: id,
            url: anh_san_pham[i],
            thu_tu_hien_thi: i
          });
        }
      }
    }

    // Tự động đồng bộ cập nhật sang WooCommerce trong nền (background)
    syncProductToWoo(product).catch(err => console.error("Auto-sync to WooCommerce failed:", err));

    res.json({ success: true, data: product, message: 'Cập nhật thành công' });
  } catch (error) {
    console.error('updateProduct error:', error);
    res.status(500).json({ success: false, message: 'Lỗi server' });
  }
};

const deleteProduct = async (req, res) => {
  try {
    const { id } = req.params;
    const product = await SanPham.findByPk(id);
    if (!product) return res.status(404).json({ success: false, message: 'Không tìm thấy sản phẩm' });

    // Xóa các dữ liệu liên quan trước khi xóa sản phẩm (để tránh lỗi khóa ngoại)
    await AnhSanPham.destroy({ where: { san_pham_id: id } });
    await PhienBanSanPham.destroy({ where: { san_pham_id: id } });
    await DanhGiaSanPham.destroy({ where: { san_pham_id: id } });
    await SanPhamDanhMuc.destroy({ where: { san_pham_id: id } });
    await DanhSachGioHang.destroy({ where: { san_pham_id: id } });
    await DanhSachDonHang.destroy({ where: { san_pham_id: id } });
    await KhuyenMai.destroy({ where: { san_pham_id: id } });

    await product.destroy();
    res.json({ success: true, message: 'Xóa thành công' });
  } catch (error) {
    console.error('Lỗi khi xóa sản phẩm:', error);
    res.status(500).json({ success: false, message: 'Lỗi server: ' + error.message });
  }
};

module.exports = { 
  getProducts, getProductById, getCategories, getFeaturedProducts, getBrands,
  createProduct, updateProduct, deleteProduct,
  getAdminProducts,
};
