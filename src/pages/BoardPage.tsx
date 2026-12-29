import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { Lock } from 'lucide-react';
import { deleteBoard, fetchBoard, updateBoard, type Feed } from '../lib/api';
import { clearFeeds } from '../lib/feeds';
import { useTitle } from '../lib/hooks';
import { useSession } from '../lib/session';
import type { Board } from '../lib/types';
import { Dialog, Notice, useToast } from '../components/ui';
import { Wall } from '../components/Wall';

export default function BoardPage() {
  const { id = '' } = useParams();
  const { userId, profile, ready } = useSession();
  const navigate = useNavigate();
  const toast = useToast();
  const [board, setBoard] = useState<Board | null | undefined>();
  const [error, setError] = useState('');
  const [editing, setEditing] = useState(false);
  useTitle(board?.title);
  const load = useCallback(() => fetchBoard(id).then(setBoard, (cause: Error) => setError(cause.message)), [id]);
  useEffect(() => { if (ready) void load(); }, [load, ready, userId]);
  const feed = useMemo<Feed>(() => ({ source: 'board', id }), [id]);

  if (error) return <Notice title="This board didn’t load"><p>{error}</p></Notice>;
  if (board === null) return <Notice title="You can’t see this board"><p>It’s private or it was deleted.</p><Link className="button" to="/">Go to the wall</Link></Notice>;
  if (!board) return <p className="loading" role="status">Loading board…</p>;
  const mine = board.owner_id === userId;
  return (
    <>
      <header className="board-head">
        <div>
          <h1>{board.title}{board.is_private && <Lock size={22} aria-label="Private" />}</h1>
          {board.description && <p className="prose">{board.description}</p>}
          <p className="muted">{board.tile_count} {board.tile_count === 1 ? 'tile' : 'tiles'}</p>
        </div>
        {mine && <button type="button" className="button quiet" onClick={() => setEditing(true)}>Edit board</button>}
      </header>
      <Wall feed={feed} empty={<Notice title="Nothing on this board yet">{mine && <><p>Save tiles here as you browse.</p><Link className="button" to="/">Browse tiles</Link></>}</Notice>} />
      {editing && (
        <EditBoard board={board} onClose={() => setEditing(false)}
          onSaved={async () => { await load(); setEditing(false); toast('Board updated'); }}
          onDeleted={() => { clearFeeds(); toast('Board deleted'); navigate(profile ? `/u/${profile.username}` : '/', { replace: true }); }} />
      )}
    </>
  );
}

function EditBoard({ board, onClose, onSaved, onDeleted }: { board: Board; onClose: () => void; onSaved: () => Promise<void>; onDeleted: () => void }) {
  const [title, setTitle] = useState(board.title);
  const [description, setDescription] = useState(board.description);
  const [isPrivate, setPrivate] = useState(board.is_private);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const run = async (work: () => Promise<void>, after: () => void | Promise<void>) => {
    setBusy(true);
    try { await work(); await after(); } catch (cause) { setError((cause as Error).message); setBusy(false); }
  };
  if (confirming) {
    return (
      <Dialog title={`Delete ${board.title}?`} onClose={onClose}>
        <p>The tiles stay on the wall; only this board goes. You can’t undo this.</p>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="dialog-actions">
          <button type="button" className="button quiet" onClick={() => setConfirming(false)}>Keep it</button>
          <button type="button" className="button danger" disabled={busy} onClick={() => void run(() => deleteBoard(board.id), onDeleted)}>Delete board</button>
        </div>
      </Dialog>
    );
  }
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (title.trim()) void run(() => updateBoard(board.id, { title: title.trim(), description: description.trim(), is_private: isPrivate }), onSaved);
  };
  return (
    <Dialog title="Edit board" onClose={onClose}>
      <form className="stack" onSubmit={submit}>
        <div className="field"><label htmlFor="board-title">Name</label><input id="board-title" required maxLength={60} value={title} onChange={(event) => setTitle(event.target.value)} /></div>
        <div className="field"><label htmlFor="board-description">Description <span className="muted">(optional)</span></label><textarea id="board-description" rows={3} maxLength={280} value={description} onChange={(event) => setDescription(event.target.value)} /></div>
        <label className="check"><input type="checkbox" checked={isPrivate} onChange={(event) => setPrivate(event.target.checked)} />Only I can see this board</label>
        {error && <p className="form-error" role="alert">{error}</p>}
        <div className="dialog-actions">
          <button type="button" className="button quiet" onClick={() => setConfirming(true)}>Delete board</button>
          <button className="button" disabled={busy}>Save changes</button>
        </div>
      </form>
    </Dialog>
  );
}
