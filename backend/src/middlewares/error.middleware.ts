import { Request, Response, NextFunction } from 'express';

export const notFound = (req: Request, res: Response) => {
  res.status(404).json({
    message: `Not Found - ${req.originalUrl}`
  });
};

export const errorHandler = (err: any, req: Request, res: Response, next: NextFunction) => {
  const errStatus = typeof err.statusCode === 'number' ? err.statusCode
    : typeof err.status === 'number' ? err.status
    : null;
  const statusCode = errStatus || (res.statusCode === 200 ? 500 : res.statusCode);
  const isProd = process.env.NODE_ENV === 'production';
  res.status(statusCode).json({
    message: isProd && statusCode >= 500 ? 'Internal Server Error' : (err.message || 'Internal Server Error'),
    stack: isProd ? undefined : err.stack,
  });
};
