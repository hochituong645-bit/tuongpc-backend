const { DanhMuc, SanPham, PhienBanSanPham, AnhSanPham, SanPhamDanhMuc } = require('./src/models');
const { v4: uuidv4 } = require('uuid');

const CATEGORY_PRODUCTS = {
  'may-tinh': [
    'PC Gaming Nguyễn Vũ 01 (i5 12400F/16GB/500GB/RTX 3060)', 'PC Gaming Nguyễn Vũ 02 (i7 13700K/32GB/1TB/RTX 4070)', 'PC Office Nguyễn Vũ 01 (i3 12100/8GB/256GB)', 'PC Gaming Nguyễn Vũ 03 (R5 5600X/16GB/500GB/RX 6600)', 'PC Đồ họa Cao cấp (i9 14900K/64GB/RTX 4090)',
    'PC Workstation Xeon W-3300', 'PC Mini Intel NUC 11', 'PC Gaming eSports (i5/16GB/GTX 1650)', 'PC Streamer (R7 5800X/32GB/RTX 3060Ti)', 'PC Render 3D (i7/64GB/RTX 4080)',
    'PC Văn phòng Tiết kiệm (Pentium/8GB/SSD)', 'PC All in One HP Pavilion 24', 'PC All in One Dell Inspiron', 'PC Gaming Nguyễn Vũ Pro (R9 7950X/64GB/RX 7900 XTX)', 'PC Học sinh sinh viên',
    'PC Đồng bộ Dell OptiPlex', 'PC Đồng bộ HP EliteDesk', 'PC Đồng bộ Lenovo ThinkCentre', 'PC Gaming Custom Water Cooling', 'PC Media Center (i5/16GB/2TB)'
  ],
  'laptop': [
    'Laptop Asus ROG Strix G15 G513', 'Laptop Dell XPS 13 9315', 'Laptop MSI Katana GF66', 'Laptop Lenovo Legion 5 Pro', 'Laptop Acer Nitro 5 Tiger',
    'MacBook Air M2 2022', 'MacBook Pro 14 M3', 'Laptop HP Envy 13', 'Laptop Asus Zenbook 14 OLED', 'Laptop Dell Inspiron 15',
    'Laptop Gigabyte Aorus 15', 'Laptop Acer Predator Helios 300', 'Laptop Lenovo ThinkPad X1 Carbon', 'Laptop MSI Raider GE78', 'Laptop Asus TUF Gaming F15',
    'Laptop HP Victus 16', 'Laptop Dell Alienware m16', 'Laptop Razer Blade 15', 'Laptop Lenovo IdeaPad 3', 'Laptop Asus Vivobook Pro 15'
  ],
  'man-hinh': [
    'Màn hình Asus TUF Gaming VG27AQ', 'Màn hình Dell UltraSharp U2723QE', 'Màn hình LG 27GP850-B', 'Màn hình Samsung Odyssey G5', 'Màn hình AOC 24G2SP',
    'Màn hình Gigabyte G24F', 'Màn hình MSI Optix MAG274QRF', 'Màn hình Acer Predator XB273K', 'Màn hình ViewSonic VX2758', 'Màn hình BenQ Zowie XL2546K',
    'Màn hình ASUS ProArt PA278CV', 'Màn hình Dell S2721DGF', 'Màn hình LG 34WN80C-B', 'Màn hình Samsung UR55', 'Màn hình AOC CU34G2X',
    'Màn hình HKC MB27V9', 'Màn hình Philips 272M8', 'Màn hình Cooler Master GM27-CF', 'Màn hình Lenovo Legion Y27q-20', 'Màn hình E-Dra EGM27F'
  ],
  'ban-phim': [
    'Bàn phím cơ Akko 3098B', 'Bàn phím cơ Logitech G Pro X', 'Bàn phím cơ Razer BlackWidow V3', 'Bàn phím cơ Corsair K70 RGB', 'Bàn phím cơ Keychron K8 Pro',
    'Bàn phím cơ DareU EK810', 'Bàn phím cơ E-Dra EK384', 'Bàn phím cơ FL Esports CMK87', 'Bàn phím cơ Leopold FC900R', 'Bàn phím cơ Filco Majestouch 2',
    'Bàn phím giả cơ Fuhlen L411', 'Bàn phím cơ Ducky One 2', 'Bàn phím cơ Asus ROG Strix Scope', 'Bàn phím cơ HyperX Alloy Origins', 'Bàn phím cơ SteelSeries Apex Pro',
    'Bàn phím cơ Zowie Celeritas II', 'Bàn phím cơ NJ68', 'Bàn phím cơ IKBC CD108', 'Bàn phím cơ Newmen GM326', 'Bàn phím cơ Ajazz K870T'
  ],
  'tai-nghe': [
    'Tai nghe Logitech G431', 'Tai nghe HyperX Cloud II', 'Tai nghe Razer Kraken V3', 'Tai nghe Corsair HS80', 'Tai nghe SteelSeries Arctis 7',
    'Tai nghe DareU EH925', 'Tai nghe E-Dra EH412', 'Tai nghe Sony INZONE H9', 'Tai nghe Asus ROG Delta S', 'Tai nghe JBL Quantum 400',
    'Tai nghe EPOS H3', 'Tai nghe Zowie Mashu', 'Tai nghe Cooler Master MH751', 'Tai nghe Rapoo VH510', 'Tai nghe Edifier G2 II',
    'Tai nghe SoundPeats Cyber Gear', 'Tai nghe Somic G936', 'Tai nghe Havit H2002d', 'Tai nghe Fuhlen H200', 'Tai nghe Zidli ZH20'
  ],
  'chuot': [
    'Chuột Logitech G102 Lightsync', 'Chuột Razer DeathAdder V2', 'Chuột Zowie EC2-C', 'Chuột Corsair Harpoon RGB', 'Chuột SteelSeries Rival 3',
    'Chuột HyperX Pulsefire Surge', 'Chuột Asus ROG Gladius III', 'Chuột DareU EM901', 'Chuột E-Dra EM6102', 'Chuột Fuhlen G90',
    'Chuột Glorious Model O', 'Chuột Pulsar X2', 'Chuột Ninjutso Sora', 'Chuột Lamzu Atlantis', 'Chuột Endgame Gear XM1r',
    'Chuột Cooler Master MM711', 'Chuột Roccat Kone Pro', 'Chuột Rapoo VT9', 'Chuột Mionix Castor', 'Chuột Havit MS1001'
  ],
  'linh-kien': [
    'CPU Intel Core i5-13400F', 'CPU AMD Ryzen 5 7600', 'VGA Asus RTX 4060 Dual', 'VGA Gigabyte RTX 3060 Gaming OC', 'VGA MSI RX 6700 XT Mech',
    'Mainboard Asus PRIME B760M-K', 'Mainboard Gigabyte B650M AORUS ELITE', 'Mainboard MSI MAG B550 TOMAHAWK', 'RAM Corsair Vengeance LPX 16GB', 'RAM Kingston FURY Beast 16GB RGB',
    'RAM G.Skill Trident Z5 32GB', 'SSD Samsung 980 PRO 1TB', 'SSD Kingston NV2 500GB', 'SSD WD Black SN850X 1TB', 'Nguồn Corsair CV650',
    'Nguồn Cooler Master MWE Bronze 750', 'Tản nhiệt nước NZXT Kraken X53', 'Tản nhiệt khí Thermalright Assassin X 120', 'Case NZXT H5 Flow', 'Case Deepcool Macube 110'
  ],
  'phu-kien': [
    'Lót chuột Corsair MM300', 'Lót chuột Razer Goliathus', 'Giá đỡ tai nghe Asus ROG Throne', 'Webcam Logitech C922', 'Microphone HyperX QuadCast',
    'Cáp HDMI Ugreen 2m', 'Hub USB Type-C Baseus', 'Keo tản nhiệt Thermal Grizzly Kryonaut', 'Dây mạng bọc chống nhiễu Cat6 5m', 'Quạt tản nhiệt Case Corsair LL120',
    'Bộ vệ sinh máy tính JRC', 'Giá đỡ VGA Deepcool', 'Card Wifi 6 PCIe', 'Thiết bị thu âm Rode NT-USB', 'Đèn màn hình Baseus i-Wok',
    'Bọc dây điện quản lý cáp', 'Keypuller kim loại', 'Switch bàn phím Cherry MX Red', 'Bộ keycap PBT Doubleshot', 'Ba lô đựng laptop Targus'
  ]
};

const BRANDS = ['Asus', 'Dell', 'MSI', 'Gigabyte', 'Logitech', 'Razer', 'Corsair', 'Intel', 'AMD', 'Samsung', 'Kingston'];
const IMAGES = [
  'https://anphat.com.vn/media/product/44933_laptop_asus_rog_strix_g15.jpg',
  'https://hanoicomputercdn.com/media/product/72120_laptop_dell_xps_13.jpg',
  'https://www.phongvu.vn/media/catalog/product/m/a/macbook-air-m2.jpg',
  'https://gearvn.com/media/catalog/product/m/s/msi_katana.jpg',
  'https://phucanhcdn.com/media/product/49272_ban_phim_co_akko.jpg'
];

async function seed() {
  try {
    const categories = await DanhMuc.findAll();
    const catMap = {};
    categories.forEach(c => catMap[c.slug] = c.id);

    let count = 0;

    for (const [slug, products] of Object.entries(CATEGORY_PRODUCTS)) {
      const catId = catMap[slug];
      if (!catId) {
        console.log("Không tìm thấy danh mục " + slug + ", bỏ qua.");
        continue;
      }

      for (let i = 0; i < products.length; i++) {
        const name = products[i];
        const price = Math.floor(Math.random() * (50000000 - 500000) + 500000); // 500k to 50m
        const sku = "NV-" + slug.toUpperCase() + "-" + Date.now() + "-" + i;
        const brand = BRANDS[Math.floor(Math.random() * BRANDS.length)];
        const img = IMAGES[Math.floor(Math.random() * IMAGES.length)];

        // Tạo sản phẩm
        const product = await SanPham.create({
          id: uuidv4(),
          sku: sku,
          ten: name,
          gia: price,
          thuong_hieu: brand,
          hien_thi: 1,
          mo_ta_ngan: "Sản phẩm " + name + " chính hãng phân phối tại Nguyễn Vũ Store.",
          mo_ta: "<p>Chi tiết sản phẩm <strong>" + name + "</strong> siêu hấp dẫn, bảo hành đầy đủ.</p>",
          thong_so_ky_thuat: 'Chính hãng 100%'
        });

        // Liên kết danh mục
        await SanPhamDanhMuc.create({
          san_pham_id: product.id,
          danh_muc_id: catId
        });

        // Tạo phiên bản
        await PhienBanSanPham.create({
          id: uuidv4(),
          san_pham_id: product.id,
          sku: sku + "-DEF",
          ten: 'Mặc định',
          gia: price,
          ton_kho: Math.floor(Math.random() * 50) + 1,
          hien_thi: 1
        });

        // Tạo ảnh
        await AnhSanPham.create({
          id: uuidv4(),
          san_pham_id: product.id,
          url: img,
          thu_tu_hien_thi: 0
        });

        count++;
      }
    }
    console.log("Đã thêm thành công " + count + " sản phẩm!");
    process.exit(0);
  } catch (error) {
    console.error('Lỗi khi seed sản phẩm:', error);
    process.exit(1);
  }
}

seed();
