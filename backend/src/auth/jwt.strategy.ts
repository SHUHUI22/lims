import { Injectable, UnauthorizedException } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';

type JwtPayload = {
   user_id: string;
   role: string;
   // set only on password reset links (see AuthService.forgotPassword)
   purpose?: string;
};

@Injectable()
export class JwtStrategy extends PassportStrategy(Strategy, 'jwt') {
   constructor() {
      const jwtSecret = process.env.JWT_SECRET;

      if (!jwtSecret) {
         throw new Error('JWT_SECRET is not set');
      }

      super({
         jwtFromRequest: ExtractJwt.fromAuthHeaderAsBearerToken(),
         ignoreExpiration: false,
         secretOrKey: jwtSecret,
      });
   }

   // Only login tokens are accepted: a password reset link is signed with the same secret,
   // but carries a purpose and no role, so it must never work as a login
   validate(payload: JwtPayload) {
      if (payload.purpose || !payload.user_id || !payload.role) {
         throw new UnauthorizedException();
      }
      return payload;
   }
}
