/**
 * Script tạo tài khoản Admin
 * Chạy: node create-admin.js
 */
require('dotenv').config({ path: '.env' });

const bcrypt = require('bcrypt');
const { Sequelize, DataTypes } = require('sequelize');

const sequelize = new Sequelize(
  process.env.DB_NAME,
  process.env.DB_USER,
  process.env.DB_PASS,
  {
    host: process.env.DB_HOST,
    port: process.env.DB_PORT || 3306,
    dialect: 'mysql',
    logging: false,
  }
);

async function createAdmin() {
  const ADMIN_EMAIL = 'admin@techstore.vn';
  const ADMIN_PASSWORD = 'Admin@123';
  const ADMIN_NAME = 'Quản trị viên';

  try {
    await sequelize.authenticate();
    console.log('✅ Kết nối database thành công!\n');

    // Check if admin already exists
    const [existing] = await sequelize.query(
      `SELECT id, email, vai_tro FROM nguoi_dung WHERE email = :email`,
      { replacements: { email: ADMIN_EMAIL }, type: Sequelize.QueryTypes.SELECT }
    );

    if (existing) {
      console.log('⚠️  Tài khoản admin đã tồn tại:');
      console.log(`   Email   : ${existing.email}`);
      console.log(`   Vai trò : ${existing.vai_tro}`);
      
      // Update to admin role if not already admin
      if (existing.vai_tro !== 'admin') {
        await sequelize.query(
          `UPDATE nguoi_dung SET vai_tro = 'admin' WHERE email = :email`,
          { replacements: { email: ADMIN_EMAIL } }
        );
        console.log('   → Đã cập nhật vai trò thành admin!');
      }
    } else {
      const mat_khau_hash = await bcrypt.hash(ADMIN_PASSWORD, 12);
      
      await sequelize.query(
        `INSERT INTO nguoi_dung (email, mat_khau_hash, ho_ten, vai_tro) VALUES (:email, :hash, :name, 'admin')`,
        { replacements: { email: ADMIN_EMAIL, hash: mat_khau_hash, name: ADMIN_NAME } }
      );

      console.log('🎉 Tạo tài khoản Admin thành công!');
    }

    console.log('  THÔNG TIN ĐĂNG NHẬP ADMIN');
    console.log(`  Email    : ${ADMIN_EMAIL}`);
    console.log(`  Mật khẩu : ${ADMIN_PASSWORD}`);
    console.log('\n Truy cập: http://localhost:3000/admin\n');

  } catch (error) {
    console.error('❌ Lỗi:', error.message);
  } finally {
    await sequelize.close();
  }
}

createAdmin();
