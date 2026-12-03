import {
  CallHandler,
  ExecutionContext,
  Injectable,
  Logger,
  NestInterceptor,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { Observable, tap } from 'rxjs';

/** Log estructurado de cada petición HTTP: método, ruta, estado, duración, usuario. */
@Injectable()
export class LoggingInterceptor implements NestInterceptor {
  private readonly logger = new Logger('HTTP');

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const req = context
      .switchToHttp()
      .getRequest<Request & { user?: { id: string } }>();
    const start = Date.now();
    const log = (status: number) =>
      this.logger.log(
        JSON.stringify({
          method: req.method,
          path: req.originalUrl?.split('?')[0],
          status,
          ms: Date.now() - start,
          user: req.user?.id,
        }),
      );
    return next.handle().pipe(
      tap({
        next: () =>
          log(context.switchToHttp().getResponse<Response>().statusCode),
        error: (err: { status?: number }) => log(err?.status ?? 500),
      }),
    );
  }
}
