import { io, type Socket } from 'socket.io-client';
import { ASSET_ORIGIN } from './api';

let socketInstance: Socket | null = null;

export function getSocket(): Socket {
  if (!socketInstance) {
    socketInstance = io(ASSET_ORIGIN, {
      withCredentials: true,
      transports: ['websocket', 'polling'],
    });
  }
  return socketInstance;
}
