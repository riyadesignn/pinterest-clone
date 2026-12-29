import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Bookmark, ExternalLink, Heart, Pencil, Share2, Trash2 } from 'lucide-react';
import { addComment, deleteComment, deleteTile, fetchComments, fetchTile, setLiked, updateTile, type Feed } from '../lib/api';
import { mediaUrl } from '../lib/supabase';
import { clearFeeds } from '../lib/feeds';
import { timeAgo, useTitle } from '../lib/hooks';
import { useSession } from '../lib/session';
import type { Comment, Tile } from '../lib/types';
import { Follow } from '../components/Follow';
import { useSaveDialog } from '../components/SaveDialog';
import { readDraft, TileFieldsForm, type Draft } from '../components/TileFieldsForm';
import { Avatar, Dialog, Notice, useToast } from '../components/ui';
import { Wall } from '../components/Wall';

export default function TilePage() {
  const { id = '' } = useParams();
  const [tile, setTile] = useState<Tile | null | undefined>();
  const [error, setError] = useState('');
  const { prime } = useSession();
  useTitle(tile?.title);

  const load = useCallback(async () => {
    try {
      setTile(await fetchTile(id));
      setError('');
    } catch (cause) {
      setError((cause as Error).message);
    }
  }, [id]);
  useEffect(() => { setTile(undefined); void load(); }, [load]);
  useEffect(() => { void prime([id]); }, [id, prime]);
  const related = useMemo<Feed>(() => ({ source: 'related', id }), [id]);

  if (error && !tile) return <Notice title="This tile didn’t load"><p>{error}</p><button className="button" onClick={() => void load()}>Try again</button></Notice>;
  if (tile === null) return <Notice title="This tile is gone"><p>It was removed, or the link is wrong.</p><Link className="button" to="/">Go to the wall</Link></Notice>;
  if (!tile) return <p className="loading" role="status">Loading tile…</p>;
  return (
    <>
      <TileDetail key={tile.id} tile={tile} reload={load} />
      <section className="related">
        <h2>Goes well with this</h2>
        <Wall feed={related} empty={<p className="muted">Tiles with similar tags and colours will show here.</p>} />
      </section>
    </>
  );
}

function TileDetail({ tile, reload }: { tile: Tile; reload: () => Promise<void> }) {
  const { userId, saves, likes, markLiked } = useSession();
  const navigate = useNavigate();
  const toast = useToast();
  const openSave = useSaveDialog();
  const [dialog, setDialog] = useState<'edit' | 'delete' | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [offset, setOffset] = useState(0);
  const saved = (saves.get(tile.id)?.size ?? 0) > 0;
  const liked = likes.has(tile.id);
  const likeCount = Math.max(0, tile.like_count + offset);

  const like = async () => {
    if (!userId) return navigate('/join');
    const step = liked ? -1 : 1;
    markLiked(tile.id, !liked);
    setOffset((value) => value + step);
    try {
      await setLiked(userId, tile.id, !liked);
    } catch (cause) {
      markLiked(tile.id, liked);
      setOffset((value) => value - step);
      toast((cause as Error).message);
    }
  };

  const share = async () => {
    const data = { title: tile.title, url: location.href };
    try {
      if (navigator.share) await navigator.share(data);
      else { await navigator.clipboard.writeText(data.url); toast('Link copied'); }
    } catch (cause) {
      if ((cause as Error).name !== 'AbortError') toast('The link couldn’t be copied. Copy it from the address bar.');
    }
  };

  const remove = async () => {
    setDeleting(true);
    try {
      await deleteTile(tile);
      clearFeeds();
      toast('Tile deleted');
      navigate('/', { replace: true });
    } catch (cause) {
      setDeleting(false);
      toast((cause as Error).message);
    }
  };

  return (
    <article className="detail">
      <div className="detail-media" style={{ backgroundColor: tile.color_hex }}>
        {tile.media_kind === 'video'
          ? <video src={mediaUrl(tile.media_path)} poster={mediaUrl(tile.preview_path)} width={tile.width} height={tile.height} controls playsInline loop preload="metadata" />
          : <img src={mediaUrl(tile.media_path)} width={tile.width} height={tile.height} alt={tile.title} crossOrigin="anonymous" />}
      </div>
      <div className="detail-side">
        <div className="actions">
          <button type="button" className={saved ? 'button accent' : 'button'} onClick={() => openSave(tile)}><Bookmark size={18} fill={saved ? 'currentColor' : 'none'} />{saved ? 'Saved' : 'Save'}</button>
          <button type="button" className="button quiet" aria-pressed={liked} aria-label={`Like, ${likeCount} so far`} onClick={() => void like()}><Heart size={18} fill={liked ? 'currentColor' : 'none'} />{likeCount}</button>
          <button type="button" className="icon-button" aria-label="Share" onClick={() => void share()}><Share2 size={20} /></button>
          {userId === tile.creator_id && (
            <>
              <button type="button" className="icon-button" aria-label="Edit tile" onClick={() => setDialog('edit')}><Pencil size={20} /></button>
              <button type="button" className="icon-button" aria-label="Delete tile" onClick={() => setDialog('delete')}><Trash2 size={20} /></button>
            </>
          )}
        </div>
        <h1>{tile.title}</h1>
        {tile.description && <p className="prose">{tile.description}</p>}
        {tile.link_url && <a className="source" href={tile.link_url} target="_blank" rel="noopener noreferrer nofollow"><ExternalLink size={16} />{new URL(tile.link_url).hostname.replace(/^www\./, '')}</a>}
        {tile.tags.length > 0 && <div className="tags">{tile.tags.map((tag) => <Link key={tag} className="chip" to={`/?${new URLSearchParams({ tag })}`}>#{tag}</Link>)}</div>}
        <div className="creator">
          <Link to={`/u/${tile.creator.username}`}><Avatar person={tile.creator} size={44} /><span><strong>{tile.creator.display_name}</strong><span className="muted small">Added {timeAgo(tile.created_at)}</span></span></Link>
          <Follow personId={tile.creator_id} />
        </div>
        <Comments tile={tile} />
      </div>
      {dialog === 'edit' && <EditTile tile={tile} onClose={() => setDialog(null)} onSaved={async () => { clearFeeds(); await reload(); setDialog(null); toast('Tile updated'); }} />}
      {dialog === 'delete' && (
        <Dialog title="Delete this tile?" onClose={() => setDialog(null)}>
          <p>It disappears from every board it’s saved on, along with its comments. You can’t undo this.</p>
          <div className="dialog-actions">
            <button type="button" className="button quiet" onClick={() => setDialog(null)}>Keep it</button>
            <button type="button" className="button danger" disabled={deleting} onClick={() => void remove()}>Delete tile</button>
          </div>
        </Dialog>
      )}
    </article>
  );
}

function EditTile({ tile, onClose, onSaved }: { tile: Tile; onClose: () => void; onSaved: () => Promise<void> }) {
  const [draft, setDraft] = useState<Draft>({ title: tile.title, description: tile.description, link: tile.link_url ?? '', tags: tile.tags });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const fields = readDraft(draft);
    if (typeof fields === 'string') return setError(fields);
    setBusy(true);
    try {
      await updateTile(tile.id, fields);
      await onSaved();
    } catch (cause) {
      setError((cause as Error).message);
      setBusy(false);
    }
  };
  return (
    <Dialog title="Edit tile" onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <TileFieldsForm draft={draft} onChange={setDraft} />
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="button" disabled={busy}>Save changes</button>
      </form>
    </Dialog>
  );
}

function Comments({ tile }: { tile: Tile }) {
  const { userId } = useSession();
  const toast = useToast();
  const [comments, setComments] = useState<Comment[] | null>(null);
  const [body, setBody] = useState('');
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => fetchComments(tile.id).then(setComments), [tile.id]);
  useEffect(() => { load().catch(() => setComments([])); }, [load]);

  const act = async (work: () => Promise<void>) => {
    setBusy(true);
    try { await work(); await load(); } catch (cause) { toast((cause as Error).message); }
    setBusy(false);
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (body.trim()) void act(async () => { await addComment(tile.id, body.trim()); setBody(''); });
  };

  return (
    <section className="comments">
      <h2>Comments</h2>
      {comments?.length === 0 && <p className="muted">No comments yet.</p>}
      <ul>
        {comments?.map((comment) => (
          <li key={comment.id}>
            <Link to={`/u/${comment.author.username}`} aria-label={comment.author.display_name}><Avatar person={comment.author} size={32} /></Link>
            <div><p><strong>{comment.author.display_name}</strong> {comment.body}</p><span className="muted small">{timeAgo(comment.created_at)}</span></div>
            {(userId === comment.author_id || userId === tile.creator_id) && (
              <button type="button" className="icon-button" disabled={busy} aria-label="Delete comment" onClick={() => void act(() => deleteComment(comment.id))}><Trash2 size={16} /></button>
            )}
          </li>
        ))}
      </ul>
      {userId ? (
        <form className="inline-form" onSubmit={submit}>
          <input id="comment" aria-label="Add a comment" placeholder="Add a comment" maxLength={500} value={body} onChange={(event) => setBody(event.target.value)} />
          <button className="button quiet" disabled={busy || !body.trim()}>Post</button>
        </form>
      ) : <p><Link to="/sign-in" state={{ from: `/tile/${tile.id}` }}>Sign in</Link> to comment.</p>}
    </section>
  );
}
