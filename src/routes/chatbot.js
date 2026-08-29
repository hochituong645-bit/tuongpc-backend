const express = require('express');
const router = express.Router();
const { sendMessage, getChatHistory } = require('../chatbot/chatbotController');
const { authMiddleware } = require('../middlewares/auth');

// optional auth - không bắt buộc đăng nhập để chat
const optionalAuth = (req, res, next) => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    return next();
  }
  return authMiddleware(req, res, next);
};

router.post('/message', optionalAuth, sendMessage);
router.get('/history/:session_id', getChatHistory);

module.exports = router;
