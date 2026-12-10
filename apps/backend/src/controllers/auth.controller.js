'use strict';

const authService = require('../services/auth.service');

async function login(req, res, next) {
  try {
    const { email, password } = req.body || {};

    if (
      typeof email !== 'string' ||
      typeof password !== 'string' ||
      !email.trim() ||
      !password
    ) {
      return res.status(400).json({
        success: false,
        message: 'Email and password are required.'
      });
    }

    const result = await authService.login(email, password);

    if (!result) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password.'
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Login successful.',
      data: result
    });
  } catch (error) {
    return next(error);
  }
}

async function me(req, res) {
  return res.status(200).json({
    success: true,
    data: {
      user: req.user,
      accessScope: req.accessScope
    }
  });
}

async function logout(req, res, next) {
  try {
    await authService.logout(req.auth, req.user.id);
    return res.status(200).json({
      success: true,
      message: 'Session revoked.'
    });
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  login,
  me,
  logout
};
