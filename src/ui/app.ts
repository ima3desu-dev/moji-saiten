import type { GradeOutcome } from '../app/gradePhoto';
import type { Scorer } from '../scoring/types';
import type { KV } from '../store/storage';

export type Route =
  | { name: 'profiles' }
  | { name: 'home' }
  | { name: 'print'; setId: number }
  | { name: 'capture' }
  | { name: 'result'; outcome: Extract<GradeOutcome, { kind: 'ok' }>; at: string }
  | { name: 'history' };

export interface AppContext {
  kv: KV & { readonly persistent: boolean };
  scorer: Scorer;
  profileId: string | null;
  go(route: Route): void;
}
