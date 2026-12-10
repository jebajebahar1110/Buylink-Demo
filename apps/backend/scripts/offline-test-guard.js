'use strict';

const net = require('node:net');

const offlineHttp = process.env.BUYLINK_OFFLINE_HTTP === '1';
const listeners = new Set();
const listen = net.Server.prototype.listen;
const connect = net.Socket.prototype.connect;

function denyDatabase() {
  throw new Error('Database connections are disabled in offline tests.');
}

net.Server.prototype.listen = function (port, host, ...rest) {
  if (!offlineHttp || port !== 0 || host !== '127.0.0.1') {
    throw new Error('Only explicit offline HTTP tests may bind an ephemeral IPv4 loopback port.');
  }
  this.once('listening', () => {
    const assigned = this.address().port;
    listeners.add(assigned);
    this.once('close', () => listeners.delete(assigned));
  });
  return listen.call(this, port, host, ...rest);
};

net.Socket.prototype.connect = function (...args) {
  const options = Array.isArray(args[0]) ? args[0][0] : args[0];
  const port = typeof options === 'object' && options ? options.port : options;
  const host = typeof options === 'object' && options ? options.host : args[1];
  if (!offlineHttp || host !== '127.0.0.1' || !listeners.has(Number(port)) ||
      (typeof options === 'object' && options?.path)) {
    throw new Error('Outbound connections are disabled in offline tests.');
  }
  return connect.apply(this, args);
};

// Model registration is allowed, but the pool cannot create a real session.
for (const name of ['mariadb', 'mariadb/callback']) {
  const entry = require.resolve(name);
  const api = require(entry);
  require.cache[entry].exports = {
    ...api,
    createConnection: denyDatabase,
    createPool: denyDatabase,
    createPoolCluster: denyDatabase
  };
}
const { Sequelize } = require('sequelize');
Sequelize.prototype.authenticate = denyDatabase;

require('dotenv').config = () => ({ parsed: {} });