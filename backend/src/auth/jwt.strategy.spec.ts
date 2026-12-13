import { UnauthorizedException } from '@nestjs/common';
import { JwtStrategy } from './jwt.strategy';

describe('JwtStrategy', () => {
   const original = process.env.JWT_SECRET;
   let strategy: JwtStrategy;

   beforeAll(() => {
      process.env.JWT_SECRET = 'test-secret';
      strategy = new JwtStrategy();
   });

   afterAll(() => {
      if (original === undefined) delete process.env.JWT_SECRET;
      else process.env.JWT_SECRET = original;
   });

   it('accepts a login token', () => {
      expect(strategy.validate({ user_id: 'u-1', role: 'UG_STUDENT' })).toEqual({
         user_id: 'u-1',
         role: 'UG_STUDENT',
      });
   });

   it('refuses a password reset link used as a login token', () => {
      expect(() =>
         strategy.validate({ user_id: 'u-1', purpose: 'password_reset' } as never)
      ).toThrow(UnauthorizedException);
   });

   it('refuses a token without a role', () => {
      expect(() => strategy.validate({ user_id: 'u-1' } as never)).toThrow(UnauthorizedException);
   });
});
