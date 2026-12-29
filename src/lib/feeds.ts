import { useCallback, useEffect, useRef, useState } from 'react';
import { fetchTiles, PAGE_SIZE, type Feed } from './api';
import { useSession } from './session';
import type { Tile } from './types';

interface Cached { tiles: Tile[]; page: number; done: boolean }

// Feeds stay in memory so going back lands on the same wall at the same place.
const cache = new Map<string, Cached>();
export const clearFeeds = () => cache.clear();

export function useFeed(feed: Feed) {
  const { userId, ready, prime } = useSession();
  const key = JSON.stringify([feed, userId]);
  const [, redraw] = useState(0);
  const [error, setError] = useState<{ key: string; message: string } | null>(null);
  const loading = useRef<string | null>(null);
  const state = cache.get(key);

  const loadMore = useCallback(async () => {
    const current = cache.get(key);
    if (!ready || current?.done || loading.current === key) return;
    loading.current = key;
    setError(null);
    try {
      const page = current?.page ?? 0;
      const batch = await fetchTiles(JSON.parse(key)[0] as Feed, page);
      const seen = new Set(current?.tiles.map((tile) => tile.id));
      const tiles = [...(current?.tiles ?? []), ...batch.filter((tile) => !seen.has(tile.id))];
      cache.set(key, { tiles, page: page + 1, done: batch.length < PAGE_SIZE });
      void prime(batch.map((tile) => tile.id));
    } catch (cause) {
      setError({ key, message: (cause as Error).message });
    } finally {
      if (loading.current === key) loading.current = null;
      redraw((n) => n + 1);
    }
  }, [key, ready, prime]);

  useEffect(() => { if (!cache.has(key)) void loadMore(); }, [key, loadMore]);

  return {
    tiles: state?.tiles ?? [],
    loaded: state !== undefined,
    done: state?.done ?? false,
    error: error?.key === key ? error.message : null,
    loadMore,
  };
}
