/**
 * TOTP gate for the console (issue #75). The decision is pure so the flow can be
 * tested without a browser: enrollment is forced on the first login, and an
 * enrolled account must present a second factor before any screen loads.
 */
export type AssuranceLevel = 'aal1' | 'aal2' | null;

export type MfaStep = 'ready' | 'enroll' | 'challenge' | 'blocked';

export interface MfaState {
  /** The token the client currently holds. */
  readonly currentLevel: AssuranceLevel;
  /** What the server would grant after a challenge; null when no factor exists. */
  readonly nextLevel: AssuranceLevel;
  readonly verifiedFactors: number;
  readonly canOpenConsole: boolean;
}

export function nextMfaStep(state: MfaState): MfaStep {
  if (!state.canOpenConsole) return 'blocked';
  if (state.verifiedFactors === 0) return 'enroll';
  if (state.nextLevel === 'aal2' && state.currentLevel !== 'aal2') return 'challenge';
  return 'ready';
}
