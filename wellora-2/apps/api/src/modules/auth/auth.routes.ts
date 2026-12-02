import argon2 from "argon2";
import { Router } from "express";
import { loginSchema, registerSchema, type RegisterInput, type LoginInput } from "@wellora/shared";
import { env } from "../../config/env.js";
import { AppError } from "../../lib/errors.js";
import { getSessionCookieOptions, signSessionToken } from "../../lib/jwt.js";
import { prisma } from "../../lib/prisma.js";
import { serializeUser } from "../../lib/serializers.js";
import { authenticate } from "../../middleware/auth.js";
import { validateBody } from "../../middleware/validate.js";

export const authRouter = Router();

authRouter.post(
  "/register",
  validateBody(registerSchema),
  async (req, res, next) => {
    try {
      const { name, email, password } = req.body as RegisterInput;

      const existing = await prisma.user.findUnique({ where: { email } });
      if (existing) {
        return next(AppError.conflict("An account with this email already exists"));
      }

      const passwordHash = await argon2.hash(password, {
        type: argon2.argon2id,
      });

      const user = await prisma.user.create({
        data: {
          name,
          email,
          passwordHash,
          role: "USER",
        },
        include: { fitnessProfile: true },
      });

      const token = signSessionToken({
        sub: user.id,
        role: "USER",
        email: user.email,
      });

      res.cookie(env.COOKIE_NAME, token, getSessionCookieOptions());

      return res.status(201).json({
        success: true,
        data: { user: serializeUser(user) },
      });
    } catch (err) {
      return next(err);
    }
  }
);

authRouter.post("/login", validateBody(loginSchema), async (req, res, next) => {
  try {
    const { email, password } = req.body as LoginInput;

    const user = await prisma.user.findUnique({
      where: { email },
      include: { fitnessProfile: true },
    });

    if (!user || !user.isActive) {
      return next(AppError.unauthorized("Invalid email or password"));
    }

    const passwordMatches = await argon2.verify(user.passwordHash, password);
    if (!passwordMatches) {
      return next(AppError.unauthorized("Invalid email or password"));
    }

    const token = signSessionToken({
      sub: user.id,
      role: user.role,
      email: user.email,
    });

    res.cookie(env.COOKIE_NAME, token, getSessionCookieOptions());

    return res.json({
      success: true,
      data: { user: serializeUser(user) },
    });
  } catch (err) {
    return next(err);
  }
});

authRouter.post("/logout", (_req, res) => {
  res.clearCookie(env.COOKIE_NAME, {
    ...getSessionCookieOptions(),
    maxAge: undefined,
  });

  return res.json({
    success: true,
    data: { message: "Logged out successfully" },
  });
});

authRouter.get("/me", authenticate, async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.auth!.userId },
      include: { fitnessProfile: true },
    });

    if (!user) {
      return next(AppError.notFound("User account not found"));
    }

    return res.json({
      success: true,
      data: { user: serializeUser(user) },
    });
  } catch (err) {
    return next(err);
  }
});
