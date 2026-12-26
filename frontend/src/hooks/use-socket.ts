import { useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';

const RAW_API_URL = import.meta.env.VITE_API_URL || '';
const SOCKET_URL =
  import.meta.env.VITE_SOCKET_URL ||
  (RAW_API_URL.startsWith('http')
    ? RAW_API_URL.replace(/\/api\/?$/, '')
    : import.meta.env.PROD
      ? 'https://smashlive.onrender.com'
      : 'http://localhost:5001');

let globalSocket: Socket | null = null;

function getSocket(): Socket {
  if (!globalSocket) {
    globalSocket = io(SOCKET_URL, {
      reconnection: true,
      reconnectionAttempts: 15,
      reconnectionDelay: 1500,
      reconnectionDelayMax: 10_000,
    });
  } else if (globalSocket.disconnected) {
    globalSocket.connect();
  }
  return globalSocket;
}

export function useSocketStatus() {
  const [connected, setConnected] = useState<boolean>(() => Boolean(globalSocket?.connected));
  const [lastSyncedAt, setLastSyncedAt] = useState<Date>(new Date());

  useEffect(() => {
    const socket = getSocket();
    const onConnect = () => { setConnected(true); setLastSyncedAt(new Date()); };
    const onDisconnect = () => setConnected(false);
    const onAny = () => setLastSyncedAt(new Date());

    setConnected(socket.connected);
    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('feed:score_update', onAny);
    socket.on('score:update', onAny);
    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('feed:score_update', onAny);
      socket.off('score:update', onAny);
    };
  }, []);

  return { connected, lastSyncedAt };
}

export function useSocketEvent(event: string, handler: (data: any) => void) {
  const handlerRef = useRef(handler);
  handlerRef.current = handler;

  useEffect(() => {
    const socket = getSocket();
    const fn = (data: any) => handlerRef.current(data);
    socket.on(event, fn);
    return () => { socket.off(event, fn); };
  }, [event]);
}

export function useMatchRoom(matchId: string | undefined) {
  useEffect(() => {
    if (!matchId) return;
    const socket = getSocket();
    const join = () => socket.emit('match:join', matchId);
    join();
    // Automatically re-join the room after any reconnect so live updates resume
    socket.on('connect', join);
    return () => {
      socket.off('connect', join);
      socket.emit('match:leave', matchId);
    };
  }, [matchId]);
}

export { getSocket };
