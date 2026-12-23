import { io } from 'socket.io-client';
import { SERVER_URL } from '../lib/auth.js';

let socket;

export function getSocket(token) {
  if (socket && token && socket.auth?.token !== token) resetSocket();
  if (!socket) socket = io(SERVER_URL, { autoConnect: false, auth: { token } });
  return socket;
}

export function resetSocket() {
  socket?.disconnect();
  socket = undefined;
}
