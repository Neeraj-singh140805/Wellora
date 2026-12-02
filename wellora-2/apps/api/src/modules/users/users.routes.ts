import { Router } from "express";
import { updateUserSchema, type UpdateUserInput } from "@wellora/shared";
import { AppError } from "../../lib/errors.js";
import { prisma } from "../../lib/prisma.js";
import { serializeUser } from "../../lib/serializers.js";
import { authenticate } from "../../middleware/auth.js";
import { validateBody } from "../../middleware/validate.js";

export const usersRouter = Router();

usersRouter.use(authenticate);

usersRouter.get("/me", async (req, res, next) => {
  try {
    const user = await prisma.user.findUnique({
      where: { id: req.auth!.userId },
      include: { fitnessProfile: true },
    });
    if (!user) {
      return next(AppError.notFound("User not found"));
    }
    return res.json({ success: true, data: { user: serializeUser(user) } });
  } catch (err) {
    return next(err);
  }
});

usersRouter.patch("/me", validateBody(updateUserSchema), async (req, res, next) => {
  try {
    const data = req.body as UpdateUserInput;
    const updated = await prisma.user.update({
      where: { id: req.auth!.userId },
      data: {
        ...(data.name !== undefined ? { name: data.name } : {}),
        ...(data.avatarUrl !== undefined ? { avatarUrl: data.avatarUrl } : {}),
      },
      include: { fitnessProfile: true },
    });

    return res.json({ success: true, data: { user: serializeUser(updated) } });
  } catch (err) {
    return next(err);
  }
});
