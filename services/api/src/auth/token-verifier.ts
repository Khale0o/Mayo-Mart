export const TOKEN_VERIFIER = Symbol('TOKEN_VERIFIER');

export type ExternalAuthProvider = 'FIREBASE';

export interface TokenIdentity {
  provider: ExternalAuthProvider;
  subject: string;
  phoneNumber?: string;
}

export interface TokenVerifier {
  verify(token: string): Promise<TokenIdentity>;
}

export interface VerifiedIdentity extends TokenIdentity {
  phoneNumber: string;
}
