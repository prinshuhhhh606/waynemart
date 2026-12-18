import { io } from 'socket.io-client';
import { SOCKET_URL } from './api.js';

let socket = null;
let socketToken = null;
let consumers = 0;
let disconnectTimer = null;
const orderSubscriptions = new Map();

const socketOptions = (token) => ({
  auth: { token },
  transports: ['websocket', 'polling'],
  tryAllTransports: true,
  reconnection: true,
  reconnectionAttempts: Infinity,
  reconnectionDelay: 1000,
  reconnectionDelayMax: 5000,
  timeout: 20000,
});

export function acquireCustomerSocket(token) {
  if (!token) return null;
  if (disconnectTimer) {
    clearTimeout(disconnectTimer);
    disconnectTimer = null;
  }
  if (!socket || socketToken !== token) {
    socket?.disconnect();
    consumers = 0;
    socket = io(SOCKET_URL, socketOptions(token));
    socketToken = token;
    socket.on('connect', () => {
      orderSubscriptions.forEach((_count, orderId) => {
        socket.emit('order:subscribe', { orderId });
      });
    });
    socket.on('connect_error', (error) => {
      console.warn('[Customer Panel] Socket connection failed:', error.message);
    });
  }
  consumers += 1;
  return socket;
}

export function subscribeCustomerOrder(instance, orderId) {
  if (!instance || instance !== socket || !orderId) return;
  const key = String(orderId);
  const currentCount = orderSubscriptions.get(key) || 0;
  orderSubscriptions.set(key, currentCount + 1);
  if (currentCount === 0 && instance.connected) {
    instance.emit('order:subscribe', { orderId: key });
  }
}

export function unsubscribeCustomerOrder(instance, orderId) {
  if (!instance || instance !== socket || !orderId) return;
  const key = String(orderId);
  const currentCount = orderSubscriptions.get(key) || 0;
  if (currentCount <= 1) {
    orderSubscriptions.delete(key);
    if (instance.connected) instance.emit('order:unsubscribe', { orderId: key });
    return;
  }
  orderSubscriptions.set(key, currentCount - 1);
}

export function releaseCustomerSocket(instance) {
  if (!instance || instance !== socket) return;
  consumers = Math.max(0, consumers - 1);
  if (consumers || disconnectTimer) return;

  disconnectTimer = setTimeout(() => {
    if (consumers) return;
    socket?.disconnect();
    socket = null;
    socketToken = null;
    disconnectTimer = null;
  }, 1000);
}
