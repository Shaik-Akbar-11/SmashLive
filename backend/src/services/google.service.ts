import { OAuth2Client } from 'google-auth-library';
import { config } from '../config';

export interface VerifiedGoogleIdentity {
  sub: string;
  email: string;
  emailVerified: boolean;
  name: string;
  picture: string;
}

let oauthClient: OAuth2Client | null = null;

function getClient(): OAuth2Client {
  if (!config.googleClientId) {
    throw new Error('Google Sign-In is not configured on the server yet.');
  }
  if (!oauthClient) {
    oauthClient = new OAuth2Client(config.googleClientId);
  }
  return oauthClient;
}

/**
 * Verify a Google Identity Services ID token strictly on the backend.
 * Checks signature, issuer, audience (GOOGLE_CLIENT_ID), expiration, and email_verified.
 */
export async function verifyGoogleCredential(idToken: string): Promise<VerifiedGoogleIdentity> {
  if (!idToken || typeof idToken !== 'string') {
    throw new Error('Google credential is required.');
  }

  const client = getClient();
  const ticket = await client.verifyIdToken({
    idToken,
    audience: config.googleClientId,
  });
  const payload = ticket.getPayload();

  if (!payload) {
    throw new Error('Invalid Google token payload.');
  }

  const validIssuers = new Set(['accounts.google.com', 'https://accounts.google.com']);
  if (!payload.iss || !validIssuers.has(payload.iss)) {
    throw new Error('Invalid Google token issuer.');
  }
  if (!payload.sub || !payload.email) {
    throw new Error('Google account is missing required identity claims.');
  }
  if (payload.email_verified !== true) {
    throw new Error('Your Google account email address must be verified.');
  }

  return {
    sub: payload.sub,
    email: payload.email.trim().toLowerCase(),
    emailVerified: true,
    name: (payload.name || payload.email.split('@')[0] || 'Player').trim().slice(0, 80),
    picture: payload.picture || '',
  };
}
