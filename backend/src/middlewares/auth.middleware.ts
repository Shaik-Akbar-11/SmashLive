import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config';
import { User } from '../models/User';

export const protect = async (req: any, res: Response, next: NextFunction) => {
  let token;
  if (req.headers.authorization?.startsWith('Bearer')) {
    token = req.headers.authorization.split(' ')[1];
  }

  if (!token) return res.status(401).json({ message: 'Not authorized' });

  try {
    const decoded: any = jwt.verify(token, config.jwtSecret, { algorithms: ['HS256'] });
    const user = await User.findById(decoded.id).select('-password');
    if (!user) return res.status(401).json({ message: 'Not authorized — user not found' });

    // Revocable session check: reject tokens invalidated by manual logout
    const tokenTv = decoded.tv ?? 0;
    const currentTv = (user as any).tokenVersion ?? 0;
    if (tokenTv !== currentTv) {
      return res.status(401).json({ message: 'Session expired — please sign in again' });
    }

    req.user = user;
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
      const user = await User.findById(decoded.id).select('-password');
      if (user && (decoded.tv ?? 0) === ((user as any).tokenVersion ?? 0)) {
        req.user = user;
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