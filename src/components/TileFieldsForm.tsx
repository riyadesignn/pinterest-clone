import type { TileFields } from '../lib/api';
import { normaliseUrl } from '../lib/hooks';
import { TagInput } from './ui';

export interface Draft { title: string; description: string; link: string; tags: string[] }

export function readDraft(draft: Draft): TileFields | string {
  const title = draft.title.trim();
  if (!title) return 'Give the tile a title.';
  const link = normaliseUrl(draft.link);
  if (link === undefined) return 'Check the link. It should look like example.com/page.';
  return { title, description: draft.description.trim(), link_url: link, tags: draft.tags };
}

export function TileFieldsForm({ draft, onChange }: { draft: Draft; onChange: (draft: Draft) => void }) {
  return (
    <>
      <div className="field">
        <label htmlFor="title">Title</label>
        <input id="title" required maxLength={100} value={draft.title} onChange={(event) => onChange({ ...draft, title: event.target.value })} />
      </div>
      <div className="field">
        <label htmlFor="description">Description <span className="muted">(optional)</span></label>
        <textarea id="description" rows={3} maxLength={800} value={draft.description} onChange={(event) => onChange({ ...draft, description: event.target.value })} />
      </div>
      <div className="field">
        <label htmlFor="link">Where it’s from <span className="muted">(optional)</span></label>
        <input id="link" inputMode="url" autoCapitalize="none" maxLength={2000} placeholder="example.com/page" value={draft.link} onChange={(event) => onChange({ ...draft, link: event.target.value })} />
      </div>
      <div className="field">
        <label htmlFor="tags">Tags <span className="muted">(up to 8, separated by commas)</span></label>
        <TagInput tags={draft.tags} onChange={(tags) => onChange({ ...draft, tags })} />
      </div>
    </>
  );
}
