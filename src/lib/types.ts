export type ColorFamily =
  | 'red' | 'orange' | 'yellow' | 'green' | 'teal' | 'blue'
  | 'purple' | 'pink' | 'brown' | 'black' | 'grey' | 'white';

export interface Person {
  id: string;
  username: string;
  display_name: string;
  avatar_path: string | null;
}

export interface Profile extends Person {
  bio: string;
  website: string | null;
  created_at: string;
}

export interface ProfileCard extends Profile {
  follower_count: number;
  following_count: number;
}

export interface Tile {
  id: string;
  creator_id: string;
  title: string;
  description: string;
  link_url: string | null;
  tags: string[];
  media_kind: 'image' | 'video';
  media_path: string;
  preview_path: string;
  width: number;
  height: number;
  color_hex: string;
  color_family: ColorFamily;
  save_count: number;
  like_count: number;
  comment_count: number;
  created_at: string;
  creator: Person;
}

export interface Board {
  id: string;
  owner_id: string;
  title: string;
  description: string;
  is_private: boolean;
  created_at: string;
  tile_count: number;
  covers: string[];
}

export interface Comment {
  id: string;
  body: string;
  created_at: string;
  author_id: string;
  author: Person;
}

export const COLORS: { family: ColorFamily; hex: string; label: string }[] = [
  { family: 'red', hex: '#d8322f', label: 'Red' },
  { family: 'orange', hex: '#f0802b', label: 'Orange' },
  { family: 'yellow', hex: '#ffc42e', label: 'Yellow' },
  { family: 'green', hex: '#3f9a4b', label: 'Green' },
  { family: 'teal', hex: '#1d9c97', label: 'Teal' },
  { family: 'blue', hex: '#2f5fe0', label: 'Blue' },
  { family: 'purple', hex: '#7a49c4', label: 'Purple' },
  { family: 'pink', hex: '#ee7fa8', label: 'Pink' },
  { family: 'brown', hex: '#8a5a3a', label: 'Brown' },
  { family: 'black', hex: '#1c1d22', label: 'Black' },
  { family: 'grey', hex: '#949aa5', label: 'Grey' },
  { family: 'white', hex: '#ffffff', label: 'White' },
];
