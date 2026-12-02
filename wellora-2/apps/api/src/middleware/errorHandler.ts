import { Prisma } from "@prisma/client";
import type { NextFunction, Request, Response } from "express";
import { randomUUID } from "node:crypto";
import { ZodError } from "zod";
import { AppError } from "../lib/errors.js";
import { logger } from "../lib/logger.js";

export interface RecordedErrorEvent {
  id: string;
  timestamp: string;
  method: string;
  path: string;
  statusCode: number;
  code: string;
  message: string;
}

const MAX_ERROR_EVENTS = 50;
const recentErrorsBuffer: RecordedErrorEvent[] = [];

function recordErrorEvent(
  req: Request,
  statusCode: number,
  code: string,
  message: string
) {
  if (statusCode < 400) return;
  recentErrorsBuffer.unshift({
    id: randomUUID(),
    timestamp: new Date().toISOString(),
    method: req.method,
    path: req.originalUrl,
    statusCode,
    code,
    message,
  });
  if (recentErrorsBuffer.length > MAX_ERROR_EVENTS) {
    recentErrorsBuffer.length = MAX_ERROR_EVENTS;
  }
}

export function getRecentErrorEvents(): RecordedErrorEvent[] {
  return [...recentErrorsBuffer];
}

export function errorHandler(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction
) {
  if (err instanceof AppError) {
    recordErrorEvent(req, err.statusCode, err.code, err.message);
    return res.status(err.statusCode).json({
      success: false,
      error: {
        code: err.code,
        message: err.message,
        ...(err.details !== undefined ? { details: err.details } : {}),
      },
    });
  }

  if (err instanceof ZodError) {
    recordErrorEvent(req, 400, "VALIDATION_ERROR", "Request validation failed");
    return res.status(400).json({
      success: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "Request validation failed",
        details: err.flatten().fieldErrors,
      },
    });
  }

  if (err instanceof Prisma.PrismaClientKnownRequestError) {
    if (err.code === "P2002") {
      recordErrorEvent(req, 409, "CONFLICT", "Unique constraint conflict");
      return res.status(409).json({
        success: false,
        error: {
          code: "CONFLICT",
          message: "A record with that unique value already exists",
        },
      });
    }
    if (err.code === "P2025") {
      recordErrorEvent(req, 404, "NOT_FOUND", "Requested record not found");
      return res.status(404).json({
        success: false,
        error: {
          code: "NOT_FOUND",
          message: "Requested record was not found",
        },
      });
    }
  }

  logger.error({ err }, "Unhandled server error");
  recordErrorEvent(req, 500, "INTERNAL_ERROR", "Unexpected internal error");
  return res.status(500).json({
    success: false,
    error: {
      code: "INTERNAL_ERROR",
      message: "An unexpected internal error occurred",
    },
  });
}
