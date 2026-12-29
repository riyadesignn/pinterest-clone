import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { Bookmark, Play } from 'lucide-react';
import { useFeed } from '../lib/feeds';
import type { Feed } from '../lib/api';
import { mediaUrl } from '../lib/supabase';
import { useSession } from '../lib/session';
import type { Tile } from '../lib/types';
import { useSaveDialog } from './SaveDialog';
import { Notice } from './ui';

const GAP = 6;
const MAX_RATIO = 2.1; // very tall images are cropped on the wall and shown whole on their own page

/** Tiles are positioned by hand so the reading and tab order stays newest-first, row by row. */
function layOut(tiles: Tile[], width: number) {
  const columns = Math.max(2, Math.round(width / 250));
  const side = (width - GAP * (columns - 1)) / columns;
  const heights = new Array<number>(columns).fill(0);
  const places = tiles.map((tile) => {
    const column = heights.indexOf(Math.min(...heights));
    const height = Math.round(side * Math.min(MAX_RATIO, Math.max(0.5, tile.height / tile.width)));
    const place = { left: column * (side + GAP), top: heights[column], width: side, height };
    heights[column] += height + GAP;
    return place;
  });
  return { places, height: Math.max(0, ...heights) - GAP };
}

export function Wall({ feed, empty }: { feed: Feed; empty: ReactNode }) {
  const { tiles, loaded, done, error, loadMore } = useFeed(feed);
  const wall = useRef<HTMLDivElement>(null);
  const sentinel = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);

  useLayoutEffect(() => {
    const element = wall.current!;
    const measure = () => setWidth(element.clientWidth);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (!loaded || done || error) return;
    const observer = new IntersectionObserver(([entry]) => { if (entry.isIntersecting) void loadMore(); }, { rootMargin: '900px' });
    observer.observe(sentinel.current!);
    return () => observer.disconnect();
  }, [loaded, done, error, loadMore, tiles.length]);

  const { places, height } = useMemo(() => layOut(tiles, width), [tiles, width]);

  return (
    <>
      <div className="wall" ref={wall} style={{ height: width && tiles.length ? height : undefined }}>
        {width > 0 && tiles.map((tile, index) => <WallTile key={tile.id} tile={tile} place={places[index]} />)}
      </div>
      <div ref={sentinel} />
      {!loaded && !error && <p className="loading" role="status">Loading tiles…</p>}
      {error && (
        <Notice title={navigator.onLine ? 'These tiles didn’t load' : 'You’re offline'}>
          <p>{navigator.onLine ? error : 'Reconnect to see new tiles.'}</p>
          <button className="button" onClick={() => void loadMore()}>Try again</button>
        </Notice>
      )}
      {loaded && tiles.length === 0 && empty}
    </>
  );
}

function WallTile({ tile, place }: { tile: Tile; place: { left: number; top: number; width: number; height: number } }) {
  const { saves } = useSession();
  const openSave = useSaveDialog();
  const video = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(false);
  const saved = (saves.get(tile.id)?.size ?? 0) > 0;
  const canPreview = tile.media_kind === 'video';

  return (
    <article className="tile" style={{ ...place, backgroundColor: tile.color_hex }}
      onPointerEnter={(event) => { if (canPreview && event.pointerType === 'mouse') setPlaying(true); }}
      onPointerLeave={() => setPlaying(false)}>
      <Link to={`/tile/${tile.id}`} aria-label={`${tile.title}, by ${tile.creator.display_name}${canPreview ? ', video' : ''}`}>
        <img src={mediaUrl(tile.preview_path)} alt="" loading="lazy" decoding="async" crossOrigin="anonymous" />
        {playing && <video ref={video} src={mediaUrl(tile.media_path)} muted loop autoPlay playsInline />}
        {canPreview && !playing && <span className="play-mark"><Play size={16} fill="currentColor" /></span>}
        <span className="tile-title">{tile.title}</span>
      </Link>
      <button type="button" className="save-mark" data-saved={saved || undefined} onClick={() => openSave(tile)}
        aria-label={saved ? `Saved. Change boards for ${tile.title}` : `Save ${tile.title}`}>
        <Bookmark size={18} fill={saved ? 'currentColor' : 'none'} />
      </button>
    </article>
  );
}
