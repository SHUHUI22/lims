import { BadRequestException } from '@nestjs/common';
import { IsArray, IsNotEmpty, IsOptional, IsString, ValidateNested } from 'class-validator';
import { Type } from 'class-transformer';
import { createValidationPipe } from './validation.pipe';
import { Trim } from './trim.decorator';
import { AvailabilityQueryDto } from '../../booking/dto/availability-query.dto';

class ItemDto {
   @IsString()
   @IsNotEmpty()
   name!: string;
}

class SampleDto {
   @Trim()
   @IsString()
   @IsNotEmpty()
   title!: string;

   @IsOptional()
   @IsString()
   note?: string | null;

   @IsArray()
   @ValidateNested({ each: true })
   @Type(() => ItemDto)
   items!: ItemDto[];
}

describe('createValidationPipe', () => {
   const pipe = createValidationPipe();
   const meta = { type: 'body' as const, metatype: SampleDto };

   const run = (value: unknown) => pipe.transform(value, meta);

   it('passes a valid body, trims text and drops undeclared properties', async () => {
      const result = (await run({
         title: '  Hello  ',
         note: null,
         items: [{ name: 'a' }],
         extra: 'dropped',
      })) as SampleDto & { extra?: string };

      expect(result.title).toBe('Hello');
      expect(result.extra).toBeUndefined();
   });

   it('rejects a query with a missing or invalid date (availability)', async () => {
      await expect(
         pipe.transform(
            { start_date: '2026-09-07', end_date: 'not-a-date' },
            { type: 'query', metatype: AvailabilityQueryDto }
         )
      ).rejects.toMatchObject({ response: { code: 'validation_failed', fields: ['end_date'] } });

      await expect(
         pipe.transform(
            { start_date: '2026-09-07' },
            { type: 'query', metatype: AvailabilityQueryDto }
         )
      ).rejects.toMatchObject({ response: { code: 'validation_failed', fields: ['end_date'] } });
   });

   it('rejects missing, blank and nested fields with validation_failed and the field names', async () => {
      try {
         await run({ title: '   ', items: [{ name: '' }] });
         fail('expected a validation error');
      } catch (err) {
         expect(err).toBeInstanceOf(BadRequestException);
         expect((err as BadRequestException).getResponse()).toEqual({
            code: 'validation_failed',
            fields: ['title', 'items.0.name'],
         });
      }
   });
});
