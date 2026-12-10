import { BadRequestException, ValidationError, ValidationPipe } from '@nestjs/common';

// names of the fields that failed, with nested ones as "responses.0.remark"
function failedFields(errors: ValidationError[], parent = ''): string[] {
   return errors.flatMap((error) => {
      const path = parent ? `${parent}.${error.property}` : error.property;
      const own = error.constraints ? [path] : [];
      return [...own, ...failedFields(error.children ?? [], path)];
   });
}

/**
 * Checks every request body and query that is typed with a DTO class:
 * - whitelist: drops properties the DTO does not declare
 * - transform: turns the plain object into the DTO class (applying @Trim, @Type, ...)
 * A failure is a 400 with the code `validation_failed` and the failed field names.
 */
export function createValidationPipe() {
   return new ValidationPipe({
      whitelist: true,
      transform: true,
      exceptionFactory: (errors) =>
         new BadRequestException({
            code: 'validation_failed',
            fields: [...new Set(failedFields(errors))],
         }),
   });
}
