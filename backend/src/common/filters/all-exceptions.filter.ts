import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { Response } from 'express';

/**
 * Every error response carries a `code` the frontend translates (`api.<code>`).
 *
 * - An HttpException thrown with `{ code }` is sent as is (plus `statusCode`).
 * - An HttpException without a code (guards, pipes, multer, plain strings)
 *   gets a generic code from its HTTP status.
 * - Prisma errors map to not_found / already_exists / record_in_use.
 * - Anything else is logged and sent as 500 `internal_error`, without details.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
   private readonly logger = new Logger('Exception');

   catch(exception: unknown, host: ArgumentsHost) {
      const res = host.switchToHttp().getResponse<Response>();
      const { status, body } = this.toResponse(exception);

      if (status >= 500) {
         const req = host.switchToHttp().getRequest<{ method?: string; url?: string }>();
         this.logger.error(
            `${req?.method} ${req?.url} -> ${status} ${body.code}`,
            exception instanceof Error ? exception.stack : String(exception),
         );
      }

      res.status(status).json(body);
   }

   private toResponse(exception: unknown): { status: number; body: Record<string, unknown> & { code: string } } {
      if (exception instanceof HttpException) {
         const status = exception.getStatus();
         const raw = exception.getResponse();
         const obj = typeof raw === 'object' && raw !== null ? (raw as Record<string, unknown>) : {};

         if (typeof obj.code === 'string' && obj.code) {
            return { status, body: { ...obj, statusCode: status, code: obj.code } };
         }

         const message = typeof raw === 'string' ? raw : obj.message;
         return { status, body: { statusCode: status, code: codeForStatus(status), message } };
      }

      if (exception instanceof Prisma.PrismaClientKnownRequestError) {
         switch (exception.code) {
            case 'P2025': // record required by the operation was not found
               return generic(HttpStatus.NOT_FOUND, 'not_found');
            case 'P2002': // unique constraint
               return generic(HttpStatus.CONFLICT, 'already_exists');
            case 'P2003': // foreign key constraint
               return generic(HttpStatus.CONFLICT, 'record_in_use');
         }
      }

      return generic(HttpStatus.INTERNAL_SERVER_ERROR, 'internal_error');
   }
}

function generic(status: number, code: string) {
   return { status, body: { statusCode: status, code } };
}

function codeForStatus(status: number): string {
   switch (status) {
      case HttpStatus.BAD_REQUEST: return 'bad_request';
      case HttpStatus.UNAUTHORIZED: return 'unauthorized';
      case HttpStatus.FORBIDDEN: return 'forbidden';
      case HttpStatus.NOT_FOUND: return 'not_found';
      case HttpStatus.CONFLICT: return 'conflict';
      case HttpStatus.PAYLOAD_TOO_LARGE: return 'file_too_large';
      case HttpStatus.TOO_MANY_REQUESTS: return 'too_many_requests';
   }
   return status >= 500 ? 'internal_error' : 'bad_request';
}
