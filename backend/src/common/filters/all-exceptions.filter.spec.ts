import { ArgumentsHost, BadRequestException, ForbiddenException, Logger, NotFoundException, PayloadTooLargeException, UnauthorizedException } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { AllExceptionsFilter } from './all-exceptions.filter';

function run(exception: unknown) {
   const json = jest.fn();
   const status = jest.fn().mockReturnValue({ json });
   const host = {
      switchToHttp: () => ({
         getResponse: () => ({ status }),
         getRequest: () => ({ method: 'GET', url: '/test' }),
      }),
   } as unknown as ArgumentsHost;

   new AllExceptionsFilter().catch(exception, host);
   return { status: status.mock.calls[0][0], body: json.mock.calls[0][0] };
}

function prismaError(code: string) {
   return new Prisma.PrismaClientKnownRequestError('db error', { code, clientVersion: 'test' });
}

describe('AllExceptionsFilter', () => {
   beforeAll(() => jest.spyOn(Logger.prototype, 'error').mockImplementation(() => undefined));

   it('keeps a thrown code and its params', () => {
      expect(run(new BadRequestException({ code: 'star_sc_incomplete', params: { count: 3 } }))).toEqual({
         status: 400,
         body: { statusCode: 400, code: 'star_sc_incomplete', params: { count: 3 } },
      });
   });

   it('gives a generic code to exceptions without one', () => {
      expect(run(new UnauthorizedException()).body.code).toBe('unauthorized');
      expect(run(new ForbiddenException()).body.code).toBe('forbidden');
      expect(run(new NotFoundException('plain text')).body).toMatchObject({ code: 'not_found', message: 'plain text' });
      expect(run(new PayloadTooLargeException()).body.code).toBe('file_too_large');
   });

   it('maps Prisma errors', () => {
      expect(run(prismaError('P2025'))).toEqual({ status: 404, body: { statusCode: 404, code: 'not_found' } });
      expect(run(prismaError('P2002'))).toEqual({ status: 409, body: { statusCode: 409, code: 'already_exists' } });
      expect(run(prismaError('P2003'))).toEqual({ status: 409, body: { statusCode: 409, code: 'record_in_use' } });
   });

   it('hides unexpected errors behind internal_error', () => {
      expect(run(new Error('secret stack detail'))).toEqual({ status: 500, body: { statusCode: 500, code: 'internal_error' } });
      expect(run(prismaError('P9999')).body.code).toBe('internal_error');
   });
});
