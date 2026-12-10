import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { AuthGuard } from '@nestjs/passport';
import { App } from 'supertest/types';
import { AllExceptionsFilter } from '../filters/all-exceptions.filter';
import { createValidationPipe } from './validation.pipe';
import { BreakdownController } from '../../equipment-history/breakdown.controller';
import { BreakdownService } from '../../equipment-history/breakdown.service';
import { EquipmentAdminGuard } from '../../equipment-management/equipment-admin.guard';

// The validation pipe and the exception filter set up as in main.ts, on a real route:
// a request with missing fields never reaches the service.
describe('validation over HTTP', () => {
   let app: INestApplication<App>;
   const createRecord = jest.fn().mockResolvedValue({ breakdown_id: 'b1' });
   const url = '/equipment-management/11111111-1111-4111-8111-111111111111/breakdown-history';

   beforeAll(async () => {
      const moduleRef = await Test.createTestingModule({
         controllers: [BreakdownController],
         providers: [{ provide: BreakdownService, useValue: { createRecord } }],
      })
         .overrideGuard(AuthGuard('jwt'))
         .useValue({ canActivate: () => true })
         .overrideGuard(EquipmentAdminGuard)
         .useValue({ canActivate: () => true })
         .compile();

      app = moduleRef.createNestApplication();
      app.useGlobalFilters(new AllExceptionsFilter());
      app.useGlobalPipes(createValidationPipe());
      await app.init();
   });

   afterAll(() => app.close());
   beforeEach(() => createRecord.mockClear());

   it('rejects a body with missing and blank fields with 400 validation_failed', async () => {
      const res = await request(app.getHttpServer()).post(url).send({ issue: '   ' });

      expect(res.status).toBe(400);
      expect(res.body).toEqual({
         statusCode: 400,
         code: 'validation_failed',
         fields: ['date_reported', 'issue', 'status'],
      });
      expect(createRecord).not.toHaveBeenCalled();
   });

   it('passes a valid body to the service, trimmed and without unknown fields', async () => {
      const res = await request(app.getHttpServer()).post(url).send({
         date_reported: '2026-09-12',
         issue: '  Lamp failed  ',
         status: 'PENDING',
         resolved_date: null,
         unknown: 'dropped',
      });

      expect(res.status).toBe(201);
      const [, body] = createRecord.mock.calls[0] as [string, Record<string, unknown>];
      expect(body.issue).toBe('Lamp failed');
      expect(body).not.toHaveProperty('unknown');
   });
});
