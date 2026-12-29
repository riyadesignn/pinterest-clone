import { useEffect, useState, type FormEvent } from 'react';
import { useNavigate } from 'react-router-dom';
import { usernameTaken } from '../lib/api';
import { prepareAvatar, extensionFor } from '../lib/media';
import { clearFeeds } from '../lib/feeds';
import { normaliseUrl, useTitle } from '../lib/hooks';
import { useSession } from '../lib/session';
import { supabase } from '../lib/supabase';
import type { Profile } from '../lib/types';
import { Avatar, useToast } from '../components/ui';

export default function Settings() {
  useTitle('Edit profile');
  const { profile } = useSession();
  return profile ? <ProfileForm key={profile.id} profile={profile} /> : <p className="loading" role="status">Loading your profile…</p>;
}

function ProfileForm({ profile }: { profile: Profile }) {
  const { refreshProfile } = useSession();
  const navigate = useNavigate();
  const toast = useToast();
  const [name, setName] = useState(profile.display_name);
  const [username, setUsername] = useState(profile.username);
  const [bio, setBio] = useState(profile.bio);
  const [website, setWebsite] = useState(profile.website ?? '');
  const [photo, setPhoto] = useState<{ blob: Blob; url: string } | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => () => { if (photo) URL.revokeObjectURL(photo.url); }, [photo]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const site = normaliseUrl(website);
    if (site === undefined) return setError('Check the website. It should look like example.com.');
    setError('');
    setBusy(true);
    try {
      if (username !== profile.username && await usernameTaken(username, profile.id)) throw new Error('That username is taken. Try another.');
      let avatarPath = profile.avatar_path;
      if (photo) {
        avatarPath = `${profile.id}/${crypto.randomUUID()}.${extensionFor(photo.blob)}`;
        const { error: failed } = await supabase.storage.from('avatars').upload(avatarPath, photo.blob, { contentType: photo.blob.type, cacheControl: '31536000' });
        if (failed) throw new Error(failed.message);
      }
      const { error: failed } = await supabase.from('profiles')
        .update({ display_name: name.trim(), username, bio: bio.trim(), website: site, avatar_path: avatarPath }).eq('id', profile.id);
      if (failed) throw new Error(failed.message);
      if (photo && profile.avatar_path) await supabase.storage.from('avatars').remove([profile.avatar_path]);
      await refreshProfile();
      clearFeeds();
      toast('Profile saved');
      navigate(`/u/${username}`);
    } catch (cause) {
      setError((cause as Error).message);
      setBusy(false);
    }
  };

  return (
    <form className="stack narrow" onSubmit={submit}>
      <h1>Edit profile</h1>
      <label className="photo">
        {photo ? <img className="avatar" src={photo.url} alt="" style={{ width: 80, height: 80 }} /> : <Avatar person={profile} size={80} />}
        <span className="button quiet">Change photo</span>
        <input type="file" accept="image/*" onChange={async (event) => {
          const file = event.target.files?.[0];
          if (!file) return;
          try { const blob = await prepareAvatar(file); setPhoto({ blob, url: URL.createObjectURL(blob) }); setError(''); } catch (cause) { setError((cause as Error).message); }
        }} />
      </label>
      <div className="field"><label htmlFor="name">Name</label><input id="name" required maxLength={50} value={name} onChange={(event) => setName(event.target.value)} /></div>
      <div className="field"><label htmlFor="username">Username</label>
        <input id="username" required pattern="[a-z0-9_]{3,24}" title="3 to 24 lowercase letters, numbers or underscores" autoCapitalize="none" value={username} onChange={(event) => setUsername(event.target.value.toLowerCase())} /></div>
      <div className="field"><label htmlFor="bio">About you <span className="muted">(optional)</span></label><textarea id="bio" rows={3} maxLength={280} value={bio} onChange={(event) => setBio(event.target.value)} /></div>
      <div className="field"><label htmlFor="website">Website <span className="muted">(optional)</span></label><input id="website" inputMode="url" autoCapitalize="none" maxLength={300} value={website} onChange={(event) => setWebsite(event.target.value)} /></div>
      {error && <p className="form-error" role="alert">{error}</p>}
      <button className="button" disabled={busy || !name.trim()}>Save profile</button>
    </form>
  );
}
