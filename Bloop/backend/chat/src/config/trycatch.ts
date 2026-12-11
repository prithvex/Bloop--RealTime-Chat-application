
import type { NextFunction, Request, Response, RequestHandler } from "express";

const TryCatch = (handler: RequestHandler): RequestHandler => {
  return async (req: Request, res: Response, next: NextFunction) => {
    try {
      await handler(req, res, next);
    } catch (err: unknown) {
      next(err);
    }
  };
};

export default TryCatch;
