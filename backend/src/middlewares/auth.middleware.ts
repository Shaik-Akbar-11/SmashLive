import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config';
import { User } from '../models/User';

export const protect = async (req: any, res: Response, next: NextFunction) => {
  let token;
  if (req.headers.authorization?.startsWith('Bearer ')) {
    token = req.headers.authorization.split(' ')[1];
  }

  if (!token) return res.status(401).json({ message: 'Not authorized' });

  try {
    const decoded: any = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
    const user = await User.findById(decoded.id).select('-passwordHash -googleSub');
    if (!user || user.accountStatus === 'deleted' || user.accountStatus === 'suspended') {
      return res.status(401).json({ message: 'Not authorized — user not found' });
    }

    // Revocable session check: reject tokens invalidated by logout-all / password reset
    const tokenTv = decoded.tv ?? 0;
    const currentTv = (user as any).tokenVersion ?? 0;
    if (tokenTv !== currentTv) {
      return res.status(401).json({ message: 'Session expired — please sign in again' });
    }

    req.user = user;
    req.sessionId = decoded.sid || undefined;
    next();
  } catch {
    res.status(401).json({ message: 'Token failed' });
  }
};

/** Optional auth — populates req.user when a valid, non-revoked HS256 Bearer token is sent; never blocks. */
export const optionalProtect = async (req: any, _res: Response, next: NextFunction) => {
  try {
    const auth = req.headers.authorization;
    if (auth?.startsWith('Bearer ')) {
      const token = auth.split(' ')[1];
      const decoded: any = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
      const user = await User.findById(decoded.id).select('-passwordHash -googleSub');
      if (
        user &&
        user.accountStatus !== 'deleted' &&
        user.accountStatus !== 'suspended' &&
        (decoded.tv ?? 0) === ((user as any).tokenVersion ?? 0)
      ) {
        req.user = user;
        req.sessionId = decoded.sid || undefined;
      }
    }
  } catch {
    // optional auth — continue anonymously
  }
  next();
};

export const authorize = (...roles: string[]) => {
  return (req: any, res: Response, next: NextFunction) => {
    if (!req.user || !roles.includes(req.user.role)) {
      return res.status(403).json({ message: 'User role not authorized' });
    }
    next();
  };
};
