import { NextFunction, Request, Response } from 'express';
import { User, IUser } from '../models/user.model';
import { AppError } from '../utils/AppError';
import { verifyAccessToken } from '../utils/jwt';

// Extend Express Request interface to include authenticated user
declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: IUser;
    }
  }
}

export async function authenticate(req: Request, _res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization;

  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    next(new AppError(401, 'UNAUTHORIZED', 'Missing or malformed Authorization header'));
    return;
  }

  const token = authHeader.split(' ')[1];

  try {
    const claims = verifyAccessToken(token);

    const user = await User.findById(claims.sub);
    if (!user) {
      next(new AppError(401, 'UNAUTHORIZED', 'User associated with this token no longer exists'));
      return;
    }

    req.user = user;
    next();
  } catch (error) {
    next(error);
  }
}
