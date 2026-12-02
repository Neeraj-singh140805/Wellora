import { Router } from "express";
import { AppError } from "../../lib/errors.js";
import { prisma } from "../../lib/prisma.js";
import { authenticate } from "../../middleware/auth.js";

export const notificationsRouter = Router();

notificationsRouter.use(authenticate);

notificationsRouter.get("/", async (req, res, next) => {
  try {
    const notifications = await prisma.notification.findMany({
      where: { userId: req.auth!.userId },
      orderBy: { createdAt: "desc" },
      take: 30,
    });

    return res.json({
      success: true,
      data: {
        notifications: notifications.map((n) => ({
          id: n.id,
          title: n.title,
          message: n.message,
          type: n.type,
          isRead: n.isRead,
          createdAt: n.createdAt.toISOString(),
        })),
      },
    });
  } catch (err) {
    return next(err);
  }
});

notificationsRouter.patch("/:id/read", async (req, res, next) => {
  try {
    const existing = await prisma.notification.findUnique({
      where: { id: String(req.params.id) },
    });
    if (!existing) return next(AppError.notFound("Notification not found"));
    if (existing.userId !== req.auth!.userId) return next(AppError.forbidden());

    const updated = await prisma.notification.update({
      where: { id: existing.id },
      data: { isRead: true },
    });

    return res.json({ success: true, data: { id: updated.id, isRead: updated.isRead } });
  } catch (err) {
    return next(err);
  }
});

notificationsRouter.post("/read-all", async (req, res, next) => {
  try {
    await prisma.notification.updateMany({
      where: { userId: req.auth!.userId, isRead: false },
      data: { isRead: true },
    });

    return res.json({ success: true, data: { ok: true } });
  } catch (err) {
    return next(err);
  }
});
