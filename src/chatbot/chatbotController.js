const { Op } = require('sequelize');
const {
  SanPham, AnhSanPham, PhienBanSanPham, DanhMuc,
  SanPhamDanhMuc, PhienChat, TinNhanChat, DonHang, DanhSachDonHang,
  CauHinhHeThong
} = require('../models');

// ============================================================
// Tường PC Solutions AI Chatbot
// Dữ liệu động 100% từ Database MySQL
// ============================================================

const vnd = (n) => parseInt(n || 0).toLocaleString('vi-VN') + 'đ';

/** Lấy thông tin cấu hình cửa hàng động từ CSDL */
const getStoreConfig = async () => {
  try {
    const config = await CauHinhHeThong.findOne();
    return {
      hotline: config?.so_dien_thoai || '0917607326',
      email: config?.email || 'hochituong645@gmail.com',
      dia_chi: config?.dia_chi || 'Cái Răng, Cần Thơ',
      ten_cua_hang: config?.ten_cua_hang || 'Tường PC Solutions',
      chinh_sach: config?.chinh_sach || 'Bảo hành chính hãng 12 - 36 tháng, đổi trả trong 7 ngày',
    };
  } catch {
    return {
      hotline: '0917607326',
      email: 'hochituong645@gmail.com',
      dia_chi: 'Cái Răng, Cần Thơ',
      ten_cua_hang: 'Tường PC Solutions',
      chinh_sach: 'Bảo hành chính hãng 12 - 36 tháng, đổi trả trong 7 ngày',
    };
  }
};

// ── Helpers lấy sản phẩm từ Database ──────────────────────────

/** Lấy sản phẩm với ảnh + phiên bản (tồn kho, giá) */
const getProducts = async (where = {}, limit = 5) => {
  try {
    const products = await SanPham.findAll({
      where: { hien_thi: 1, ...where },
      include: [
        { model: AnhSanPham, as: 'anh_san_pham', limit: 1, attributes: ['url'] },
        {
          model: PhienBanSanPham, as: 'phien_ban',
          where: { hien_thi: 1 },
          required: false,
          attributes: ['gia', 'ton_kho'],
        },
      ],
      order: [['tao_luc', 'DESC']],
      limit,
    });
    return products;
  } catch (error) {
    console.error('getProducts error:', error);
    return [];
  }
};

/** Format sản phẩm cho Chat Widget UI */
const formatProduct = (p) => {
  const phienBan = p.phien_ban?.[0];
  const gia = phienBan ? parseFloat(phienBan.gia) : parseFloat(p.gia);
  const tonKho = phienBan ? phienBan.ton_kho : null;
  return {
    id: p.id,
    ten: p.ten,
    gia,
    anh: p.anh_san_pham?.[0]?.url || null,
    thuong_hieu: p.thuong_hieu || 'Chính hãng',
    ton_kho: tonKho,
  };
};

/** Tìm theo từ khóa (tên, mô tả, thương hiệu) */
const searchByKeyword = async (keyword, limit = 5) => {
  const kw = `%${keyword.trim()}%`;
  return getProducts({
    [Op.or]: [
      { ten: { [Op.like]: kw } },
      { mo_ta_ngan: { [Op.like]: kw } },
      { mo_ta: { [Op.like]: kw } },
      { thuong_hieu: { [Op.like]: kw } },
    ],
  }, limit);
};

/** Tìm theo khoảng giá */
const searchByPriceRange = async (min, max, keyword = '', limit = 5) => {
  const where = { gia: {} };
  if (min !== null) where.gia[Op.gte] = min;
  if (max !== null) where.gia[Op.lte] = max;
  if (keyword) {
    where[Op.or] = [
      { ten: { [Op.like]: `%${keyword}%` } },
      { thuong_hieu: { [Op.like]: `%${keyword}%` } },
    ];
  }
  return getProducts(where, limit);
};

// ── Phân tích ngân sách từ tin nhắn ──────────────────────────
const parseBudget = (msg) => {
  const lowerMsg = msg.toLowerCase();

  const underMatch = lowerMsg.match(/d[uưứừửữự]i\s*(\d+[\.,]?\d*)\s*(tr[iị]?u?|tr\b|m\b|k\b)/i);
  const aroundMatch = lowerMsg.match(/(?:t[aầ]m|kho[aả]ng|kho[aả]ng t[aầ]m)\s*(\d+[\.,]?\d*)\s*(tr[iị]?u?|tr\b|m\b|k\b)/i);
  const rangeMatch = lowerMsg.match(/t[uừ]\s*(\d+[\.,]?\d*)\s*(?:tr[iị]?u?|tr\b|m\b)?\s*[-–đến]+\s*(\d+[\.,]?\d*)\s*(tr[iị]?u?|tr\b|m\b)/i);
  const aboveMatch = lowerMsg.match(/tr[eê]n\s*(\d+[\.,]?\d*)\s*(tr[iị]?u?|tr\b|m\b)/i);
  const rawMatch = lowerMsg.match(/(\d+[\.,]?\d*)\s*(tr[iị]?u?|tr\b)/i);

  const toVND = (n, unit) => {
    const val = parseFloat(String(n).replace(',', '.'));
    if (unit && unit.toLowerCase().startsWith('k')) return val * 1_000;
    return val * 1_000_000;
  };

  if (rangeMatch) return { min: toVND(rangeMatch[1]), max: toVND(rangeMatch[2]) };
  if (underMatch) return { min: null, max: toVND(underMatch[1], underMatch[2]) };
  if (aroundMatch) {
    const val = toVND(aroundMatch[1], aroundMatch[2]);
    return { min: val * 0.75, max: val * 1.25 };
  }
  if (aboveMatch) return { min: toVND(aboveMatch[1]), max: null };
  if (rawMatch) {
    const val = toVND(rawMatch[1]);
    return { min: val * 0.75, max: val * 1.25 };
  }
  return null;
};

// ── Phân tích từ khóa sản phẩm ───────────────────────────────
const PRODUCT_KEYWORDS = {
  laptop: ['laptop', 'máy tính xách tay', 'notebook', 'macbook', 'lap'],
  'màn hình': ['màn hình', 'monitor', 'display', 'screen', 'màn'],
  chuột: ['chuột', 'mouse'],
  'bàn phím': ['bàn phím', 'keyboard', 'phím', 'keycap'],
  'tai nghe': ['tai nghe', 'headphone', 'headset', 'earphone', 'airpod', 'tai'],
  'máy tính': ['máy tính', 'pc', 'case pc', 'bộ máy tính', 'thùng máy', 'workstation'],
  cpu: ['cpu', 'bộ vi xử lý', 'processor', 'core i', 'ryzen'],
  ram: ['ram', 'bộ nhớ trong', 'ddr4', 'ddr5'],
  ssd: ['ssd', 'ổ cứng', 'nvme', 'hdd', 'ổ lưu trữ'],
  vga: ['vga', 'gpu', 'card đồ họa', 'card màn hình', 'rtx', 'gtx', 'rx '],
  mainboard: ['mainboard', 'bo mạch chủ', 'motherboard', 'main'],
  nguồn: ['nguồn', 'psu', 'power supply'],
  case: ['case', 'vỏ case', 'vỏ máy tính'],
  webcam: ['webcam', 'camera'],
};

const detectProductType = (msg) => {
  const lower = msg.toLowerCase();
  for (const [type, keywords] of Object.entries(PRODUCT_KEYWORDS)) {
    if (keywords.some(k => lower.includes(k))) return type;
  }
  return null;
};

const BRAND_LIST = ['dell', 'asus', 'acer', 'lenovo', 'hp', 'apple', 'msi', 'samsung',
  'lg', 'sony', 'logitech', 'razer', 'corsair', 'kingston', 'western digital',
  'seagate', 'intel', 'amd', 'nvidia', 'gigabyte', 'zotac', 'akko', 'dareu', 'edra', 'e-dra'];

const detectBrand = (msg) => {
  const lower = msg.toLowerCase();
  return BRAND_LIST.find(b => lower.includes(b)) || null;
};

// ── USE CASE HANDLERS ─────────────────────────────────────────

/** 1. Tìm kiếm và tư vấn thông tin sản phẩm */
const handleSearch = async (msg, _user) => {
  const store = await getStoreConfig();
  const budget = parseBudget(msg);
  const productType = detectProductType(msg);
  const brand = detectBrand(msg);

  let keyword = msg.toLowerCase()
    .replace(/(?:tìm|có|bán|mua|cho tôi|cho mình|muốn|cần|xem|giới thiệu|show|find|tư vấn|gợi ý)\s*/gi, '')
    .replace(/(?:dưới|trên|tầm|khoảng|từ)\s*\d+[\.,]?\d*\s*(?:triệu|tr|m|k)\b/gi, '')
    .trim();

  const searchKey = productType || brand || keyword || '';

  let products = [];
  if (budget) {
    products = await searchByPriceRange(budget.min, budget.max, searchKey, 5);
    if (products.length === 0 && searchKey) {
      products = await searchByPriceRange(budget.min, budget.max, '', 5);
    }
  } else if (searchKey) {
    products = await searchByKeyword(searchKey, 5);
  }

  // Nếu không tìm thấy, lấy sản phẩm nổi bật + gợi ý liên hệ hotline
  if (products.length === 0) {
    const featured = await getProducts({}, 4);
    return {
      type: 'products',
      message: `Chưa tìm thấy sản phẩm khớp hoàn toàn với "${msg}".\n\nGợi ý một số thiết bị bán chạy tại cửa hàng:\nĐể được tư vấn cấu hình chính xác theo nhu cầu, bạn vui lòng gọi hoặc liên hệ Zalo Hotline: ${store.hotline} để nhân viên hỗ trợ ngay.`,
      products: featured.map(formatProduct),
    };
  }

  const budgetText = budget
    ? (budget.min && budget.max
      ? ` trong tầm giá ${vnd(budget.min)} - ${vnd(budget.max)}`
      : budget.max
      ? ` dưới ${vnd(budget.max)}`
      : ` trên ${vnd(budget.min)}`)
    : '';

  return {
    type: 'products',
    message: `Danh sách ${products.length} sản phẩm${searchKey ? ` "${searchKey}"` : ''}${budgetText} tại cửa hàng:\n\nBạn có thể bấm vào sản phẩm để xem chi tiết hoặc liên hệ Hotline ${store.hotline} để được tư vấn thêm.`,
    products: products.map(formatProduct),
  };
};

/** 2. Tư vấn theo ngân sách */
const handleBudgetAdvice = async (msg, _user) => {
  const store = await getStoreConfig();
  const budget = parseBudget(msg);
  const productType = detectProductType(msg);

  if (!budget) {
    return {
      type: 'text',
      message: `Bạn có ngân sách khoảng bao nhiêu để nhân viên tư vấn cấu hình phù hợp nhất?\n\nVí dụ: "Tầm 15 triệu", "Dưới 10 triệu", "Từ 20-30 triệu"\nHoặc gọi ngay Hotline ${store.hotline} để được báo giá trực tiếp.`,
    };
  }

  const products = await searchByPriceRange(budget.min, budget.max, productType || '', 5);

  if (products.length === 0) {
    const fallback = await getProducts({}, 4);
    return {
      type: 'products',
      message: `Hiện tại chưa có sản phẩm đúng mức giá yêu cầu. Gợi ý các sản phẩm đang có sẵn tại cửa hàng:\nBạn liên hệ Hotline ${store.hotline} để được nhân viên hỗ trợ báo giá và tư vấn cấu hình riêng.`,
      products: fallback.map(formatProduct),
    };
  }

  const budgetLabel = budget.min && budget.max
    ? `${vnd(budget.min)} - ${vnd(budget.max)}`
    : budget.max ? `dưới ${vnd(budget.max)}` : `trên ${vnd(budget.min)}`;

  return {
    type: 'products',
    message: `Gợi ý ${products.length} sản phẩm${productType ? ` ${productType}` : ''} trong tầm giá ${budgetLabel}:`,
    products: products.map(formatProduct),
  };
};

/** 3. Tư vấn theo mục đích sử dụng */
const PURPOSE_CONFIG = {
  gaming: {
    patterns: ['gaming', 'game', 'chơi game', 'fps', 'esport', 'lol', 'valorant', 'csgo', 'gta'],
    keyword: 'gaming',
    title: 'Cấu hình Gaming / Chơi Game',
    specs: 'CPU Core i5 / Ryzen 5 trở lên, RAM tối thiểu 16GB, Card đồ họa rời (RTX 3050 / 4060 trở lên), Màn hình tần số quét 144Hz - 240Hz.',
    priceHint: '15.000.000đ - 35.000.000đ',
  },
  'văn phòng': {
    patterns: ['văn phòng', 'van phong', 'office', 'làm việc', 'học tập', 'học sinh', 'sinh viên', 'kế toán'],
    keyword: 'văn phòng',
    title: 'Thiết bị Văn phòng & Học tập',
    specs: 'Thiết kế mỏng nhẹ, pin bền, CPU Core i3 / i5, RAM 8GB - 16GB, Ổ cứng SSD khởi động nhanh, màn hình chống lóa IPS.',
    priceHint: '8.000.000đ - 18.000.000đ',
  },
  'đồ họa': {
    patterns: ['đồ họa', 'do hoa', 'design', 'thiết kế', 'photoshop', 'render', 'video', 'chỉnh sửa', 'autocad', '3d'],
    keyword: 'đồ họa',
    title: 'Cấu hình Đồ họa & Thiết kế / Render',
    specs: 'CPU hiệu năng cao (Core i7 / i9, Ryzen 7), RAM 16GB - 64GB, Card đồ họa RTX mạnh mẽ, Màn hình chuẩn màu 100% sRGB / DCI-P3.',
    priceHint: '20.000.000đ - 50.000.000đ',
  },
  'lập trình': {
    patterns: ['lập trình', 'lap trinh', 'code', 'developer', 'dev', 'cntt', 'it'],
    keyword: 'laptop',
    title: 'Thiết bị cho Lập trình viên / Coder',
    specs: 'CPU đa nhân mạnh mẽ, RAM 16GB - 32GB (chạy Docker/máy ảo), Bàn phím cơ gõ êm, Màn hình độ phân giải cao bảo vệ mắt.',
    priceHint: '16.000.000đ - 32.000.000đ',
  },
};

const handlePurposeAdvice = async (msg, _user) => {
  const store = await getStoreConfig();
  const lower = msg.toLowerCase();
  let matched = null;

  for (const [, cfg] of Object.entries(PURPOSE_CONFIG)) {
    if (cfg.patterns.some(p => lower.includes(p))) {
      matched = cfg;
      break;
    }
  }

  if (!matched) {
    return {
      type: 'text',
      message: `Bạn đang tìm thiết bị phục vụ mục đích gì?\n\n- Chơi game / Gaming\n- Văn phòng / Học tập\n- Thiết kế đồ họa / Render\n- Lập trình / Viết code\n\nHoặc liên hệ Hotline ${store.hotline} để được nhân viên tư vấn trực tiếp.`,
    };
  }

  let products = await searchByKeyword(matched.keyword, 5);
  if (products.length === 0) {
    products = await getProducts({}, 5);
  }

  const adviceText = `Tư vấn ${matched.title}:\n\nTiêu chuẩn cấu hình: ${matched.specs}\nTầm giá khuyến nghị: ${matched.priceHint}\n\nDanh sách sản phẩm phù hợp:`;

  return {
    type: 'products',
    message: adviceText,
    products: products.map(formatProduct),
  };
};

/** 4. Chuyển cho nhân viên tư vấn / Hotline */
const handleHumanConsultant = async () => {
  const store = await getStoreConfig();
  return {
    type: 'text',
    message: `THÔNG TIN LIÊN HỆ NHÂN VIÊN TƯ VẤN:\n\nQuý khách vui lòng liên hệ trực tiếp với chuyên viên tư vấn của ${store.ten_cua_hang} qua:\n\n- Hotline / Zalo: ${store.hotline} (Hỗ trợ 24/7)\n- Email: ${store.email}\n- Địa chỉ: ${store.dia_chi}\n- Thời gian làm việc: 8:00 - 21:30 (Cả Thứ 7 và Chủ Nhật)\n\nChuyên viên sẽ hỗ trợ giải đáp mọi thắc mắc về kỹ thuật, báo giá cấu hình và chính sách bảo hành.`,
  };
};

/** 5. Hỏi giá sản phẩm */
const handleAskPrice = async (msg, _user) => {
  const store = await getStoreConfig();
  const productType = detectProductType(msg);
  const brand = detectBrand(msg);
  const keyword = msg.toLowerCase()
    .replace(/giá|bao nhiêu|bao nhieu|tiền|của|cái|chiếc|là|bằng|mua/g, '')
    .trim();

  const searchKey = brand || productType || keyword;
  if (!searchKey || searchKey.length < 2) {
    return {
      type: 'text',
      message: `Bạn muốn tham khảo giá sản phẩm nào?\nVí dụ: "Giá laptop Asus", "Màn hình Dell bao nhiêu"\nHoặc liên hệ Hotline ${store.hotline} để nhận báo giá ưu đãi hôm nay.`,
    };
  }

  const products = await searchByKeyword(searchKey, 5);
  if (products.length === 0) {
    const featured = await getProducts({}, 4);
    return {
      type: 'products',
      message: `Hiện chưa có giá cụ thể cho "${searchKey}". Mời bạn tham khảo các sản phẩm nổi bật hoặc gọi Hotline ${store.hotline} để được báo giá trực tiếp:`,
      products: featured.map(formatProduct),
    };
  }

  return {
    type: 'products',
    message: `Báo giá các sản phẩm "${searchKey}" đang bán tại shop:`,
    products: products.map(formatProduct),
  };
};

/** 6. Kiểm tra tồn kho */
const handleCheckStock = async (msg, _user) => {
  const store = await getStoreConfig();
  const keyword = msg.toLowerCase().replace(/còn hàng|hết hàng|tồn kho|còn không|có sẵn/g, '').trim();
  const searchKey = detectProductType(msg) || detectBrand(msg) || keyword;

  const products = searchKey ? await searchByKeyword(searchKey, 5) : await getProducts({}, 5);
  if (products.length === 0) {
    return {
      type: 'text',
      message: `Để kiểm tra tình trạng kho hàng chi tiết cho "${searchKey || 'sản phẩm'}", bạn vui lòng gọi Hotline ${store.hotline} để nhân viên kiểm tra kho ngay.`,
    };
  }

  return {
    type: 'products',
    message: `Tình trạng hàng có sẵn tại kho ${store.ten_cua_hang}:`,
    products: products.map(formatProduct),
  };
};

/** 7. Sản phẩm nổi bật / Mới nhất */
const handleFeatured = async () => {
  const store = await getStoreConfig();
  const products = await getProducts({}, 5);
  return {
    type: 'products',
    message: `Top các sản phẩm công nghệ nổi bật và bán chạy nhất tại ${store.ten_cua_hang}:`,
    products: products.map(formatProduct),
  };
};

/** 8. Tra cứu đơn hàng */
const handleOrder = async (_msg, user) => {
  const store = await getStoreConfig();
  if (!user) {
    return {
      type: 'text',
      message: `Để tra cứu đơn hàng tự động, bạn cần đăng nhập tài khoản tại mục Đăng nhập.\n\nNếu cần tra cứu nhanh theo số điện thoại, bạn gọi ngay Hotline ${store.hotline}.`,
    };
  }

  const orders = await DonHang.findAll({
    where: { 
      nguoi_dung_id: user.id,
      [Op.or]: [
        { an_nguoi_dung: 0 },
        { an_nguoi_dung: null }
      ]
    },
    include: [{ model: DanhSachDonHang, as: 'items', attributes: ['ten', 'so_luong', 'thanh_tien'] }],
    order: [['tao_luc', 'DESC']],
    limit: 3,
  });

  if (orders.length === 0) {
    return {
      type: 'text',
      message: 'Bạn chưa có đơn hàng nào tại cửa hàng. Hãy ghé thăm trang Sản phẩm để chọn mua.',
    };
  }

  const STATUS = {
    cho_xu_ly: 'Chờ xử lý',
    dang_xu_ly: 'Đang xử lý',
    dang_giao: 'Đang giao hàng',
    da_giao: 'Đã giao thành công',
    da_huy: 'Đã hủy',
  };

  const list = orders.map(o => {
    const total = o.items?.reduce((s, i) => s + parseFloat(i.thanh_tien), 0) || 0;
    return `- Mã: ${o.ma_don_hang} | Trạng thái: ${STATUS[o.trang_thai] || o.trang_thai} | ${vnd(total)}`;
  }).join('\n');

  return {
    type: 'text',
    message: `Thông tin các đơn hàng gần đây của bạn:\n\n${list}\n\nXem chi tiết tại mục Đơn hàng hoặc gọi Hotline ${store.hotline} nếu cần hỗ trợ.`,
  };
};

// ── DANH SÁCH INTENTS ─────────────────────────────────────────

const INTENTS = [
  {
    name: 'gap_nhan_vien',
    patterns: [
      'nhân viên', 'tư vấn viên', 'gặp người', 'người thật', 'hotline', 'gọi điện',
      'số điện thoại', 'sdt', 'liên hệ nhân viên', 'hỗ trợ trực tiếp', 'kỹ thuật viên',
      'chăm sóc khách hàng', 'cskh', 'chuyên viên'
    ],
    handler: handleHumanConsultant,
  },
  {
    name: 'chao_hoi',
    patterns: ['xin chào', 'hello', 'hi', 'chào', 'hey', 'alo', 'bạn ơi', 'shop ơi', 'ad ơi'],
    handler: async () => {
      const store = await getStoreConfig();
      return {
        type: 'text',
        message: `Xin chào quý khách! Tôi là TechBot - Trợ lý tư vấn tự động của ${store.ten_cua_hang}.\n\nTôi có thể hỗ trợ bạn:\n- Gợi ý cấu hình PC, Laptop theo nhu cầu\n- Tìm kiếm sản phẩm theo mức giá\n- Báo giá linh kiện, phụ kiện máy tính\n- Tra cứu tình trạng đơn hàng\n- Kết nối nhân viên tư vấn qua Hotline: ${store.hotline}\n\nBạn cần tư vấn sản phẩm nào hôm nay?`,
      };
    },
  },
  {
    name: 'cam_on',
    patterns: ['cảm ơn', 'cam on', 'thanks', 'thank you', 'tuyệt', 'ok rồi', 'được rồi', 'cám ơn'],
    handler: async () => {
      const store = await getStoreConfig();
      return {
        type: 'text',
        message: `Rất vui được hỗ trợ bạn.\n\nNếu cần tư vấn thêm bất kỳ điều gì hoặc cần hỗ trợ gấp, bạn cứ gọi Hotline ${store.hotline}. Chúc bạn một ngày tốt lành!`,
      };
    },
  },
  {
    name: 'tam_biet',
    patterns: ['tạm biệt', 'bye', 'goodbye', 'thôi nhé', 'hẹn gặp lại'],
    handler: async () => {
      const store = await getStoreConfig();
      return {
        type: 'text',
        message: `Tạm biệt bạn! Cảm ơn bạn đã ghé thăm ${store.ten_cua_hang}.\nHotline hỗ trợ: ${store.hotline}. Hẹn gặp lại bạn!`,
      };
    },
  },
  {
    name: 'noi_bat',
    patterns: ['nổi bật', 'hot', 'bán chạy', 'phổ biến', 'nhiều người mua', 'mới nhất', 'hàng mới', 'gợi ý'],
    handler: handleFeatured,
  },
  {
    name: 'ton_kho',
    patterns: ['còn hàng', 'hết hàng', 'tồn kho', 'còn không', 'có sẵn', 'in stock'],
    handler: handleCheckStock,
  },
  {
    name: 'tu_van_muc_dich',
    patterns: ['gaming', 'game', 'văn phòng', 'office', 'đồ họa', 'design', 'lập trình', 'code', 'học sinh', 'sinh viên', 'render', 'autocad'],
    handler: handlePurposeAdvice,
  },
  {
    name: 'tu_van_ngan_sach',
    patterns: ['triệu', 'tầm', 'khoảng', 'dưới', 'trên', 'ngân sách', 'budget', 'tiền', 'giá rẻ'],
    handler: handleBudgetAdvice,
  },
  {
    name: 'hoi_gia',
    patterns: ['giá', 'bao nhiêu', 'bao nhieu', 'giá tiền', 'giá bán', 'price'],
    handler: handleAskPrice,
  },
  {
    name: 'don_hang',
    patterns: ['đơn hàng', 'don hang', 'order', 'đặt hàng', 'mã đơn', 'theo dõi đơn'],
    handler: handleOrder,
  },
  {
    name: 'bao_hanh',
    patterns: ['bảo hành', 'warranty', 'lỗi', 'hỏng', 'đổi trả', 'hoàn tiền', 'sửa chữa'],
    handler: async () => {
      const store = await getStoreConfig();
      return {
        type: 'text',
        message: `CHÍNH SÁCH BẢO HÀNH ${store.ten_cua_hang.toUpperCase()}:\n\n- ${store.chinh_sach}\n- 1 đổi 1 trong vòng 30 ngày nếu phát sinh lỗi kỹ thuật\n- Hỗ trợ vệ sinh, cài đặt phần mềm trọn đời\n\nHotline tiếp nhận bảo hành & kỹ thuật: ${store.hotline}`,
      };
    },
  },
  {
    name: 'giao_hang',
    patterns: ['giao hàng', 'ship', 'vận chuyển', 'freeship', 'phí ship', 'thời gian giao'],
    handler: async () => {
      const store = await getStoreConfig();
      return {
        type: 'text',
        message: `CHÍNH SÁCH VẬN CHUYỂN:\n\n- Giao hàng siêu tốc trong 2h tại khu vực nội thành\n- Miễn phí vận chuyển (Freeship) cho đơn hàng từ 500.000đ\n- Kiểm tra hàng trước khi thanh toán (Đồng kiểm COD)\n\nCần kiểm tra lịch trình giao hàng, liên hệ: ${store.hotline}`,
      };
    },
  },
  {
    name: 'thanh_toan',
    patterns: ['thanh toán', 'payment', 'cod', 'chuyển khoản', 'momo', 'vnpay', 'zalopay', 'trả góp'],
    handler: async () => {
      const store = await getStoreConfig();
      return {
        type: 'text',
        message: `HÌNH THỨC THANH TOÁN:\n\n1. Thanh toán khi nhận hàng (COD)\n2. Chuyển khoản ngân hàng (QR Code tự động)\n3. Ví điện tử: MoMo, ZaloPay, VNPay\n4. Hỗ trợ trả góp 0% lãi suất\n\nHướng dẫn thanh toán nhanh: ${store.hotline}`,
      };
    },
  },
  {
    name: 'lien_he',
    patterns: ['liên hệ', 'địa chỉ', 'cửa hàng', 'contact', 'ở đâu'],
    handler: handleHumanConsultant,
  },
  {
    name: 'tim_san_pham',
    patterns: [
      'tìm', 'có', 'bán', 'mua', 'xem',
      'laptop', 'màn hình', 'chuột', 'bàn phím', 'tai nghe',
      'cpu', 'ram', 'ssd', 'gpu', 'card', 'mainboard', 'nguồn', 'case', 'vga',
      'máy tính', 'pc', 'monitor', 'keyboard', 'mouse', 'asus', 'dell', 'msi', 'logitech', 'razer'
    ],
    handler: handleSearch,
  },
];

// ── Intent Detector ───────────────────────────────────────────
const detectIntent = (message) => {
  const lower = message.toLowerCase().trim();
  for (const intent of INTENTS) {
    if (intent.patterns.some(p => lower.includes(p.toLowerCase()))) {
      return intent;
    }
  }
  return null;
};

// ── Controller: sendMessage ───────────────────────────────────
const sendMessage = async (req, res) => {
  try {
    const { message, session_id } = req.body;
    const user = req.user || null;

    if (!message || !message.trim()) {
      return res.status(400).json({ success: false, message: 'Tin nhắn không được để trống' });
    }

    // Session management
    let session;
    if (session_id) {
      session = await PhienChat.findByPk(session_id);
    }
    if (!session) {
      session = await PhienChat.create({ 
        nguoi_dung_id: user?.id || null,
        bat_dau: new Date(),
      });
    } else if (user?.id && !session.nguoi_dung_id) {
      await session.update({ nguoi_dung_id: user.id });
    }

    // Lưu tin nhắn người dùng
    await TinNhanChat.create({
      phien_id: session.id,
      nguoi_gui: 'user',
      van_ban: message.trim(),
    });

    // Nhận diện Intent & Phản hồi
    const intent = detectIntent(message);
    let response;

    if (intent) {
      try {
        response = await intent.handler(message, user);
      } catch (handlerErr) {
        console.error(`Handler "${intent.name}" error:`, handlerErr);
        const store = await getStoreConfig();
        response = {
          type: 'text',
          message: `Hệ thống đang bận. Bạn vui lòng liên hệ trực tiếp Hotline ${store.hotline} để được nhân viên tư vấn hỗ trợ ngay.`,
        };
      }
    } else {
      // Fallback: Tìm kiếm tự động, nếu không được thì điều hướng hotline
      try {
        response = await handleSearch(message, user);
      } catch {
        const store = await getStoreConfig();
        const fallbackProds = await getProducts({}, 4);
        response = {
          type: 'products',
          message: `Câu hỏi của bạn cần chuyên viên tư vấn chi tiết hơn. Bạn hãy liên hệ ngay Hotline: ${store.hotline} để được nhân viên hỗ trợ trực tiếp.\n\nTham khảo các sản phẩm nổi bật của cửa hàng:`,
          products: fallbackProds.map(formatProduct),
        };
      }
    }

    // Lưu tin nhắn bot
    const botMsg = await TinNhanChat.create({
      phien_id: session.id,
      nguoi_gui: 'bot',
      van_ban: response.message,
      attribute1: response.type,
      attribute2: response.products ? response.products.map(p => p.id).join(',').slice(0, 250) : null,
    });

    return res.json({
      success: true,
      session_id: session.id,
      response: {
        ...response,
        id: botMsg.id,
        tao_luc: botMsg.tao_luc,
      },
    });
  } catch (error) {
    console.error('sendMessage error:', error);
    return res.status(500).json({ success: false, message: 'Lỗi server' });
  }
};

// ── Controller: getChatHistory ────────────────────────────────
const getChatHistory = async (req, res) => {
  try {
    const { session_id } = req.params;
    const messages = await TinNhanChat.findAll({
      where: { phien_id: session_id },
      order: [['tao_luc', 'ASC']],
    });
    return res.json({ success: true, data: messages });
  } catch (error) {
    console.error('getChatHistory error:', error);
    return res.status(500).json({ success: false, message: 'Lỗi server' });
  }
};

module.exports = { sendMessage, getChatHistory, detectIntent };
