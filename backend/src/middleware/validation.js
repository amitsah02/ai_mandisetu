import { z } from "zod";

export const id = z.string().regex(/^[a-f\d]{24}$/i);
export const text = z.string().trim().min(1).max(150);
export const phone = z.string().trim().regex(/^(?:\+[1-9]\d{7,14}|[6-9]\d{9})$/);
export const quantity = z.number().int().positive().max(10000000);
export const money = z.number().positive().max(1000000).multipleOf(0.01);

export function body(shape, { strict = false } = {}) {
  const schema = strict ? z.strictObject(shape) : z.object(shape);
  return (req, res, next) => {
    req.body = schema.parse(req.body);
    next();
  };
}

export function check(value, message, status = 409) {
  if (!value) throw Object.assign(new Error(message), { publicStatus: status });
}

export function handleError(error, req, res, next) {
  if (res.headersSent) return next(error);
  const fail = (code, message) => res.status(code).json({ success: false, message });
  if (error.type === "entity.parse.failed") return fail(400, "Invalid JSON.");
  if (error.type === "entity.too.large") return fail(413, "Request too large.");
  if (error.publicStatus) return fail(error.publicStatus, error.message);
  if (error instanceof z.ZodError) {
    const field = error.issues[0]?.path.join(" ") || "details";
    return fail(400, "Please check " + field + ".");
  }
  if (["CastError", "ValidationError"].includes(error.name)) return fail(400, "Invalid details.");
  if (error.code === 11000) return fail(409, "That record already exists.");
  return fail(500, "Unable to complete the request. Try again.");
}
