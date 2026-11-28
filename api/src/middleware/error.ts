import type { ErrorRequestHandler, RequestHandler } from "express";
import { HttpError } from "../utils/errors.js";
import { logger } from "../lib/logger.js";
import { isProd } from "../config/env.js";

export const notFoundHandler: RequestHandler = (req, res) => {
  res.status(404).json({ error: { code: "not_found", message: `Route ${req.method} ${req.path} not found` } });
};

export const errorHandler: ErrorRequestHandler = (err, req, res, _next) => {
  if (err instanceof HttpError) {
    res.status(err.status).json({ error: { code: err.code, message: err.message, details: err.details } });
    return;
  }
  if (err?.type === "entity.too.large") {
    res.status(413).json({ error: { code: "payload_too_large", message: "Request body too large" } });
    return;
  }
  if (err?.type === "entity.parse.failed") {
    res.status(400).json({ error: { code: "bad_request", message: "Malformed JSON" } });
    return;
  }
  if (err?.name === "MulterError") {
    res.status(err.code === "LIMIT_FILE_SIZE" ? 413 : 400).json({ error: { code: "upload_rejected", message: err.message } });
    return;
  }
  if (err?.code === "P2025") {
    res.status(404).json({ error: { code: "not_found", message: "Resource not found" } });
    return;
  }
  logger.error({ err, path: req.path }, "unhandled error");
  res.status(500).json({ error: { code: "internal", message: isProd ? "Internal server error" : String(err?.message ?? err) } });
};
