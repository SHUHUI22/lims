import 'dotenv/config';
import { PassportStrategy } from '@nestjs/passport';
import { Strategy, Profile } from 'passport-google-oauth20';
import { Injectable } from '@nestjs/common';
import { isAllowedUmLoginEmail } from './um-identity';
import { getGoogleCallbackUrl } from '../common/config/app-urls';

@Injectable()
export class GoogleStrategy extends PassportStrategy(Strategy, 'google') {
   constructor() {
      super({
         // Without Google settings the app still starts (test user and password login keep working);
         // GoogleAuthGuard then answers UM login with "not set up" instead of calling Google
         clientID: process.env.GOOGLE_CLIENT_ID?.trim() || 'not-configured',
         clientSecret: process.env.GOOGLE_CLIENT_SECRET?.trim() || 'not-configured',
         callbackURL: getGoogleCallbackUrl(),
         scope: ['email', 'profile'],
      });
   }

   // validate() runs AFTER Google login success
   // This function extracts user data from Google profile
   validate(accessToken: string, refreshToken: string, profile: Profile) {
      const email = profile.emails?.[0]?.value;
      const isAllowedLogin = !!email && isAllowedUmLoginEmail(email);

      return {
         email,
         full_name: profile.displayName,
         isAllowedLogin,
      };
   }
}
