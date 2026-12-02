import type { NextFunction, Request, Response } from "express";
import type { UserRole } from "@wellora/shared";
import { env } from "../config/env.js";
import { AppError } from "../lib/errors.js";
import { verifySessionToken } from "../lib/jwt.js";
import { prisma } from "../lib/prisma.js";

export interface AuthenticatedContext {
  userId: string;
  role: UserRole;
  email: string;
}

declare global {
  namespace Express {
    interface Request {
      auth?: AuthenticatedContext;
    }
  }
}

export async function authenticate(
  req: Request,
  _res: Response,
  next: NextFunction
) {
  try {
    const cookieToken = req.cookies?.[env.COOKIE_NAME] as string | undefined;
    const authHeader = req.header("Authorization");
    const bearerToken =
      authHeader && authHeader.startsWith("Bearer ")
        ? authHeader.slice(7).trim()
        : undefined;

    const token = cookieToken || bearerToken;
    if (!token) {
      return next(AppError.unauthorized("Authentication session missing"));
    }

    const payload = verifySessionToken(token);
    const user = await prisma.user.findUnique({
      where: { id: payload.sub },
      select: { id: true, role: true, email: true, isActive: true },
    });

    if (!user || !user.isActive) {
      return next(AppError.unauthorized("Invalid or inactive session"));
    }

    req.auth = {
      userId: user.id,
      role: user.role as UserRole,
      email: user.email,
    };

    return next();
  } catch {
    return next(AppError.unauthorized("Invalid or expired session"));
  }
}

export function requireRole(...allowedRoles: UserRole[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    if (!req.auth) {
      return next(AppError.unauthorized());
    }
    if (!allowedRoles.includes(req.auth.role)) {
      return next(AppError.forbidden("Insufficient permissions"));
    }
    return next();
  };
}
