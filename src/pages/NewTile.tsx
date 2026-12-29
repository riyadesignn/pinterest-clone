import { useEffect, useRef, useState, type DragEvent, type FormEvent } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { ImagePlus } from 'lucide-react';
import { createTile, fetchBoards, setSaved } from '../lib/api';
import { prepareMedia, type PreparedMedia } from '../lib/media';
import { clearFeeds } from '../lib/feeds';
import { useSession } from '../lib/session';
import { useTitle } from '../lib/hooks';
import type { Board } from '../lib/types';
import { readDraft, TileFieldsForm, type Draft } from '../components/TileFieldsForm';
import { useToast } from '../components/ui';

export default function NewTile() {
  useTitle('Add a tile');
  const { userId } = useSession();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const toast = useToast();
  // Links shared from other apps arrive as ?title=&text=&url=
  const [draft, setDraft] = useState<Draft>(() => {
    const text = params.get('text') ?? '';
    const link = params.get('url') ?? text.match(/https?:\/\/\S+/)?.[0] ?? '';
    return { title: (params.get('title') ?? '').slice(0, 100), description: text.replace(link, '').trim().slice(0, 800), link, tags: [] };
  });
  const [prepared, setPrepared] = useState<PreparedMedia | null>(null);
  const [boards, setBoards] = useState<Board[]>([]);
  const [boardId, setBoardId] = useState('');
  const [stage, setStage] = useState<'idle' | 'preparing' | 'uploading'>('idle');
  const [error, setError] = useState('');
  const [over, setOver] = useState(false);
  const attempt = useRef(0);

  useEffect(() => { if (userId) fetchBoards(userId).then(setBoards, () => {}); }, [userId]);
  useEffect(() => () => { if (prepared) URL.revokeObjectURL(prepared.previewUrl); }, [prepared]);

  const choose = async (file: File | undefined) => {
    if (!file) return;
    const turn = ++attempt.current;
    setError('');
    setPrepared(null);
    setStage('preparing');
    try {
      const next = await prepareMedia(file);
      if (turn === attempt.current) setPrepared(next);
    } catch (cause) {
      if (turn === attempt.current) setError((cause as Error).message);
    }
    if (turn === attempt.current) setStage('idle');
  };

  const drop = (event: DragEvent) => {
    event.preventDefault();
    setOver(false);
    void choose(event.dataTransfer.files[0]);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (stage !== 'idle' || !userId) return;
    if (!prepared) return setError('Choose an image or video first.');
    const fields = readDraft(draft);
    if (typeof fields === 'string') return setError(fields);
    setError('');
    setStage('uploading');
    let id: string;
    try {
      id = await createTile(userId, prepared, fields);
    } catch (cause) {
      setError(`The tile wasn’t added: ${(cause as Error).message}`);
      return setStage('idle');
    }
    let message = 'Tile added';
    if (boardId) await setSaved(boardId, id, true).catch(() => { message = 'Tile added, but it wasn’t saved to your board'; });
    clearFeeds();
    toast(message);
    navigate(`/tile/${id}`, { replace: true });
  };

  return (
    <form className="composer" onSubmit={submit}>
      <h1>Add a tile</h1>
      <label className="drop" data-over={over || undefined} data-filled={prepared ? true : undefined}
        style={prepared ? { aspectRatio: `${prepared.width} / ${prepared.height}`, backgroundColor: prepared.colorHex } : undefined}
        onDragOver={(event) => { event.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)} onDrop={drop}>
        <input type="file" accept="image/*,video/mp4,video/webm,video/quicktime" disabled={stage === 'uploading'}
          onChange={(event) => { void choose(event.target.files?.[0]); event.target.value = ''; }} />
        {prepared ? (
          <><img src={prepared.previewUrl} alt="Preview of your tile" /><span className="drop-change">Change file</span></>
        ) : stage === 'preparing' ? <span>Preparing your file…</span> : (
          <span className="drop-prompt"><ImagePlus size={34} /><strong>Choose an image or video</strong><span className="muted">or drop one here, up to 50 MB</span></span>
        )}
      </label>
      <div className="stack">
        <TileFieldsForm draft={draft} onChange={setDraft} />
        {boards.length > 0 && (
          <div className="field">
            <label htmlFor="board">Save to a board <span className="muted">(optional)</span></label>
            <select id="board" value={boardId} onChange={(event) => setBoardId(event.target.value)}>
              <option value="">No board</option>
              {boards.map((board) => <option key={board.id} value={board.id}>{board.title}{board.is_private ? ' (private)' : ''}</option>)}
            </select>
          </div>
        )}
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="button" disabled={stage !== 'idle'}>{stage === 'uploading' ? 'Adding tile…' : 'Add tile'}</button>
        <p className="muted small">Everyone can see tiles. Only add things you have the right to share.</p>
      </div>
    </form>
  );
}
