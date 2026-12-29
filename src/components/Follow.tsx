import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { isFollowing, setFollowing } from '../lib/api';
import { clearFeeds } from '../lib/feeds';
import { useSession } from '../lib/session';
import { useToast } from './ui';

export function Follow({ personId, onChange }: { personId: string; onChange?: (following: boolean) => void }) {
  const { userId } = useSession();
  const navigate = useNavigate();
  const toast = useToast();
  const [following, setState] = useState<boolean | null>(null);
  useEffect(() => {
    let live = true;
    if (!userId) setState(false);
    else isFollowing(userId, personId).then((value) => { if (live) setState(value); }, () => { if (live) setState(false); });
    return () => { live = false; };
  }, [userId, personId]);
  if (userId === personId) return null;
  const toggle = async () => {
    if (!userId) return navigate('/join');
    const next = !following;
    setState(next);
    try {
      await setFollowing(userId, personId, next);
      clearFeeds();
      onChange?.(next);
    } catch (cause) {
      setState(!next);
      toast((cause as Error).message);
    }
  };
  return (
    <button type="button" className={following ? 'button quiet' : 'button'} disabled={following === null} aria-pressed={following ?? false} onClick={() => void toggle()}>
      {following ? 'Following' : 'Follow'}
    </button>
  );
}
