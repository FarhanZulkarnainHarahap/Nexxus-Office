import type { RequestHandler } from "express";
import { z } from "zod";
import { badRequest } from "../utils/errors.js";

type Schemas = { body?: z.ZodType; query?: z.ZodType; params?: z.ZodType };

/** Validates and replaces req.body / req.query / req.params with parsed values (stored on res.locals for query). */
export const validate =
  (schemas: Schemas): RequestHandler =>
  (req, res, next) => {
    for (const key of ["body", "query", "params"] as const) {
      const schema = schemas[key];
      if (!schema) continue;
      const result = schema.safeParse(req[key]);
      if (!result.success) return next(badRequest(`Invalid ${key}`, z.flattenError(result.error)));
      if (key === "query") res.locals.query = result.data;
      else (req as unknown as Record<string, unknown>)[key] = result.data;
    }
    next();
  };
