import type { ZodTypeAny } from 'zod';
import { Request, Response, NextFunction } from 'express';

export function validate(schema: ZodTypeAny) {
  return (req: Request, res: Response, next: NextFunction) => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      const details = result.error.flatten();
      return res.status(400).json({ error: 'ValidationError', details });
    }
    req.body = result.data;
    next();
  };
}
