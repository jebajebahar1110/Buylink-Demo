'use strict';

// Test-only network denial; never imported by the mobile application.
const net = require('node:net');
const dns = require('node:dns');
const dgram = require('node:dgram');
const childProcess = require('node:child_process');
const deny = () => { throw new Error('Network and child processes are disabled in mobile offline tests'); };
net.Socket.prototype.connect = deny;
net.Server.prototype.listen = deny;
dgram.createSocket = deny;
for (const key of Object.keys(dns)) {
  if (typeof dns[key] === 'function') dns[key] = deny;
}
for (const key of Object.keys(dns.promises)) {
  if (typeof dns.promises[key] === 'function') dns.promises[key] = deny;
}
for (const key of ['spawn', 'spawnSync', 'exec', 'execSync', 'execFile', 'execFileSync', 'fork']) childProcess[key] = deny;
globalThis.fetch = deny;
