import { supabase } from './supabase';
import { extensionFor, type PreparedMedia } from './media';
import type { Board, ColorFamily, Comment, ProfileCard, Tile } from './types';

const PERSON = 'id, username, display_name, avatar_path';
const TILE = `id, creator_id, title, description, link_url, tags, media_kind, media_path, preview_path,
  width, height, color_hex, color_family, save_count, like_count, comment_count, created_at,
  creator:profiles!tiles_creator_id_fkey(${PERSON})`;
export const PAGE_SIZE = 30;

export interface Feed {
  source: 'all' | 'following' | 'board' | 'related' | 'creator';
  id?: string;
  sort?: 'new' | 'popular';
  query?: string;
  tag?: string;
  color?: ColorFamily;
}

/** Unwraps a Supabase result, turning a returned error into a thrown one. */
function check<R extends { data: unknown; error: { message: string } | null }>(result: R) {
  if (result.error) throw new Error(result.error.message);
  return result.data as Extract<R, { error: null }>['data'];
}

export async function fetchTiles(feed: Feed, page: number): Promise<Tile[]> {
  const [from, to] = [page * PAGE_SIZE, (page + 1) * PAGE_SIZE - 1];
  if (feed.source === 'board') {
    const rows = check(await supabase.from('board_tiles')
      .select(`created_at, tile:tiles!board_tiles_tile_id_fkey(${TILE})`)
      .eq('board_id', feed.id!).order('created_at', { ascending: false }).order('tile_id').range(from, to));
    return (rows as unknown as { tile: Tile }[]).map((row) => row.tile);
  }
  if (feed.source === 'related') {
    if (page > 0) return [];
    return check(await supabase.rpc('related_tiles', { p_tile: feed.id }).select(TILE)) as unknown as Tile[];
  }
  let request = feed.source === 'following'
    ? supabase.rpc('following_tiles').select(TILE)
    : supabase.from('tiles').select(TILE);
  if (feed.source === 'creator') request = request.eq('creator_id', feed.id!);
  if (feed.color) request = request.eq('color_family', feed.color);
  if (feed.tag) request = request.contains('tags', [feed.tag]);
  if (feed.query) request = request.textSearch('search', feed.query, { type: 'websearch', config: 'english' });
  if (feed.sort === 'popular') request = request.order('save_count', { ascending: false });
  return check(await request.order('created_at', { ascending: false }).order('id').range(from, to)) as unknown as Tile[];
}

export async function fetchTile(id: string) {
  return check(await supabase.from('tiles').select(TILE).eq('id', id).maybeSingle()) as unknown as Tile | null;
}

export interface TileFields { title: string; description: string; link_url: string | null; tags: string[] }

export async function createTile(userId: string, prepared: PreparedMedia, fields: TileFields): Promise<string> {
  const name = crypto.randomUUID();
  const mediaPath = `${userId}/${name}.${extensionFor(prepared.media)}`;
  const previewPath = `${userId}/${name}-preview.${extensionFor(prepared.preview)}`;
  const bucket = supabase.storage.from('media');
  const put = (path: string, body: Blob) => bucket.upload(path, body, { contentType: body.type, cacheControl: '31536000' });
  try {
    const uploads = await Promise.all([put(mediaPath, prepared.media), put(previewPath, prepared.preview)]);
    uploads.forEach((upload) => check(upload));
    const row = check(await supabase.from('tiles').insert({
      ...fields, media_kind: prepared.kind, media_path: mediaPath, preview_path: previewPath,
      width: prepared.width, height: prepared.height, color_hex: prepared.colorHex, color_family: prepared.colorFamily,
    }).select('id').single());
    return row.id as string;
  } catch (error) {
    await bucket.remove([mediaPath, previewPath]); // leave no orphaned files behind a failed post
    throw error;
  }
}

export async function updateTile(id: string, fields: TileFields) {
  check(await supabase.from('tiles').update(fields).eq('id', id));
}

export async function deleteTile(tile: Tile) {
  check(await supabase.from('tiles').delete().eq('id', tile.id));
  await supabase.storage.from('media').remove([tile.media_path, tile.preview_path]);
}

export async function fetchProfile(username: string) {
  return check(await supabase.from('profile_cards').select('*').eq('username', username).maybeSingle()) as ProfileCard | null;
}

export async function fetchBoards(ownerId: string) {
  return check(await supabase.from('board_cards').select('*').eq('owner_id', ownerId)
    .order('created_at', { ascending: false })) as Board[];
}

export async function fetchBoard(id: string) {
  return check(await supabase.from('board_cards').select('*').eq('id', id).maybeSingle()) as Board | null;
}

export async function createBoard(title: string, isPrivate: boolean) {
  return check(await supabase.from('boards').insert({ title, is_private: isPrivate }).select('id').single()).id as string;
}

export async function updateBoard(id: string, fields: Pick<Board, 'title' | 'description' | 'is_private'>) {
  check(await supabase.from('boards').update(fields).eq('id', id));
}

export async function deleteBoard(id: string) {
  check(await supabase.from('boards').delete().eq('id', id));
}

export async function setSaved(boardId: string, tileId: string, saved: boolean) {
  const table = supabase.from('board_tiles');
  check(saved
    ? await table.insert({ board_id: boardId, tile_id: tileId })
    : await table.delete().eq('board_id', boardId).eq('tile_id', tileId));
}

export async function setLiked(userId: string, tileId: string, liked: boolean) {
  const table = supabase.from('likes');
  check(liked ? await table.insert({ tile_id: tileId }) : await table.delete().eq('user_id', userId).eq('tile_id', tileId));
}

export async function isFollowing(userId: string, personId: string) {
  const rows = check(await supabase.from('follows').select('followee_id').eq('follower_id', userId).eq('followee_id', personId));
  return rows.length > 0;
}

export async function setFollowing(userId: string, personId: string, following: boolean) {
  const table = supabase.from('follows');
  check(following
    ? await table.insert({ followee_id: personId })
    : await table.delete().eq('follower_id', userId).eq('followee_id', personId));
}

export async function fetchComments(tileId: string) {
  return check(await supabase.from('comments')
    .select(`id, body, created_at, author_id, author:profiles!comments_author_id_fkey(${PERSON})`)
    .eq('tile_id', tileId).order('created_at').limit(200)) as unknown as Comment[];
}

export async function addComment(tileId: string, body: string) {
  check(await supabase.from('comments').insert({ tile_id: tileId, body }));
}

export async function deleteComment(id: string) {
  check(await supabase.from('comments').delete().eq('id', id));
}

export async function usernameTaken(username: string, exceptId?: string) {
  const row = check(await supabase.from('profiles').select('id').eq('username', username).maybeSingle());
  return row !== null && row.id !== exceptId;
}
