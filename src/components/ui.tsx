import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { avatarUrl } from '../lib/supabase';
import type { Person } from '../lib/types';

export function Avatar({ person, size = 36 }: { person: Pick<Person, 'avatar_path' | 'display_name'>; size?: number }) {
  const style = { width: size, height: size, fontSize: size * 0.44 };
  return person.avatar_path
    ? <img className="avatar" src={avatarUrl(person.avatar_path)} alt="" style={style} crossOrigin="anonymous" />
    : <span className="avatar" style={style} aria-hidden="true">{person.display_name.charAt(0).toUpperCase()}</span>;
}

export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current!;
    if (!dialog.open) dialog.showModal();
    return () => dialog.close();
  }, []);
  return (
    <dialog ref={ref} aria-label={title}
      onCancel={(event) => { event.preventDefault(); onClose(); }}
      onMouseDown={(event) => { if (event.target === ref.current) onClose(); }}>
      <div className="dialog-body">
        <header className="dialog-head">
          <h2>{title}</h2>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Close"><X /></button>
        </header>
        {children}
      </div>
    </dialog>
  );
}

interface ToastOptions { action?: { label: string; run: () => void }; sticky?: boolean }
type ShowToast = (message: string, options?: ToastOptions) => void;
const ToastContext = createContext<ShowToast>(() => {});
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<({ message: string } & ToastOptions) | null>(null);
  const timer = useRef(0);
  const show = useCallback<ShowToast>((message, options = {}) => {
    clearTimeout(timer.current);
    setToast({ message, ...options });
    if (!options.sticky) timer.current = window.setTimeout(() => setToast(null), 5000);
  }, []);
  return (
    <ToastContext value={show}>
      {children}
      <div className="toast-region" role="status">
        {toast && (
          <div className="toast">
            <span>{toast.message}</span>
            {toast.action && <button type="button" onClick={() => { setToast(null); toast.action!.run(); }}>{toast.action.label}</button>}
          </div>
        )}
      </div>
    </ToastContext>
  );
}

export function Notice({ title, children }: { title: string; children?: ReactNode }) {
  return <div className="notice"><h2>{title}</h2>{children}</div>;
}

export function TagInput({ tags, onChange }: { tags: string[]; onChange: (tags: string[]) => void }) {
  const [draft, setDraft] = useState('');
  const commit = (text: string) => {
    const added = text.split(',').map((tag) => tag.trim().toLowerCase().replace(/^#/, '').slice(0, 30)).filter(Boolean);
    if (added.length) onChange([...new Set([...tags, ...added])].slice(0, 8));
    setDraft('');
  };
  return (
    <div className="tag-input">
      {tags.map((tag) => (
        <button key={tag} type="button" className="chip" onClick={() => onChange(tags.filter((other) => other !== tag))} aria-label={`Remove tag ${tag}`}>
          {tag}<X size={14} />
        </button>
      ))}
      <input id="tags" value={draft} autoCapitalize="none" disabled={tags.length >= 8}
        placeholder={tags.length ? '' : 'ceramics, kitchen, blue'}
        onChange={(event) => (event.target.value.includes(',') ? commit(event.target.value) : setDraft(event.target.value))}
        onBlur={() => commit(draft)}
        onKeyDown={(event) => {
          if (event.key === 'Enter' && draft.trim()) { event.preventDefault(); commit(draft); }
          if (event.key === 'Backspace' && !draft) onChange(tags.slice(0, -1));
        }} />
    </div>
  );
}
