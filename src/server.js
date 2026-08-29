require('dotenv').config();
const express = require('express');
const cors = require('cors');
const http = require('http');
const { Server } = require('socket.io');
const { connectDB } = require('./config/database');

// ─── Khai báo các đường dẫn Routes ─────────────────────────────
const authRoutes = require('./routes/auth');
const productRoutes = require('./routes/products');
const cartRoutes = require('./routes/cart');
const orderRoutes = require('./routes/orders');
const chatbotRoutes = require('./routes/chatbot');

const app = express();
const server = http.createServer(app);

// ─── Thiết lập Socket.io (Thời gian thực) ─────────────────────
const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST'],
  },
});

io.on('connection', (socket) => {
  console.log('Socket connected:', socket.id);

  socket.on('join_session', (session_id) => {
    socket.join(session_id);
  });

  socket.on('disconnect', () => {
    console.log('Socket disconnected:', socket.id);
  });
});

// Gắn io vào app để sử dụng trong các controllers
app.set('io', io);

// ─── Cấu hình Middleware ──────────────────────────────────────
app.use(cors({
  origin: true, // Tự động chấp nhận origin của frontend (localhost hoặc IP LAN như 192.168.x.x)
  credentials: true,
}));
app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// ─── Đăng ký các API Routes ───────────────────────────────────
app.use('/api/auth', authRoutes);
app.use('/api/products', productRoutes);
app.use('/api/categories', require('./routes/products')); // Đường dẫn phụ danh mục
app.use('/api/cart', cartRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/chatbot', chatbotRoutes);
app.use('/api/admin', require('./routes/admin'));

// ─── Cấu hình thông tin cửa hàng công khai (Không cần đăng nhập) ──
app.get('/api/settings', async (req, res) => {
  try {
    const { CauHinhHeThong } = require('./models');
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
});

// ─── Banner quảng cáo công khai (Không cần đăng nhập) ──────────
app.get('/api/ads', async (req, res) => {
  try {
    const { QuangCao } = require('./models');
    const ads = await QuangCao.findAll({
      where: { trang_thai: 1 },
      order: [['thu_tu', 'ASC']],
    });
    res.json({ success: true, data: ads });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Lỗi server: ' + error.message });
  }
});

// ─── Lấy ngẫu nhiên mã giảm giá cho khách hàng khi thanh toán ─
app.get('/api/promotions/random', async (req, res) => {
  try {
    const { KhuyenMai, SanPham } = require('./models');
    const now = new Date();

    const allActive = await KhuyenMai.findAll({
      where: {
        trang_thai: 1,
      },
      include: [{ model: SanPham, as: 'san_pham', attributes: ['id', 'ten'] }],
    });

    const activePromos = allActive.filter(p => {
      const start = new Date(p.ngay_bat_dau);
      const end = new Date(p.ngay_ket_thuc);
      const notStartedYet = start.getTime() - now.getTime() > 5 * 60 * 1000;
      const expired = end.getTime() < now.getTime();
      return !notStartedYet && !expired;
    });

    if (!activePromos || activePromos.length === 0) {
      return res.json({ success: true, data: null });
    }

    // Lấy ngẫu nhiên 1 voucher đang hoạt động trong CSDL
    const randomIndex = Math.floor(Math.random() * activePromos.length);
    const chosen = activePromos[randomIndex];

    return res.json({
      success: true,
      data: {
        id: chosen.id,
        ma_code: chosen.ma_code,
        ten_chuong_trinh: chosen.ten_chuong_trinh,
        phan_tram_giam: chosen.phan_tram_giam ? parseFloat(chosen.phan_tram_giam) : null,
        so_tien_giam: chosen.so_tien_giam ? parseFloat(chosen.so_tien_giam) : null,
        don_toi_thieu: chosen.don_toi_thieu ? parseFloat(chosen.don_toi_thieu) : 0,
        san_pham: chosen.san_pham,
      },
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Lỗi server: ' + error.message });
  }
});

// ─── Áp dụng mã giảm giá voucher ──────────────────────────────
app.post('/api/promotions/apply', async (req, res) => {
  try {
    const { ma_code, cart_total } = req.body;
    if (!ma_code || !String(ma_code).trim()) {
      return res.status(400).json({ success: false, message: 'Vui lòng nhập mã voucher' });
    }

    const { KhuyenMai } = require('./models');
    const now = new Date();
    const cleanCode = String(ma_code).trim().toUpperCase();

    const promo = await KhuyenMai.findOne({
      where: {
        ma_code: cleanCode,
      },
    });

    if (!promo) {
      return res.status(404).json({ success: false, message: `Mã voucher "${cleanCode}" không tồn tại trên hệ thống.` });
    }

    if (promo.trang_thai !== 1) {
      return res.status(400).json({ success: false, message: 'Mã voucher này hiện đang tạm ẩn hoặc bị vô hiệu hóa.' });
    }

    const startDate = new Date(promo.ngay_bat_dau);
    const endDate = new Date(promo.ngay_ket_thuc);

    // Cho phép dung sai 5 phút nếu ngày bắt đầu vừa mới tạo
    if (startDate.getTime() - now.getTime() > 5 * 60 * 1000) {
      return res.status(400).json({ 
        success: false, 
        message: `Mã voucher chưa đến thời gian áp dụng (Bắt đầu từ ${startDate.toLocaleString('vi-VN')}).` 
      });
    }

    if (endDate.getTime() < now.getTime()) {
      return res.status(400).json({ 
        success: false, 
        message: `Mã voucher đã hết hạn sử dụng vào lúc ${endDate.toLocaleString('vi-VN')}.` 
      });
    }

    const minOrder = parseFloat(promo.don_toi_thieu || 0);
    const total = parseFloat(cart_total || 0);

    if (total < minOrder) {
      return res.status(400).json({
        success: false,
        message: `Đơn hàng tối thiểu để áp dụng mã này là ${minOrder.toLocaleString('vi-VN')} ₫ (Hiện tại: ${total.toLocaleString('vi-VN')} ₫).`
      });
    }

    let discountAmount = 0;
    if (promo.phan_tram_giam) {
      discountAmount = (total * parseFloat(promo.phan_tram_giam)) / 100;
    } else if (promo.so_tien_giam) {
      discountAmount = parseFloat(promo.so_tien_giam);
    }

    if (discountAmount > total) discountAmount = total;

    return res.json({
      success: true,
      data: {
        promo_id: promo.id,
        ma_code: promo.ma_code,
        ten_chuong_trinh: promo.ten_chuong_trinh,
        discount_amount: discountAmount,
        final_total: total - discountAmount,
      },
      message: 'Áp dụng mã giảm giá thành công!'
    });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Lỗi server: ' + error.message });
  }
});

// ─── Kiểm tra trạng thái máy chủ (Health Check) ───────────────
app.get('/api/health', (req, res) => {
  res.json({
    success: true,
    message: 'Tường PC solutions API đang hoạt động bình thường',
    timestamp: new Date().toISOString(),
    env: process.env.NODE_ENV,
  });
});

// ─── Xử lý đường dẫn không tồn tại (404 Not Found) ───────────
app.use((req, res) => {
  res.status(404).json({ success: false, message: 'Đường dẫn không tồn tại' });
});

// ─── Xử lý lỗi toàn cục hệ thống (Global Error Handler) ───────
app.use((err, req, res, next) => {
  console.error('Lỗi máy chủ chưa bắt được:', err);
  res.status(500).json({ success: false, message: 'Lỗi server nội bộ' });
});

// ─── Khởi động máy chủ Server ──────────────────────────────────
const PORT = process.env.PORT || 5000;

const start = async () => {
  await connectDB();

  try {
    const { sequelize } = require('./config/database');
    require('./models');

    // Không dùng alter: true vì DB cũ/legacy có thể gây lỗi foreign key khi schema đã tồn tại.
    // Chỉ đồng bộ an toàn: tạo mới nếu thiếu và không sửa cấu trúc hiện có.
    await sequelize.sync({ alter: false, force: false });

    const [promotionTable] = await sequelize.query("SHOW TABLES LIKE 'khuyen_mai'");
    if (!promotionTable || promotionTable.length === 0) {
      await sequelize.query(`
        CREATE TABLE khuyen_mai (
          id CHAR(36) NOT NULL,
          san_pham_id CHAR(36) NOT NULL,
          ma_code VARCHAR(50) NOT NULL UNIQUE,
          ten_chuong_trinh VARCHAR(255) NOT NULL,
          phan_tram_giam DECIMAL(5,2) NULL,
          so_tien_giam DECIMAL(12,2) NULL,
          don_toi_thieu DECIMAL(12,2) DEFAULT 0,
          gioi_han_voucher INT NOT NULL DEFAULT 500,
          ngay_bat_dau DATETIME NOT NULL,
          ngay_ket_thuc DATETIME NOT NULL,
          trang_thai TINYINT DEFAULT 1,
          tao_luc DATETIME DEFAULT CURRENT_TIMESTAMP,
          PRIMARY KEY (id),
          CONSTRAINT fk_khuyen_mai_san_pham
            FOREIGN KEY (san_pham_id) REFERENCES san_pham(id)
            ON DELETE CASCADE ON UPDATE CASCADE
        ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_general_ci;
      `);
      console.log('✅ Đã tạo bảng khuyen_mai mới');
    } else {
      // Migration: thêm các cột mới nếu bảng cũ chưa có
      const [columns] = await sequelize.query("SHOW COLUMNS FROM khuyen_mai");
      const columnNames = columns.map(c => c.Field);

      if (!columnNames.includes('gioi_han_voucher')) {
        await sequelize.query(
          "ALTER TABLE khuyen_mai ADD COLUMN gioi_han_voucher INT NOT NULL DEFAULT 500 AFTER don_toi_thieu"
        );
        console.log('✅ Migration: Đã thêm cột gioi_han_voucher vào bảng khuyen_mai');
      }

      if (!columnNames.includes('don_toi_thieu')) {
        await sequelize.query(
          "ALTER TABLE khuyen_mai ADD COLUMN don_toi_thieu DECIMAL(12,2) DEFAULT 0 AFTER so_tien_giam"
        );
        console.log('✅ Migration: Đã thêm cột don_toi_thieu vào bảng khuyen_mai');
      }
    }

    console.log('✅ Đã đồng bộ Database (safe sync)');

    // Migration: Đảm bảo cột thong_so_ky_thuat tồn tại trong bảng san_pham
    try {
      const [columns] = await sequelize.query("SHOW COLUMNS FROM san_pham");
      const columnNames = columns.map(c => c.Field);
      if (!columnNames.includes('thong_so_ky_thuat')) {
        await sequelize.query("ALTER TABLE san_pham ADD COLUMN thong_so_ky_thuat TEXT NULL AFTER mo_ta");
        console.log('✅ Migration: Đã thêm cột thong_so_ky_thuat vào bảng san_pham');
      }
    } catch (err) {
      console.error('Migration error on thong_so_ky_thuat of san_pham:', err);
    }

    // Migration: Đảm bảo cột hinh_anh_url của bảng quang_cao là LONGTEXT để chứa được ảnh base64 kích thước lớn
    try {
      const [[imgColumn]] = await sequelize.query("SHOW COLUMNS FROM quang_cao LIKE 'hinh_anh_url'");
      if (imgColumn && imgColumn.Type !== 'longtext') {
        await sequelize.query("ALTER TABLE quang_cao MODIFY COLUMN hinh_anh_url LONGTEXT NOT NULL");
        console.log('✅ Migration: Đã nâng cấp cột hinh_anh_url của bảng quang_cao lên LONGTEXT');
      }
    } catch (err) {
      console.error('Migration error on quang_cao hinh_anh_url:', err);
    }

    // Migration: Đảm bảo cột url của bảng anh_san_pham là LONGTEXT để chứa được ảnh base64 kích thước lớn
    try {
      const [[urlColumn]] = await sequelize.query("SHOW COLUMNS FROM anh_san_pham LIKE 'url'");
      if (urlColumn && urlColumn.Type !== 'longtext') {
        await sequelize.query("ALTER TABLE anh_san_pham MODIFY COLUMN url LONGTEXT NOT NULL");
        console.log('✅ Migration: Đã nâng cấp cột url của bảng anh_san_pham lên LONGTEXT');
      }
    } catch (err) {
      console.error('Migration error on anh_san_pham:', err);
    }

    // Migration: Đảm bảo cột ma_giam_gia_id tồn tại trong bảng danh_sach_don_hang để tránh lỗi Trigger
    try {
      const [columns] = await sequelize.query("SHOW COLUMNS FROM danh_sach_don_hang");
      const columnNames = columns.map(c => c.Field);
      if (!columnNames.includes('ma_giam_gia_id')) {
        await sequelize.query("ALTER TABLE danh_sach_don_hang ADD COLUMN ma_giam_gia_id CHAR(36) NULL AFTER phien_ban_id");
        console.log('✅ Migration: Đã thêm cột ma_giam_gia_id vào bảng danh_sach_don_hang');
      }
    } catch (err) {
      console.error('Migration error on ma_giam_gia_id of danh_sach_don_hang:', err);
    }

    // Migration: Đảm bảo cột an_nguoi_dung tồn tại trong bảng don_hang để hỗ trợ ẩn đơn phía người dùng
    try {
      const [columns] = await sequelize.query("SHOW COLUMNS FROM don_hang");
      const columnNames = columns.map(c => c.Field);
      if (!columnNames.includes('an_nguoi_dung')) {
        await sequelize.query("ALTER TABLE don_hang ADD COLUMN an_nguoi_dung TINYINT DEFAULT 0 AFTER trang_thai");
        console.log('✅ Migration: Đã thêm cột an_nguoi_dung vào bảng don_hang');
      }
    } catch (err) {
      console.error('Migration error on an_nguoi_dung of don_hang:', err);
    }

    // Migration: Tự động khởi tạo (seed) danh mục nếu bảng danh_muc đang trống
    try {
      const [categoriesCount] = await sequelize.query("SELECT COUNT(*) as count FROM danh_muc", { type: sequelize.QueryTypes.SELECT });
      if (categoriesCount && categoriesCount.count === 0) {
        console.log('🌱 Bảng danh_muc trống, đang tự động nạp dữ liệu mẫu...');
        const defaultCategories = [
          { ten: 'Máy tính hoàn chỉnh', slug: 'may-tinh' },
          { ten: 'Laptop', slug: 'laptop' },
          { ten: 'Màn hình', slug: 'man-hinh' },
          { ten: 'Bàn phím', slug: 'ban-phim' },
          { ten: 'Tai nghe', slug: 'tai-nghe' },
          { ten: 'Chuột', slug: 'chuot' },
          { ten: 'Linh kiện', slug: 'linh-kien' },
          { ten: 'Phụ kiện', slug: 'phu-kien' }
        ];
        for (const cat of defaultCategories) {
          await sequelize.query(
            "INSERT INTO danh_muc (id, ten, slug, mo_ta) VALUES (UUID(), :ten, :slug, :mo_ta)",
            { replacements: { ten: cat.ten, slug: cat.slug, mo_ta: `Danh mục ${cat.ten}` } }
          );
        }
        console.log('✅ Đã nạp xong danh mục mẫu vào cơ sở dữ liệu!');
      }
    } catch (err) {
      console.error('Migration error seeding categories:', err);
    }

    // ─── Migration: Đồng nhất collation toàn bộ bảng ─────────────────
    try {
      const dbName = process.env.DB_NAME;
      const [tables] = await sequelize.query(
        `SELECT TABLE_NAME FROM information_schema.TABLES
         WHERE TABLE_SCHEMA = '${dbName}'
           AND TABLE_TYPE = 'BASE TABLE'
           AND (TABLE_COLLATION != 'utf8mb4_unicode_ci' OR TABLE_COLLATION IS NULL)`
      );

      for (const row of tables) {
        const tbl = row.TABLE_NAME;
        await sequelize.query(
          `ALTER TABLE \`${tbl}\` CONVERT TO CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
        );
        console.log(`✅ Collation migration: đã chuẩn hóa bảng ${tbl}`);
      }

      if (tables.length === 0) {
        console.log('✅ Collation migration: tất cả bảng đã dùng utf8mb4_unicode_ci');
      }
    } catch (colErr) {
      console.warn('⚠️ Collation migration lỗi (không nghiêm trọng):', colErr.message);
    }

  } catch (error) {
    console.error('❌ Lỗi đồng bộ database:', error.message);
    console.warn('⚠️ Server vẫn khởi động, nhưng chức năng khuyến mãi có thể bị ảnh hưởng nếu schema MySQL đang lỗi.');
  }

  server.listen(PORT, () => {
    console.log('');
    console.log('╔══════════════════════════════════════╗');
    console.log('║   🚀 Tường PC solutions Backend Server         ║');
    console.log('╠══════════════════════════════════════╣');
    console.log('║  Port  : ' + PORT + '                         ║');
    console.log('║  Env   : ' + (process.env.NODE_ENV || 'development') + '              ║');
    console.log('║  API   : http://localhost:' + PORT + '/api  ║');
    console.log('╚══════════════════════════════════════╝');
    console.log('');
  });
};

start();
