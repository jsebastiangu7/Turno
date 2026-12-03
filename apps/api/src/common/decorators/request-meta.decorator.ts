import { createParamDecorator, ExecutionContext } from '@nestjs/common';
import type { Request } from 'express';

export interface RequestMeta {
  ip?: string;
  userAgent?: string;
}

export function extractMeta(req: Request): RequestMeta {
  return { ip: req.ip, userAgent: req.headers['user-agent']?.slice(0, 255) };
}

/** IP y user-agent de la petición, para auditoría. */
export const ReqMeta = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): RequestMeta => {
    return extractMeta(ctx.switchToHttp().getRequest<Request>());
  },
);
