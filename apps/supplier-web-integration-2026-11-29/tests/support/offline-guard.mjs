import net from 'node:net';
import dns from 'node:dns';

export const denied = [];

export function refuse(operation) {
  const error = new Error('Unexpected offline test operation: ' + operation);
  denied.push(error);
  throw error;
}

net.Socket.prototype.connect = () => refuse('socket connection');
net.Server.prototype.listen = () => refuse('server listener');
dns.lookup = () => refuse('DNS lookup');
globalThis.fetch = () => refuse('unmocked fetch');
