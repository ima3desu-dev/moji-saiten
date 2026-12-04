import type { GradeOutcome } from '../app/gradePhoto';
import type { GlyphRenderer } from '../scoring/glyph';
import type { Scorer } from '../scoring/types';
import type { KV } from '../store/storage';

export type Route =
  | { name: 'profiles' }
  | { name: 'home' }
  | { name: 'print'; setId: number }
  | { name: 'capture' }
  | { name: 'result'; outcome: Extract<GradeOutcome, { kind: 'ok' }>; at: string }
  | { name: 'history' }
  | { name: 'diary' };

export interface AppContext {
  kv: KV & { readonly persistent: boolean };
  scorer: Scorer;
  /** お手本の字(日記の見方で使う) */
  glyphs: GlyphRenderer;
  profileId: string | null;
  go(route: Route): void;
}
