import { useEffect, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { ExternalLink, Lock } from 'lucide-react';
import { fetchBoards, fetchProfile, type Feed } from '../lib/api';
import { mediaUrl } from '../lib/supabase';
import { useTitle } from '../lib/hooks';
import { useSession } from '../lib/session';
import type { Board, ProfileCard } from '../lib/types';
import { Follow } from '../components/Follow';
import { Avatar, Notice } from '../components/ui';
import { Wall } from '../components/Wall';

export default function Profile() {
  const { username = '' } = useParams();
  const { userId, ready } = useSession();
  const [params, setParams] = useSearchParams();
  const [person, setPerson] = useState<ProfileCard | null | undefined>();
  const [boards, setBoards] = useState<Board[] | null>(null);
  const [error, setError] = useState('');
  const tab = params.get('show') === 'tiles' ? 'tiles' : 'boards';
  useTitle(person?.display_name);

  useEffect(() => {
    if (!ready) return;
    let live = true;
    setPerson(undefined);
    setBoards(null);
    setError('');
    (async () => {
      try {
        const found = await fetchProfile(username);
        if (!live) return;
        setPerson(found);
        if (found) { const list = await fetchBoards(found.id); if (live) setBoards(list); }
      } catch (cause) {
        if (live) setError((cause as Error).message);
      }
    })();
    return () => { live = false; };
  }, [username, userId, ready]);
  const feed = useMemo<Feed>(() => ({ source: 'creator', id: person?.id }), [person?.id]);

  if (error) return <Notice title="This profile didn’t load"><p>{error}</p></Notice>;
  if (person === null) return <Notice title="No one here by that name"><p>Check the spelling of the address.</p><Link className="button" to="/">Go to the wall</Link></Notice>;
  if (!person) return <p className="loading" role="status">Loading profile…</p>;
  const mine = person.id === userId;

  return (
    <>
      <header className="profile">
        <Avatar person={person} size={96} />
        <div>
          <h1>{person.display_name}</h1>
          <p className="muted">@{person.username}</p>
          {person.bio && <p className="prose">{person.bio}</p>}
          {person.website && <a className="source" href={person.website} target="_blank" rel="noopener noreferrer nofollow"><ExternalLink size={16} />{person.website.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '')}</a>}
          <p className="counts"><span><strong>{person.follower_count}</strong> {person.follower_count === 1 ? 'follower' : 'followers'}</span><span><strong>{person.following_count}</strong> following</span></p>
        </div>
        {mine ? <Link className="button quiet" to="/settings">Edit profile</Link>
          : <Follow personId={person.id} onChange={(on) => setPerson({ ...person, follower_count: person.follower_count + (on ? 1 : -1) })} />}
      </header>
      <div className="wall-bar">
        <div className="views" role="group" aria-label="Show">
          <button type="button" aria-pressed={tab === 'boards'} onClick={() => setParams({}, { replace: true })}>Boards</button>
          <button type="button" aria-pressed={tab === 'tiles'} onClick={() => setParams({ show: 'tiles' }, { replace: true })}>Tiles added</button>
        </div>
      </div>
      {tab === 'tiles' ? (
        <Wall feed={feed} empty={mine
          ? <Notice title="You haven’t added any tiles"><Link className="button" to="/new">Add a tile</Link></Notice>
          : <Notice title="No tiles added yet" />} />
      ) : boards === null ? <p className="loading" role="status">Loading boards…</p> : boards.length === 0 ? (
        mine ? <Notice title="You don’t have any boards"><p>Save a tile and name a board for it.</p><Link className="button" to="/">Browse tiles</Link></Notice>
          : <Notice title="No public boards yet" />
      ) : (
        <ul className="boards">
          {boards.map((board) => (
            <li key={board.id}>
              <Link to={`/board/${board.id}`}>
                <span className="covers">{[0, 1, 2, 3].map((slot) => <span key={slot}>{board.covers[slot] && <img src={mediaUrl(board.covers[slot])} alt="" loading="lazy" crossOrigin="anonymous" />}</span>)}</span>
                <strong>{board.title}{board.is_private && <Lock size={15} aria-label="Private" />}</strong>
                <span className="muted small">{board.tile_count} {board.tile_count === 1 ? 'tile' : 'tiles'}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}
