import 'dotenv/config';
import { PassportStrategy } from '@nestjs/passport';
import { Strategy, Profile } from 'passport-google-oauth20';
import { Injectable } from '@nestjs/common';
import { getAllowedSsoEmails } from './admin-sso.config';

@Injectable()
export class GoogleStrategy extends PassportStrategy(Strategy, 'google') {
   constructor() {
      super({
         clientID: process.env.GOOGLE_CLIENT_ID!,
         clientSecret: process.env.GOOGLE_CLIENT_SECRET!,
         callbackURL: 'http://localhost:3000/auth/google/callback',
         scope: ['email', 'profile'],
      });
   }

   // validate() runs AFTER Google login success
   // This function extracts user data from Google profile
   async validate(accessToken: string, refreshToken: string, profile: Profile) {
      const email = profile.emails?.[0]?.value;
      const allowedSsoEmails = getAllowedSsoEmails();

      const isAllowedLogin =
         !!email &&
         (email.endsWith('@siswa.um.edu.my') ||
            email.endsWith('@um.edu.my') ||
            allowedSsoEmails.has(email.toLowerCase()));

      return {
         email,
         full_name: profile.displayName,
         isAllowedLogin,
      };
   }
}
