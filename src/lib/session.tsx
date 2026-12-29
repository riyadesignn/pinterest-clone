import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { supabase } from './supabase';
import type { Profile } from './types';

interface SessionState {
  ready: boolean;
  userId: string | null;
  profile: Profile | null;
  refreshProfile: () => Promise<void>;
  /** tile id -> ids of the person's own boards it is saved on */
  saves: ReadonlyMap<string, ReadonlySet<string>>;
  likes: ReadonlySet<string>;
  /** loads this person's saves and likes for the tiles now on screen */
  prime: (tileIds: string[]) => Promise<void>;
  markSaved: (tileId: string, boardId: string, saved: boolean) => void;
  markLiked: (tileId: string, liked: boolean) => void;
}

const SessionContext = createContext<SessionState | null>(null);
const NO_SAVES: ReadonlyMap<string, ReadonlySet<string>> = new Map();
const NO_LIKES: ReadonlySet<string> = new Set();

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [ready, setReady] = useState(false);
  const [profile, setProfile] = useState<Profile | null>(null);
  const [saves, setSaves] = useState(NO_SAVES);
  const [likes, setLikes] = useState(NO_LIKES);
  const userId = session?.user.id ?? null;

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setReady(true); });
    const { data } = supabase.auth.onAuthStateChange((_event, next) => setSession(next));
    return () => data.subscription.unsubscribe();
  }, []);

  const refreshProfile = useCallback(async () => {
    if (!userId) return setProfile(null);
    const { data } = await supabase.from('profiles').select('*').eq('id', userId).maybeSingle();
    setProfile(data as Profile | null);
  }, [userId]);

  useEffect(() => {
    setSaves(NO_SAVES);
    setLikes(NO_LIKES);
    void refreshProfile();
  }, [refreshProfile]);

  const prime = useCallback(async (tileIds: string[]) => {
    if (!userId || tileIds.length === 0) return;
    const [saved, liked] = await Promise.all([
      supabase.from('board_tiles').select('board_id, tile_id').eq('saved_by', userId).in('tile_id', tileIds),
      supabase.from('likes').select('tile_id').eq('user_id', userId).in('tile_id', tileIds),
    ]);
    if (saved.data) {
      setSaves((current) => {
        const next = new Map(current);
        tileIds.forEach((id) => next.set(id, new Set()));
        saved.data.forEach((row) => next.set(row.tile_id, new Set([...(next.get(row.tile_id) ?? []), row.board_id])));
        return next;
      });
    }
    if (liked.data) setLikes((current) => new Set([...current, ...liked.data.map((row) => row.tile_id as string)]));
  }, [userId]);

  const markSaved = useCallback((tileId: string, boardId: string, saved: boolean) => {
    setSaves((current) => {
      const boards = new Set(current.get(tileId));
      if (saved) boards.add(boardId); else boards.delete(boardId);
      return new Map(current).set(tileId, boards);
    });
  }, []);

  const markLiked = useCallback((tileId: string, liked: boolean) => {
    setLikes((current) => {
      const next = new Set(current);
      if (liked) next.add(tileId); else next.delete(tileId);
      return next;
    });
  }, []);

  const value = useMemo(
    () => ({ ready, userId, profile, refreshProfile, saves, likes, prime, markSaved, markLiked }),
    [ready, userId, profile, refreshProfile, saves, likes, prime, markSaved, markLiked],
  );
  return <SessionContext value={value}>{children}</SessionContext>;
}

export function useSession() {
  const state = useContext(SessionContext);
  if (!state) throw new Error('useSession needs SessionProvider');
  return state;
}
