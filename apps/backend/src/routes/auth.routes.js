'use strict';

const express = require('express');
const router = express.Router();

const authController = require('../controllers/auth.controller');
const { authenticate, authenticateForLogout } = require('../middlewares/auth');

router.post('/login', authController.login);
router.get('/me', authenticate, authController.me);
router.post('/logout', authenticateForLogout, authController.logout);

module.exports = router;
