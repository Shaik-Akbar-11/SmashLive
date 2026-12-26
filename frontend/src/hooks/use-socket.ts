import { useEffect, useRef, useState } from 'react';
import { io, Socket } from 'socket.io-client';
import { AuthService } from '@/services/auth.service';

const RAW_API_URL = import.meta.env.VITE_API_URL || '';
const SOCKET_URL =
  import.meta.env.VITE_SOCKET_URL ||
  (RAW_API_URL.startsWith('http')
    ? RAW_API_URL.replace(/\/api\/?$/, '')
    : import.meta.env.PROD
      ? 'https://smashlive.onrender.com'
      : 'http://localhost:5001');

export type SocketConnectionState = 'connecting' | 'connected' | 'reconnecting' | 'offline';

const DELAYED_THRESHOLD_MS = 8_000;

let globalSocket: Socket | null = null;
let everConnected = false;

function getSocket(): Socket {
  if (!globalSocket) {
    globalSocket = io(SOCKET_URL, {
      withCredentials: true,
      transports: ['websocket', 'polling'],
      reconnection: true,
      reconnectionAttempts: Infinity,
      reconnectionDelay: 1500,
      reconnectionDelayMax: 15_000,
      timeout: 20_000,
      auth: (cb) => {
        const token = AuthService.getToken();
        cb(token ? { token } : {});
      },
    });

    globalSocket.on('connect', () => {
      everConnected = true;
      const token = AuthService.getToken();
      if (token) {
        globalSocket?.emit('user:subscribe', token);
      }
    });
  } else if (globalSocket.disconnected && (typeof navigator === 'undefined' || navigator.onLine)) {
    globalSocket.connect();
  }
  return globalSocket;
}

export function useSocketStatus() {
  const isBrowserOffline = () => typeof navigator !== 'undefined' && navigator.onLine === false;

  const [connectionState, setConnectionState] = useState<SocketConnectionState>(() => {
    if (isBrowserOffline()) return 'offline';
    if (globalSocket?.connected) return 'connected';
    return everConnected ? 'reconnecting' : 'connecting';
  });
  const [isDelayed, setIsDelayed] = useState<boolean>(false);
  const [lastSyncedAt, setLastSyncedAt] = useState<Date>(new Date());
  const delayTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const socket = getSocket();

    const clearDelayTimer = () => {
      if (delayTimerRef.current) {
        clearTimeout(delayTimerRef.current);
        delayTimerRef.current = null;
      }
    };

    const scheduleDelayed = () => {
      if (delayTimerRef.current) return;
      delayTimerRef.current = setTimeout(() => {
        setIsDelayed(true);
        delayTimerRef.current = null;
      }, DELAYED_THRESHOLD_MS);
    };

    const onConnect = () => {
      clearDelayTimer();
      setConnectionState('connected');
      setIsDelayed(false);
      setLastSyncedAt(new Date());
    };

    const onDisconnect = () => {
      if (isBrowserOffline()) {
        setConnectionState('offline');
      } else {
        setConnectionState('reconnecting');
      }
      scheduleDelayed();
    };

    const onConnectError = () => {
      if (isBrowserOffline()) {
        setConnectionState('offline');
      } else {
        setConnectionState('reconnecting');
      }
      scheduleDelayed();
    };

    const onReconnectAttempt = () => {
      if (isBrowserOffline()) {
        setConnectionState('offline');
      } else {
        setConnectionState((prev) => (prev === 'connected' ? 'reconnecting' : prev));
      }
    };

    const onSyncEvent = () => {
      setLastSyncedAt(new Date());
    };

    const onOnline = () => {
      setConnectionState(socket.connected ? 'connected' : 'reconnecting');
      if (socket.disconnected) {
        socket.connect();
      }
    };

    const onOffline = () => {
      setConnectionState('offline');
      scheduleDelayed();
    };

    if (socket.connected) {
      onConnect();
    } else if (isBrowserOffline()) {
      setConnectionState('offline');
      scheduleDelayed();
    }

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('connect_error', onConnectError);
    socket.io.on('reconnect_attempt', onReconnectAttempt);
    socket.on('feed:score_update', onSyncEvent);
    socket.on('score:update', onSyncEvent);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);

    return () => {
      clearDelayTimer();
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('connect_error', onConnectError);
      socket.io.off('reconnect_attempt', onReconnectAttempt);
      socket.off('feed:score_update', onSyncEvent);
      socket.off('score:update', onSyncEvent);
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  return {
    connected: connectionState === 'connected',
    connectionState,
    isDelayed,
    lastSyncedAt,
  };
}

export function useSocketEvent(event: string, handler: (data: any) => void) {
  const handlerRef = useRef(handler);
  handlerRef.current = handler;

  useEffect(() => {
    const socket = getSocket();
    const fn = (data: any) => handlerRef.current(data);
    socket.on(event, fn);
    return () => {
      socket.off(event, fn);
    };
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
