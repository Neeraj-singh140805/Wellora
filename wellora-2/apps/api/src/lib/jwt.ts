import type { CookieOptions } from "express";
import jwt, { type SignOptions } from "jsonwebtoken";
import type { UserRole } from "@wellora/shared";
import { env } from "../config/env.js";

export interface SessionJwtPayload {
  sub: string;
  role: UserRole;
  email: string;
}

export function signSessionToken(payload: SessionJwtPayload): string {
  const options: SignOptions = {
    expiresIn: env.JWT_EXPIRES_IN as SignOptions["expiresIn"],
  };
  return jwt.sign(payload, env.JWT_SECRET, options);
}

export function verifySessionToken(token: string): SessionJwtPayload {
  return jwt.verify(token, env.JWT_SECRET) as SessionJwtPayload;
}

export function getSessionCookieOptions(): CookieOptions {
  const isSecure = env.COOKIE_SECURE || env.NODE_ENV === "production";
  return {
    httpOnly: true,
    sameSite: isSecure ? "none" : "lax",
    secure: isSecure,
    path: "/",
    maxAge: 7 * 24 * 60 * 60 * 1000,
  };
}
