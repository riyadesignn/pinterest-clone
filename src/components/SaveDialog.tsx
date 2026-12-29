import { createContext, useCallback, useContext, useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { Check, Lock, Plus } from 'lucide-react';
import { createBoard, fetchBoards, setSaved } from '../lib/api';
import { mediaUrl } from '../lib/supabase';
import { useSession } from '../lib/session';
import { clearFeeds } from '../lib/feeds';
import type { Board, Tile } from '../lib/types';
import { Dialog, useToast } from './ui';

const SaveContext = createContext<(tile: Tile) => void>(() => {});
export const useSaveDialog = () => useContext(SaveContext);

export function SaveProvider({ children }: { children: ReactNode }) {
  const [tile, setTile] = useState<Tile | null>(null);
  const { userId } = useSession();
  const navigate = useNavigate();
  const open = useCallback((next: Tile) => {
    if (userId) setTile(next); else navigate('/join', { state: { from: `/tile/${next.id}` } });
  }, [userId, navigate]);
  return (
    <SaveContext value={open}>
      {children}
      {tile && userId && <SaveDialog key={tile.id} tile={tile} userId={userId} onClose={() => setTile(null)} />}
    </SaveContext>
  );
}

function SaveDialog({ tile, userId, onClose }: { tile: Tile; userId: string; onClose: () => void }) {
  const { saves, markSaved, prime } = useSession();
  const toast = useToast();
  const [boards, setBoards] = useState<Board[] | null>(null);
  const [title, setTitle] = useState('');
  const [isPrivate, setPrivate] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const savedOn = saves.get(tile.id);

  useEffect(() => {
    fetchBoards(userId).then(setBoards, (cause: Error) => setError(cause.message));
    void prime([tile.id]);
  }, [userId, tile.id, prime]);

  const toggle = async (boardId: string, name: string, saved: boolean) => {
    markSaved(tile.id, boardId, saved);
    try {
      await setSaved(boardId, tile.id, saved);
      clearFeeds();
      toast(saved ? `Saved to ${name}` : `Removed from ${name}`);
    } catch (cause) {
      markSaved(tile.id, boardId, !saved);
      setError((cause as Error).message);
    }
  };

  const create = async (event: FormEvent) => {
    event.preventDefault();
    const name = title.trim();
    if (!name || busy) return;
    setBusy(true);
    setError('');
    try {
      const id = await createBoard(name, isPrivate);
      await toggle(id, name, true);
      setBoards(await fetchBoards(userId));
      setTitle('');
      setPrivate(false);
    } catch (cause) {
      setError((cause as Error).message);
    }
    setBusy(false);
  };

  return (
    <Dialog title="Save to a board" onClose={onClose}>
      {error && <p className="form-error" role="alert">{error}</p>}
      {boards === null && !error && <p className="muted">Loading your boards…</p>}
      {boards && boards.length > 0 && (
        <ul className="board-picker">
          {boards.map((board) => {
            const saved = savedOn?.has(board.id) ?? false;
            return (
              <li key={board.id}>
                <button type="button" aria-pressed={saved} onClick={() => toggle(board.id, board.title, !saved)}>
                  <span className="board-thumb">{board.covers[0] && <img src={mediaUrl(board.covers[0])} alt="" crossOrigin="anonymous" />}</span>
                  <span className="board-name">{board.title}</span>
                  {board.is_private && <Lock size={16} aria-label="Private" />}
                  <span className="board-state">{saved ? <Check size={20} aria-label="Saved" /> : <Plus size={20} aria-label="Save" />}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      <form className="stack new-board" onSubmit={create}>
        <label htmlFor="new-board">{boards?.length === 0 ? 'Name your first board' : 'New board'}</label>
        <div className="inline-form">
          <input id="new-board" value={title} maxLength={60} onChange={(event) => setTitle(event.target.value)} placeholder="Kitchen ideas" />
          <button className="button" disabled={!title.trim() || busy}>Create and save</button>
        </div>
        <label className="check"><input type="checkbox" checked={isPrivate} onChange={(event) => setPrivate(event.target.checked)} />Only I can see this board</label>
      </form>
    </Dialog>
  );
}
