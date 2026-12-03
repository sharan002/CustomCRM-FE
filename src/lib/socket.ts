import { io, Socket } from 'socket.io-client';
import { SOCKET_PATH, SOCKET_URL } from './config';

let socketInstance: Socket | null = null;
let socketToken: string | null = null;

/** One shared Socket.IO connection per login token (chat, notifications, WhatsApp template updates). */
export function getSocket(): Socket | null {
  const token = localStorage.getItem('crm_token');
  if (!token) return null;
  if (socketInstance && socketToken === token) return socketInstance;
  if (socketInstance) socketInstance.disconnect();
  socketToken = token;
  socketInstance = io(SOCKET_URL, {
    path: SOCKET_PATH,
    auth: { token },
    transports: ['websocket', 'polling'],
    reconnection: true,
    reconnectionAttempts: 10,
    reconnectionDelay: 2000,
  });
  return socketInstance;
}

export function disconnectSocket() {
  if (socketInstance) { socketInstance.disconnect(); socketInstance = null; socketToken = null; }
}
