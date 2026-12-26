import { useSocketEvent } from './use-socket';
import { showSuccess } from '@/utils/toast';
import { AuthService } from '@/services/auth.service';

/**
 * Real-time private notification listener.
 * Subscribes strictly to server-persisted `notification:new` events delivered
 * to the authenticated user's private `user:<userId>` Socket.IO room.
 */
export function useNotifications() {
  const active = AuthService.isLoggedIn() && Boolean(AuthService.getToken());

  useSocketEvent('notification:new', (payload: any) => {
    if (!active || !payload?.message) return;
    showSuccess(payload.title ? `${payload.title}: ${payload.message}` : payload.message);
    window.dispatchEvent(
      new CustomEvent('smashlive:notification', {
        detail: {
          _id: payload._id,
          type: payload.type,
          title: payload.title,
          message: payload.message,
          link: payload.link,
          metadata: payload.metadata || {},
          createdAt: payload.createdAt || new Date().toISOString(),
        },
      })
    );
  });
}
