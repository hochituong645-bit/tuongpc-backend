const WooCommerceRestApi = require("@woocommerce/woocommerce-rest-api").default;
require('dotenv').config();

const isConfigured = 
  process.env.WOOCOMMERCE_URL && 
  process.env.WOOCOMMERCE_URL !== 'http://your-wordpress-site.local' &&
  process.env.WOOCOMMERCE_CONSUMER_KEY &&
  !process.env.WOOCOMMERCE_CONSUMER_KEY.startsWith('ck_XXXX') &&
  process.env.WOOCOMMERCE_CONSUMER_SECRET &&
  !process.env.WOOCOMMERCE_CONSUMER_SECRET.startsWith('cs_XXXX');

let woocommerce = null;

if (isConfigured) {
  woocommerce = new WooCommerceRestApi({
    url: process.env.WOOCOMMERCE_URL,
    consumerKey: process.env.WOOCOMMERCE_CONSUMER_KEY,
    consumerSecret: process.env.WOOCOMMERCE_CONSUMER_SECRET,
    version: "wc/v3",
    queryStringAuth: true // Bắt buộc cho HTTPS/HTTP tùy cấu hình
  });
  console.log("✅ Đã khởi tạo kết nối WooCommerce REST API");
} else {
  console.warn("⚠️ WooCommerce API chưa được cấu hình đầy đủ trong .env. Các tính năng đồng bộ sẽ bị bỏ qua.");
}

module.exports = {
  woocommerce,
  isConfigured: () => isConfigured
};
