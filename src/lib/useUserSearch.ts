import { useEffect, useState } from 'react';
import { searchUsersByEmail, type ProfileHit } from './supabase';

/** 이메일 입력 중 가입자 후보를 디바운스 조회한다. 본인과 제외 목록은 뺀다. */
export default function useUserSearch(query: string, excludeEmails: readonly string[] = []): ProfileHit[] {
  const [hits, setHits] = useState<ProfileHit[]>([]);
  const excludeKey = excludeEmails.map((email) => email.trim().toLowerCase()).join(',');
  useEffect(() => {
    const value = query.trim().toLowerCase();
    if (value.length < 2) {
      setHits([]);
      return;
    }
    let alive = true;
    const timer = window.setTimeout(() => {
      void searchUsersByEmail(value).then((rows) => {
        if (!alive) return;
        const excluded = new Set(excludeKey ? excludeKey.split(',') : []);
        setHits(rows.filter((row) => !excluded.has(row.email.trim().toLowerCase())));
      });
    }, 300);
    return () => {
      alive = false;
      window.clearTimeout(timer);
    };
  }, [query, excludeKey]);
  return hits;
}
