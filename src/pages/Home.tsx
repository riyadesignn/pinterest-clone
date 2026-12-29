import { useMemo } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { X } from 'lucide-react';
import type { Feed } from '../lib/api';
import { COLORS, type ColorFamily } from '../lib/types';
import { useSession } from '../lib/session';
import { useTitle } from '../lib/hooks';
import { ColorStrip } from '../components/ColorStrip';
import { Motif } from '../components/Motif';
import { Notice } from '../components/ui';
import { Wall } from '../components/Wall';

const VIEWS = [['new', 'New'], ['popular', 'Most saved'], ['following', 'Following']] as const;

export default function Home() {
  const [params, setParams] = useSearchParams();
  const { ready, userId } = useSession();
  const query = params.get('q') ?? undefined;
  const tag = params.get('tag') ?? undefined;
  const color = COLORS.find((entry) => entry.family === params.get('color'))?.family;
  const requested = params.get('view') ?? 'new';
  const view = requested === 'following' && !userId ? 'new' : requested;
  const filtered = Boolean(query || tag || color);
  useTitle(query ? `“${query}”` : tag ? `#${tag}` : undefined);

  const feed = useMemo<Feed>(() => ({
    source: view === 'following' ? 'following' : 'all',
    sort: view === 'popular' ? 'popular' : 'new',
    query, tag, color,
  }), [view, query, tag, color]);

  const change = (name: string, value: string | undefined) => {
    const next = new URLSearchParams(params);
    if (value) next.set(name, value); else next.delete(name);
    setParams(next);
  };

  return (
    <>
      <ColorStrip value={color} onChange={(next: ColorFamily | undefined) => change('color', next)} />
      {ready && !userId && !filtered && (
        <section className="welcome">
          <Motif columns={16} rows={4} seed={11} />
          <div>
            <h1>Keep what catches your eye</h1>
            <p>Collect images and videos as tiles, sort them onto boards, and find more by colour.</p>
            <Link className="button accent" to="/join">Start a board</Link>
          </div>
        </section>
      )}
      <div className="wall-bar">
        <div className="views" role="group" aria-label="Order tiles">
          {VIEWS.filter(([id]) => id !== 'following' || userId).map(([id, label]) => (
            <button key={id} type="button" aria-pressed={view === id} onClick={() => change('view', id === 'new' ? undefined : id)}>{label}</button>
          ))}
        </div>
        {(query || tag) && (
          <div className="filters">
            {query && <button type="button" className="chip" onClick={() => change('q', undefined)} aria-label={`Clear search ${query}`}>“{query}”<X size={14} /></button>}
            {tag && <button type="button" className="chip" onClick={() => change('tag', undefined)} aria-label={`Clear tag ${tag}`}>#{tag}<X size={14} /></button>}
          </div>
        )}
      </div>
      <Wall feed={feed} empty={
        filtered ? (
          <Notice title="Nothing matches yet">
            <p>Try fewer words, or clear the colour.</p>
            <Link className="button quiet" to="/">Show all tiles</Link>
          </Notice>
        ) : view === 'following' ? (
          <Notice title="Follow someone to fill this wall">
            <p>Open a tile you like and follow the person who added it.</p>
            <Link className="button quiet" to="/">Browse new tiles</Link>
          </Notice>
        ) : (
          <div className="blank-wall">
            {userId && <Motif columns={12} rows={5} seed={4} />}
            <Notice title="This wall is ready for its first tile">
              <p>Add an image or a short video to get it started.</p>
              <Link className="button" to="/new">Add a tile</Link>
            </Notice>
          </div>
        )
      } />
    </>
  );
}
