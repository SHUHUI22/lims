import { Injectable } from '@nestjs/common';
import { PassportStrategy } from '@nestjs/passport';
import { ExtractJwt, Strategy } from 'passport-jwt';

type JwtPayload = {
   user_id: string;
   role: string;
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

   validate(payload: JwtPayload) {
      return payload;
   }
}
