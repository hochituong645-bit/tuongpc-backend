const jwt = require('jsonwebtoken');
const { NguoiDung } = require('../models');

/**
 * Middleware xác thực người dùng qua JWT Token (Bearer Token)
 */
const authMiddleware = async (req, res, next) => {
  try {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      return res.status(401).json({ success: false, message: 'Không có token xác thực' });
    }

    const token = authHeader.split(' ')[1];
    const decoded = jwt.verify(token, process.env.JWT_SECRET);

    const user = await NguoiDung.findByPk(decoded.id, {
      attributes: { exclude: ['mat_khau_hash'] },
    });

    if (!user) {
      return res.status(401).json({ success: false, message: 'Người dùng không tồn tại' });
    }

    req.user = user;
    next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({ success: false, message: 'Token đã hết hạn' });
    }
    return res.status(401).json({ success: false, message: 'Token không hợp lệ' });
  }
};

/**
 * Middleware kiểm tra quyền quản trị viên (Admin)
 */
const adminMiddleware = (req, res, next) => {
  if (req.user && req.user.vai_tro === 'admin') {
    return next();
  }
  return res.status(403).json({ success: false, message: 'Không có quyền truy cập' });
};

module.exports = { authMiddleware, adminMiddleware };
