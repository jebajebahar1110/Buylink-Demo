import { apiRequest } from './api.js'

export function login(credentials) {
  return apiRequest('/auth/login', {
    method: 'POST',
    body: {
      email: credentials.email.trim(),
      password: credentials.password,
    },
  })
}

export function getCurrentUser(token) {
  return apiRequest('/auth/me', {
    method: 'GET',
    token,
  })
}

export function logout(token) {
  return apiRequest('/auth/logout', {
    method: 'POST',
    token,
  })
}