import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { CaseId, Trial } from '../sim/trials';
import { cases } from './lessons';
import { computeTrial } from './store';

/** Only the first suggested comparison gets a head start. A selected
 * setting takes priority. A background result can warm the cache, but it
 * must never replace a visible run or change the comparison order. */
export function useRuns(id: CaseId) {
  const [value, pick] = useState<number>(cases[id].initial);
  const [pair, update] = useState<{ run?: Trial; previous?: Trial }>({});
  const [error, fail] = useState('');
  const cache = useRef(new Map<number, Trial>());
  const wanted = useRef(value), running = useRef<number | null>(null);
  const request = useCallback((n: number) => {
    const accept = (run: Trial | string) => {
      if (typeof run !== 'string') cache.current.set(n,run);
      if (wanted.current !== n) return;
      if (typeof run === 'string') { fail(run); return; }
      update(p => p.run === run ? p : { run, previous: p.run });
    };
    const ready = cache.current.get(n);
    if (ready) { accept(ready); return; }
    if (running.current === n) return;
    running.current = n;
    computeTrial({ id, value:n },run => { running.current=null; accept(run); });
  },[id]);

  useLayoutEffect(() => {
    wanted.current=value;
    fail('');
    request(value);
  },[request,value]);
  useLayoutEffect(() => () => {
    running.current=null;
    computeTrial(null);
  },[]);
  useEffect(() => {
    const next = cases[id].contrast;
    if (!pair.run || pair.previous || value!==cases[id].initial || cache.current.has(next)) return;
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => {
      clearTimeout(timer);
      if (document.hidden) {
        if (running.current === next && wanted.current !== next) {
          running.current=null;
          computeTrial(null);
        }
        return;
      }
      timer = setTimeout(() => {
        if (wanted.current===value && !running.current) request(next);
      },1050);
    };
    schedule();
    document.addEventListener('visibilitychange',schedule);
    return () => { clearTimeout(timer); document.removeEventListener('visibilitychange',schedule); };
  },[pair,request,id,value]);

  return { ...pair, value, pick, error, loading: pair.run?.value !== value };
}
