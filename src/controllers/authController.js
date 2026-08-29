const bcrypt = require('bcrypt');
const jwt = require('jsonwebtoken');
const nodemailer = require('nodemailer');
const { Op } = require('sequelize');
const { NguoiDung } = require('../models');

// ─── Cấu hình gửi Email tự động qua Nodemailer ──────────────
let transporter;
if (process.env.EMAIL_USER && process.env.EMAIL_PASS) {
  transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user: process.env.EMAIL_USER,
      pass: process.env.EMAIL_PASS
    }
  });
  console.log('Gmail Transporter Setup Successfully with', process.env.EMAIL_USER);
} else {
  nodemailer.createTestAccount((err, account) => {
    if (err) {
      console.error('Failed to create a testing account. ' + err.message);
    } else {
      console.log('Ethereal Email Credentials obtained for Forgot Password feature.');
      transporter = nodemailer.createTransport({
        host: account.smtp.host,
        port: account.smtp.port,
        secure: account.smtp.secure,
        auth: {
          user: account.user,
          pass: account.pass
        }
      });
    }
  });
}

// Bộ nhớ lưu tạm mã xác thực quên mật khẩu OTP: { email/phone: { code, expiresAt } }
global.resetCodes = global.resetCodes || new Map();

// ─── Các hàm kiểm tra tính hợp lệ dữ liệu đầu vào ────────────
const isValidEmail = (email) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);

const isValidPhone = (phone) => {
  if (!phone) return true; // Tùy chọn, không bắt buộc
  return /^(0|\+84)[3-9]\d{8}$/.test(phone.replace(/\s/g, ''));
};

const generateToken = (user) =>
  jwt.sign(
    { id: user.id, email: user.email, vai_tro: user.vai_tro },
    process.env.JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );

const safeUser = (user) => ({
  id: user.id,
  email: user.email,
  ho_ten: user.ho_ten,
  dien_thoai: user.dien_thoai,
  vai_tro: user.vai_tro,
  tao_luc: user.tao_luc,
});

// ─── ĐĂNG KÝ TÀI KHOẢN (REGISTER) ──────────────────────────────
const register = async (req, res) => {
  try {
    const { email, mat_khau, ho_ten, dien_thoai } = req.body;

    // Kiểm tra trường bắt buộc
    if (!email || !mat_khau) {
      return res.status(400).json({
        success: false,
        message: 'Email và mật khẩu là bắt buộc',
        field: !email ? 'email' : 'mat_khau',
      });
    }

    // Kiểm tra định dạng email
    if (!isValidEmail(email.trim())) {
      return res.status(400).json({
        success: false,
        message: 'Địa chỉ email không hợp lệ',
        field: 'email',
      });
    }

    // Kiểm tra độ dài mật khẩu
    if (mat_khau.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Mật khẩu phải có ít nhất 6 ký tự',
        field: 'mat_khau',
      });
    }

    // Kiểm tra số điện thoại (nếu có nhập)
    if (dien_thoai && !isValidPhone(dien_thoai)) {
      return res.status(400).json({
        success: false,
        message: 'Số điện thoại không hợp lệ (VD: 0912 345 678)',
        field: 'dien_thoai',
      });
    }

    // Kiểm tra trùng email
    const existing = await NguoiDung.findOne({ where: { email: email.trim().toLowerCase() } });
    if (existing) {
      return res.status(409).json({
        success: false,
        message: 'Email này đã được đăng ký. Vui lòng dùng email khác hoặc đăng nhập.',
        field: 'email',
      });
    }

    // Kiểm tra trùng số điện thoại (nếu có nhập)
    if (dien_thoai && dien_thoai.trim()) {
      const cleanPhone = dien_thoai.trim();
      const existingPhone = await NguoiDung.findOne({ where: { dien_thoai: cleanPhone } });
      if (existingPhone) {
        return res.status(409).json({
          success: false,
          message: 'Số điện thoại này đã được đăng ký cho tài khoản khác.',
          field: 'dien_thoai',
        });
      }
    }

    // Mã hóa mật khẩu bảo mật (Bcrypt Hash)
    const mat_khau_hash = await bcrypt.hash(mat_khau, 12);

    // Tạo tài khoản người dùng mới vào Database
    const user = await NguoiDung.create({
      email: email.trim().toLowerCase(),
      mat_khau_hash,
      ho_ten: ho_ten ? ho_ten.trim() : null,
      dien_thoai: dien_thoai ? dien_thoai.trim() : null,
      vai_tro: 'customer',
    });

    const token = generateToken(user);

    return res.status(201).json({
      success: true,
      message: 'Đăng ký thành công! Chào mừng bạn đến với Tường PC solutions 🎉',
      token,
      user: safeUser(user),
    });
  } catch (error) {
    console.error('Register error:', error);

    // Sequelize unique constraint error
    if (error.name === 'SequelizeUniqueConstraintError') {
      return res.status(409).json({
        success: false,
        message: 'Email đã được sử dụng',
        field: 'email',
      });
    }

    return res.status(500).json({ success: false, message: 'Lỗi server, vui lòng thử lại sau' });
  }
};

// ─── ĐĂNG NHẬP (LOGIN) ────────────────────────────────────────
const login = async (req, res) => {
  try {
    const { email, mat_khau } = req.body;

    if (!email || !mat_khau) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng nhập đầy đủ tài khoản và mật khẩu',
        field: !email ? 'email' : 'mat_khau',
      });
    }

    const input = email.trim();
    const cleanPhone = input.replace('@phone.local', '').replace(/\s/g, '');

    const user = await NguoiDung.findOne({
      where: {
        [Op.or]: [
          { email: input.toLowerCase() },
          { email: cleanPhone + '@phone.local' },
          { dien_thoai: cleanPhone },
          { dien_thoai: input }
        ]
      }
    });

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Tài khoản hoặc mật khẩu không đúng',
      });
    }

    const isMatch = await bcrypt.compare(mat_khau, user.mat_khau_hash);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Tài khoản hoặc mật khẩu không đúng',
      });
    }

    const token = generateToken(user);

    return res.json({
      success: true,
      message: `Chào mừng trở lại, ${user.ho_ten || user.dien_thoai || user.email}! 👋`,
      token,
      user: safeUser(user),
    });
  } catch (error) {
    console.error('Login error:', error);
    return res.status(500).json({ success: false, message: 'Lỗi server, vui lòng thử lại sau' });
  }
};

// ─── LẤY THÔNG TIN TÀI KHOẢN HIỆN TẠI (GET ME) ─────────────────
const getMe = async (req, res) => {
  return res.json({
    success: true,
    user: safeUser(req.user),
  });
};

// ─── CẬP NHẬT THÔNG TIN CÁ NHÂN (UPDATE PROFILE) ───────────────
const updateProfile = async (req, res) => {
  try {
    const { ho_ten, dien_thoai } = req.body;
    const user = await NguoiDung.findByPk(req.user.id);

    if (!user) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy người dùng' });
    }

    if (dien_thoai && !isValidPhone(dien_thoai)) {
      return res.status(400).json({
        success: false,
        message: 'Số điện thoại không hợp lệ',
        field: 'dien_thoai',
      });
    }

    if (ho_ten !== undefined) user.ho_ten = ho_ten.trim();
    if (dien_thoai !== undefined) user.dien_thoai = dien_thoai ? dien_thoai.trim() : null;

    await user.save();

    return res.json({
      success: true,
      message: 'Cập nhật thông tin thành công',
      user: safeUser(user),
    });
  } catch (error) {
    console.error('Update profile error:', error);
    return res.status(500).json({ success: false, message: 'Lỗi server' });
  }
};

// ─── ĐỔI MẬT KHẨU (CHANGE PASSWORD) ────────────────────────────
const changePassword = async (req, res) => {
  try {
    const { mat_khau_cu, mat_khau_moi } = req.body;

    if (!mat_khau_cu || !mat_khau_moi) {
      return res.status(400).json({
        success: false,
        message: 'Vui lòng nhập mật khẩu hiện tại và mật khẩu mới',
      });
    }

    if (mat_khau_moi.length < 6) {
      return res.status(400).json({
        success: false,
        message: 'Mật khẩu mới phải có ít nhất 6 ký tự',
      });
    }

    const user = await NguoiDung.findByPk(req.user.id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy người dùng' });
    }

    const isMatch = await bcrypt.compare(mat_khau_cu, user.mat_khau_hash);
    if (!isMatch) {
      return res.status(400).json({
        success: false,
        message: 'Mật khẩu hiện tại không chính xác',
        field: 'mat_khau_cu',
      });
    }

    user.mat_khau_hash = await bcrypt.hash(mat_khau_moi, 12);
    await user.save();

    return res.json({ success: true, message: 'Đổi mật khẩu thành công' });
  } catch (error) {
    console.error('ChangePassword error:', error);
    return res.status(500).json({ success: false, message: 'Lỗi server' });
  }
};

// ─── QUÊN MẬT KHẨU & GỬI MÃ OTP (FORGOT PASSWORD) ──────────────
const forgotPassword = async (req, res) => {
  try {
    const { emailOrPhone } = req.body;
    if (!emailOrPhone) {
      return res.status(400).json({ success: false, message: 'Vui lòng nhập Email hoặc Số điện thoại' });
    }

    const input = emailOrPhone.trim();
    const cleanPhone = input.replace('@phone.local', '').replace(/\s/g, '');

    const user = await NguoiDung.findOne({
      where: {
        [Op.or]: [
          { email: input.toLowerCase() },
          { email: cleanPhone + '@phone.local' },
          { dien_thoai: cleanPhone },
          { dien_thoai: input }
        ]
      }
    });

    if (!user) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy tài khoản với thông tin này' });
    }

    const code = Math.floor(100000 + Math.random() * 900000).toString(); // Mã 6 số ngẫu nhiên
    global.resetCodes.set(user.email, {
      code,
      expiresAt: Date.now() + 15 * 60 * 1000 // Hết hạn sau 15 phút
    });
    if (user.dien_thoai) {
      global.resetCodes.set(user.dien_thoai, {
        code,
        expiresAt: Date.now() + 15 * 60 * 1000
      });
    }

    const isFakeEmail = user.email && user.email.endsWith('@phone.local');
    const targetEmail = isFakeEmail ? (process.env.EMAIL_USER || 'hochituong645@gmail.com') : user.email;

    const mailOptions = {
      from: `"Tường PC solutions" <${process.env.EMAIL_USER || 'admin@tuongpcsolutions.vn'}>`,
      to: targetEmail,
      subject: 'Mã Xác Nhận Đặt Lại Mật Khẩu - Tường PC solutions',
      text: `Mã xác nhận đặt lại mật khẩu cho tài khoản ${user.dien_thoai || user.email} của bạn là: ${code}\nLưu ý: Mã này sẽ hết hạn trong 15 phút.`,
      html: `<h3>Tường PC solutions</h3><p>Mã xác nhận đặt lại mật khẩu cho tài khoản <b>${user.dien_thoai || user.email}</b> của bạn là: <b style="font-size: 20px; color: #2563eb;">${code}</b></p><p>Lưu ý: Mã này sẽ hết hạn trong 15 phút.</p>`
    };

    if (!transporter) {
      return res.status(500).json({ success: false, message: 'Hệ thống gửi mail chưa sẵn sàng' });
    }

    transporter.sendMail(mailOptions, (error, info) => {
      if (error) {
        console.error('Error sending email:', error);
        return res.status(500).json({ success: false, message: 'Lỗi khi gửi email xác nhận' });
      }
      return res.json({ 
        success: true, 
        message: isFakeEmail 
          ? `Mã xác nhận OTP đã được gửi đến email quản trị liên kết (${targetEmail}).`
          : `Mã xác nhận OTP đã được gửi đến email ${user.email} của bạn.`,
        email: user.email,
        dien_thoai: user.dien_thoai
      });
    });

  } catch (error) {
    console.error('Forgot password error:', error);
    return res.status(500).json({ success: false, message: 'Lỗi server' });
  }
};

// ─── ĐẶT LẠI MẬT KHẨU MỚI (RESET PASSWORD) ─────────────────────
const resetPassword = async (req, res) => {
  try {
    const { email, code, newPassword } = req.body;
    
    if (!email || !code || !newPassword) {
      return res.status(400).json({ success: false, message: 'Vui lòng nhập đầy đủ thông tin' });
    }

    if (newPassword.length < 6) {
      return res.status(400).json({ success: false, message: 'Mật khẩu mới phải có ít nhất 6 ký tự' });
    }

    const input = email.trim();
    const cleanPhone = input.replace('@phone.local', '').replace(/\s/g, '');

    const user = await NguoiDung.findOne({
      where: {
        [Op.or]: [
          { email: input.toLowerCase() },
          { email: cleanPhone + '@phone.local' },
          { dien_thoai: cleanPhone },
          { dien_thoai: input }
        ]
      }
    });

    if (!user) {
      return res.status(404).json({ success: false, message: 'Không tìm thấy tài khoản người dùng' });
    }

    const record = global.resetCodes.get(user.email) || (user.dien_thoai ? global.resetCodes.get(user.dien_thoai) : null);
    if (!record) {
      return res.status(400).json({ success: false, message: 'Mã xác nhận không tồn tại hoặc đã hết hạn. Vui lòng yêu cầu mã mới.' });
    }

    if (Date.now() > record.expiresAt) {
      global.resetCodes.delete(user.email);
      if (user.dien_thoai) global.resetCodes.delete(user.dien_thoai);
      return res.status(400).json({ success: false, message: 'Mã xác nhận đã hết hạn' });
    }

    if (record.code !== code.trim()) {
      return res.status(400).json({ success: false, message: 'Mã xác nhận không chính xác' });
    }

    const mat_khau_hash = await bcrypt.hash(newPassword, 12);
    user.mat_khau_hash = mat_khau_hash;
    await user.save();

    global.resetCodes.delete(user.email);
    if (user.dien_thoai) global.resetCodes.delete(user.dien_thoai);

    return res.json({ success: true, message: 'Đặt lại mật khẩu thành công! Bạn có thể đăng nhập ngay.' });
  } catch (error) {
    console.error('Reset password error:', error);
    return res.status(500).json({ success: false, message: 'Lỗi server' });
  }
};

module.exports = { register, login, getMe, updateProfile, changePassword, forgotPassword, resetPassword };
