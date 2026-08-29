const { DataTypes } = require('sequelize');
const { sequelize } = require('../config/database');

const NguoiDung = sequelize.define('NguoiDung', {
  id: {
    type: DataTypes.CHAR(36),
    primaryKey: true,
    defaultValue: DataTypes.UUIDV4,
  },
  email: { type: DataTypes.STRING(255), allowNull: false, unique: true },
  mat_khau_hash: { type: DataTypes.STRING(255), allowNull: false },
  ho_ten: { type: DataTypes.STRING(255), allowNull: true },
  dien_thoai: { type: DataTypes.STRING(50), allowNull: true },
  dia_chi: { type: DataTypes.TEXT, allowNull: true },
  vai_tro: { type: DataTypes.STRING(50), defaultValue: 'customer' },
  tao_luc: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
  cap_nhat_luc: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
}, { tableName: 'nguoi_dung', timestamps: false });

const DanhMuc = sequelize.define('DanhMuc', {
  id: { type: DataTypes.CHAR(36), primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  parent_id: { type: DataTypes.CHAR(36), allowNull: true },
  ten: { type: DataTypes.STRING(200), allowNull: false },
  slug: { type: DataTypes.STRING(200), allowNull: false, unique: true },
  mo_ta: { type: DataTypes.TEXT, allowNull: true },
  tao_luc: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
}, { tableName: 'danh_muc', timestamps: false });

const SanPham = sequelize.define('SanPham', {
  id: { type: DataTypes.CHAR(36), primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  sku: { type: DataTypes.STRING(100), allowNull: false, unique: true },
  ten: { type: DataTypes.STRING(500), allowNull: false },
  mo_ta_ngan: { type: DataTypes.STRING(500), allowNull: true },
  mo_ta: { type: DataTypes.TEXT, allowNull: true },
  thong_so_ky_thuat: { type: DataTypes.TEXT, allowNull: true },
  thuong_hieu: { type: DataTypes.STRING(150), allowNull: true },
  gia: { type: DataTypes.DECIMAL(12, 2), defaultValue: 0 },
  thue: { type: DataTypes.DECIMAL(5, 2), defaultValue: 0 },
  hien_thi: { type: DataTypes.TINYINT, defaultValue: 1 },
  tao_luc: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
  cap_nhat_luc: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
}, { tableName: 'san_pham', timestamps: false });

const PhienBanSanPham = sequelize.define('PhienBanSanPham', {
  id: { type: DataTypes.CHAR(36), primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  san_pham_id: { type: DataTypes.CHAR(36), allowNull: false },
  sku: { type: DataTypes.STRING(100), allowNull: false, unique: true },
  ten: { type: DataTypes.STRING(255), allowNull: true },
  gia: { type: DataTypes.DECIMAL(12, 2), defaultValue: 0 },
  ton_kho: { type: DataTypes.INTEGER, defaultValue: 0 },
  hien_thi: { type: DataTypes.TINYINT, defaultValue: 1 },
  tao_luc: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
  cap_nhat_luc: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
}, { tableName: 'phien_ban_san_pham', timestamps: false });

const AnhSanPham = sequelize.define('AnhSanPham', {
  id: { type: DataTypes.CHAR(36), primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  san_pham_id: { type: DataTypes.CHAR(36), allowNull: false },
  url: { type: DataTypes.TEXT('long'), allowNull: false },
  alt_text: { type: DataTypes.STRING(255), allowNull: true },
  thu_tu_hien_thi: { type: DataTypes.INTEGER, defaultValue: 0 },
}, { tableName: 'anh_san_pham', timestamps: false });

const SanPhamDanhMuc = sequelize.define('SanPhamDanhMuc', {
  san_pham_id: { type: DataTypes.CHAR(36), primaryKey: true },
  danh_muc_id: { type: DataTypes.CHAR(36), primaryKey: true },
}, { tableName: 'san_pham_danh_muc', timestamps: false });

const GioHang = sequelize.define('GioHang', {
  id: { type: DataTypes.CHAR(36), primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  nguoi_dung_id: { type: DataTypes.CHAR(36), allowNull: false },
  tao_luc: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
  cap_nhat_luc: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
}, { tableName: 'gio_hang', timestamps: false });

const DanhSachGioHang = sequelize.define('DanhSachGioHang', {
  id: { type: DataTypes.CHAR(36), primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  gio_hang_id: { type: DataTypes.CHAR(36), allowNull: false },
  san_pham_id: { type: DataTypes.CHAR(36), allowNull: false },
  phien_ban_id: { type: DataTypes.CHAR(36), allowNull: true },
  so_luong: { type: DataTypes.INTEGER, defaultValue: 1 },
  gia_tai_thoi_diem: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
}, { tableName: 'danh_sach_gio_hang', timestamps: false });

const DonHang = sequelize.define('DonHang', {
  id: { type: DataTypes.CHAR(36), primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  nguoi_dung_id: { type: DataTypes.CHAR(36), allowNull: false },
  ma_don_hang: { type: DataTypes.STRING(100), allowNull: false, unique: true },
  trang_thai: { type: DataTypes.STRING(50), defaultValue: 'cho_xu_ly' },
  an_nguoi_dung: { type: DataTypes.TINYINT, defaultValue: 0 },
  thong_tin_thanh_toan: {
    type: DataTypes.JSON,
    allowNull: true,
    get() {
      const value = this.getDataValue('thong_tin_thanh_toan');
      if (typeof value === 'string') {
        try { return JSON.parse(value); } catch (e) { return value; }
      }
      return value;
    }
  },
  tao_luc: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
  cap_nhat_luc: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
}, { tableName: 'don_hang', timestamps: false });

const DanhSachDonHang = sequelize.define('DanhSachDonHang', {
  id: { type: DataTypes.CHAR(36), primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  don_hang_id: { type: DataTypes.CHAR(36), allowNull: false },
  san_pham_id: { type: DataTypes.CHAR(36), allowNull: false },
  phien_ban_id: { type: DataTypes.CHAR(36), allowNull: true },
  ma_giam_gia_id: { type: DataTypes.CHAR(36), allowNull: true },
  sku: { type: DataTypes.STRING(100), allowNull: false },
  ten: { type: DataTypes.STRING(500), allowNull: false },
  so_luong: { type: DataTypes.INTEGER, defaultValue: 1 },
  don_gia: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
  thanh_tien: { type: DataTypes.DECIMAL(12, 2), allowNull: false },
}, { tableName: 'danh_sach_don_hang', timestamps: false });

const PhienChat = sequelize.define('PhienChat', {
  id: { type: DataTypes.CHAR(36), primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  nguoi_dung_id: { type: DataTypes.CHAR(36), allowNull: true },
  bat_dau: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
  ket_thuc: { type: DataTypes.DATE, allowNull: true },
}, { tableName: 'phien_chat', timestamps: false });

const TinNhanChat = sequelize.define('TinNhanChat', {
  id: { type: DataTypes.CHAR(36), primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  phien_id: { type: DataTypes.CHAR(36), allowNull: false },
  nguoi_gui: { type: DataTypes.STRING(50), allowNull: false },
  van_ban: { type: DataTypes.TEXT, allowNull: false },
  cau_tra_loi_cho_id: { type: DataTypes.CHAR(36), allowNull: true },
  attribute1: { type: DataTypes.STRING(255), allowNull: true },
  attribute2: { type: DataTypes.STRING(255), allowNull: true },
  tao_luc: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
}, { tableName: 'tin_nhan_chat', timestamps: false });

const DanhGiaSanPham = sequelize.define('DanhGiaSanPham', {
  id: { type: DataTypes.CHAR(36), primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  san_pham_id: { type: DataTypes.CHAR(36), allowNull: false },
  nguoi_dung_id: { type: DataTypes.CHAR(36), allowNull: true },
  danh_gia: { type: DataTypes.INTEGER, allowNull: false },
  tieu_de: { type: DataTypes.STRING(255), allowNull: true },
  noi_dung: { type: DataTypes.STRING(1000), allowNull: true },
  tao_luc: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
}, { tableName: 'danh_gia_san_pham', timestamps: false });

const KhuyenMai = sequelize.define('KhuyenMai', {
  id: { type: DataTypes.CHAR(36), primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  san_pham_id: { type: DataTypes.CHAR(36), allowNull: true },
  ma_code: { type: DataTypes.STRING(50), allowNull: false, unique: true },
  ten_chuong_trinh: { type: DataTypes.STRING(255), allowNull: false },
  phan_tram_giam: { type: DataTypes.DECIMAL(5, 2), allowNull: true },
  so_tien_giam: { type: DataTypes.DECIMAL(12, 2), allowNull: true },
  don_toi_thieu: { type: DataTypes.DECIMAL(12, 2), defaultValue: 0 },
  gioi_han_voucher: { type: DataTypes.INTEGER, allowNull: false, defaultValue: 500 },
  ngay_bat_dau: { type: DataTypes.DATE, allowNull: false },
  ngay_ket_thuc: { type: DataTypes.DATE, allowNull: false },
  trang_thai: { type: DataTypes.TINYINT, defaultValue: 1 },
  tao_luc: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
}, { tableName: 'khuyen_mai', timestamps: false });

const QuangCao = sequelize.define('QuangCao', {
  id: { type: DataTypes.CHAR(36), primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  tieu_de: { type: DataTypes.STRING(255), allowNull: false },
  hinh_anh_url: { type: DataTypes.TEXT, allowNull: false },
  lien_ket: { type: DataTypes.STRING(500), allowNull: true },
  vi_tri: { type: DataTypes.STRING(50), defaultValue: 'home_banner' },
  thu_tu: { type: DataTypes.INTEGER, defaultValue: 0 },
  trang_thai: { type: DataTypes.TINYINT, defaultValue: 1 },
  tao_luc: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
}, { tableName: 'quang_cao', timestamps: false });

const CauHinhHeThong = sequelize.define('CauHinhHeThong', {
  id: { type: DataTypes.CHAR(36), primaryKey: true, defaultValue: DataTypes.UUIDV4 },
  ten_cua_hang: { type: DataTypes.STRING(255), allowNull: false },
  so_dien_thoai: { type: DataTypes.STRING(50), allowNull: true },
  email: { type: DataTypes.STRING(255), allowNull: true },
  dia_chi: { type: DataTypes.TEXT, allowNull: true },
  logo_url: { type: DataTypes.TEXT, allowNull: true },
  mo_ta: { type: DataTypes.TEXT, allowNull: true },
  chinh_sach: { type: DataTypes.TEXT, allowNull: true },
  cap_nhat_luc: { type: DataTypes.DATE, defaultValue: DataTypes.NOW },
}, { tableName: 'cau_hinh_he_thong', timestamps: false });

// ─── Khai báo quan hệ liên kết giữa các bảng (Associations) ────
SanPham.hasMany(AnhSanPham, { foreignKey: 'san_pham_id', as: 'anh_san_pham' });
AnhSanPham.belongsTo(SanPham, { foreignKey: 'san_pham_id' });

SanPham.hasMany(PhienBanSanPham, { foreignKey: 'san_pham_id', as: 'phien_ban' });
PhienBanSanPham.belongsTo(SanPham, { foreignKey: 'san_pham_id' });

SanPham.hasMany(DanhGiaSanPham, { foreignKey: 'san_pham_id', as: 'danh_gia' });
DanhGiaSanPham.belongsTo(SanPham, { foreignKey: 'san_pham_id' });
SanPham.hasMany(KhuyenMai, { foreignKey: 'san_pham_id', as: 'khuyen_mai' });
KhuyenMai.belongsTo(SanPham, { foreignKey: 'san_pham_id', as: 'san_pham' });

SanPham.belongsToMany(DanhMuc, { through: SanPhamDanhMuc, foreignKey: 'san_pham_id', as: 'danh_muc' });
DanhMuc.belongsToMany(SanPham, { through: SanPhamDanhMuc, foreignKey: 'danh_muc_id', as: 'san_pham' });

NguoiDung.hasOne(GioHang, { foreignKey: 'nguoi_dung_id', as: 'gio_hang' });
GioHang.belongsTo(NguoiDung, { foreignKey: 'nguoi_dung_id' });

GioHang.hasMany(DanhSachGioHang, { foreignKey: 'gio_hang_id', as: 'items' });
DanhSachGioHang.belongsTo(GioHang, { foreignKey: 'gio_hang_id' });
DanhSachGioHang.belongsTo(SanPham, { foreignKey: 'san_pham_id', as: 'san_pham' });
DanhSachGioHang.belongsTo(PhienBanSanPham, { foreignKey: 'phien_ban_id', as: 'phien_ban' });

NguoiDung.hasMany(DonHang, { foreignKey: 'nguoi_dung_id', as: 'don_hang' });
DonHang.belongsTo(NguoiDung, { foreignKey: 'nguoi_dung_id', as: 'nguoi_dung' });

DonHang.hasMany(DanhSachDonHang, { foreignKey: 'don_hang_id', as: 'items' });
DanhSachDonHang.belongsTo(DonHang, { foreignKey: 'don_hang_id' });

PhienChat.hasMany(TinNhanChat, { foreignKey: 'phien_id', as: 'tin_nhan' });
TinNhanChat.belongsTo(PhienChat, { foreignKey: 'phien_id' });

NguoiDung.hasMany(PhienChat, { foreignKey: 'nguoi_dung_id', as: 'phien_chat' });
PhienChat.belongsTo(NguoiDung, { foreignKey: 'nguoi_dung_id', as: 'nguoi_dung' });

module.exports = {
  NguoiDung, DanhMuc, SanPham, PhienBanSanPham, AnhSanPham,
  SanPhamDanhMuc, GioHang, DanhSachGioHang, DonHang, DanhSachDonHang,
  PhienChat, TinNhanChat, DanhGiaSanPham, KhuyenMai, QuangCao, CauHinhHeThong
};
