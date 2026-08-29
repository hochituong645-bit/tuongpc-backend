const { woocommerce, isConfigured } = require('../config/woocommerce');
const { SanPham, AnhSanPham } = require('../models');

/**
 * Đồng bộ một sản phẩm từ MySQL sang WooCommerce
 * @param {Object} product Model SanPham hoặc plain object
 */
const syncProductToWoo = async (product) => {
  if (!isConfigured() || !woocommerce) {
    return { success: false, message: "WooCommerce API chưa được cấu hình" };
  }

  try {
    const rawProduct = typeof product.toJSON === 'function' ? product.toJSON() : product;
    
    // Lấy danh sách ảnh của sản phẩm nếu chưa có
    let images = [];
    if (product.anh_san_pham && product.anh_san_pham.length > 0) {
      images = product.anh_san_pham.map(img => ({ src: img.url }));
    } else {
      const dbImages = await AnhSanPham.findAll({ where: { san_pham_id: rawProduct.id } });
      images = dbImages.map(img => ({ src: img.url }));
    }

    const wooProductData = {
      name: rawProduct.ten,
      type: "simple",
      regular_price: String(rawProduct.gia),
      description: rawProduct.mo_ta || "",
      short_description: rawProduct.mo_ta_ngan || "",
      sku: rawProduct.sku,
      status: rawProduct.hien_thi === 1 ? "publish" : "private",
      images: images
    };

    // 1. Kiểm tra sản phẩm đã tồn tại trên WooCommerce chưa bằng SKU
    console.log(`🔍 Đang tìm sản phẩm có SKU [${rawProduct.sku}] trên WooCommerce...`);
    const searchResponse = await woocommerce.get("products", { sku: rawProduct.sku });
    const existingProducts = searchResponse.data;

    if (existingProducts && existingProducts.length > 0) {
      // 2. Cập nhật sản phẩm đã tồn tại
      const existingId = existingProducts[0].id;
      console.log(`🔄 Phát hiện SKU đã tồn tại (ID: ${existingId}). Đang cập nhật sản phẩm...`);
      const updateResponse = await woocommerce.put(`products/${existingId}`, wooProductData);
      return { 
        success: true, 
        action: 'update', 
        wooId: updateResponse.data.id, 
        data: updateResponse.data 
      };
    } else {
      // 3. Tạo mới sản phẩm nếu chưa có
      console.log(`🆕 Chưa có sản phẩm. Đang tạo mới trên WooCommerce...`);
      const createResponse = await woocommerce.post("products", wooProductData);
      return { 
        success: true, 
        action: 'create', 
        wooId: createResponse.data.id, 
        data: createResponse.data 
      };
    }
  } catch (error) {
    console.error(`❌ Lỗi đồng bộ sản phẩm [${product.sku}]:`, error.response?.data || error.message);
    return { 
      success: false, 
      message: error.response?.data?.message || error.message 
    };
  }
};

/**
 * Đồng bộ toàn bộ sản phẩm từ MySQL sang WooCommerce
 */
const syncAllProductsToWoo = async () => {
  if (!isConfigured() || !woocommerce) {
    return { success: false, message: "WooCommerce API chưa được cấu hình" };
  }

  try {
    const products = await SanPham.findAll({
      include: [{ model: AnhSanPham, as: 'anh_san_pham' }]
    });

    console.log(`🚀 Bắt đầu đồng bộ ${products.length} sản phẩm sang WooCommerce...`);
    const results = [];
    
    for (const product of products) {
      const res = await syncProductToWoo(product);
      results.push({
        sku: product.sku,
        ten: product.ten,
        ...res
      });
    }

    const successCount = results.filter(r => r.success).length;
    console.log(`🎉 Hoàn tất đồng bộ: Thành công ${successCount}/${products.length}`);
    return { 
      success: true, 
      total: products.length, 
      successCount, 
      details: results 
    };
  } catch (error) {
    console.error("❌ Lỗi đồng bộ toàn bộ sản phẩm:", error.message);
    return { success: false, message: error.message };
  }
};

module.exports = {
  syncProductToWoo,
  syncAllProductsToWoo
};
