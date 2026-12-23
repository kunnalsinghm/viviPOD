import { useEffect, useRef, useState } from 'react';

export type Song = { id: string; title: string; artist: string; url: string; album: string; art?: string };

export function usePlayer() {
  const audio = useRef(new Audio()).current; // one element for the whole app
  const [queue, setQueue] = useState<Song[]>([]);
  const [index, setIndex] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const [time, setTime] = useState({ at: 0, total: 0 });
  const [volume, setVol] = useState(0.8);
  const [error, setError] = useState('');

  const [repeat, setRepeat] = useState<'off' | 'all' | 'one'>('off');
  const start = () => { audio.play().catch((e) => { if (e.name !== 'AbortError') setError('This file cannot be played. Press next.'); }); };
  const play = (list: Song[], i: number) => {
    if (!list[i]) return;
    setQueue(list); setIndex(i); setError('');
    audio.src = list[i].url; start();
  };
  const next = () => play(queue, repeat === 'all' ? (index + 1) % queue.length : index + 1);
  const prev = () => { if (audio.currentTime > 3 || index === 0) audio.currentTime = 0; else play(queue, index - 1); };
  const toggle = () => { if (index < 0) return; if (audio.paused) start(); else audio.pause(); };
  const addToQueue = (s: Song) => { if (index < 0) play([s], 0); else setQueue((q) => [...q, s]); };
  const removeAt = (i: number) => setQueue((q) => q.filter((_, k) => k !== i));
  const jump = (i: number) => play(queue, i);
  const changeVolume = (d: number) => { audio.volume = Math.min(1, Math.max(0, audio.volume + d)); setVol(audio.volume); };

  useEffect(() => {
    audio.volume = volume;
    audio.onplay = () => setPlaying(true);
    audio.onpause = () => setPlaying(false);
    audio.ontimeupdate = audio.onloadedmetadata = () => setTime({ at: audio.currentTime, total: audio.duration || 0 });
    audio.onerror = () => setError('This file cannot be played. Press next.');
  }, [audio]);
  useEffect(() => { audio.onended = () => { if (repeat === 'one') { audio.currentTime = 0; start(); } else next(); }; });

  useEffect(() => {
    const ms = navigator.mediaSession;
    if (!ms || !queue[index]) return;
    const s = queue[index];
    ms.metadata = new MediaMetadata({ title: s.title, artist: s.artist, album: s.album, artwork: s.art ? [{ src: new URL(s.art, location.href).href }] : [] });
  }, [queue, index]);
  useEffect(() => {
    const ms = navigator.mediaSession;
    if (!ms) return;
    ms.playbackState = playing ? 'playing' : 'paused';
    ms.setActionHandler('play', start);
    ms.setActionHandler('pause', () => audio.pause());
    ms.setActionHandler('previoustrack', prev);
    ms.setActionHandler('nexttrack', next);
    ms.setActionHandler('seekto', (d) => { if (d.seekTime != null) audio.currentTime = d.seekTime; });
    if (Number.isFinite(time.total) && time.total > 0) ms.setPositionState({ duration: time.total, position: Math.min(time.at, time.total), playbackRate: 1 });
  });

  return { song: queue[index], playing, time, volume, error, play, next, prev, toggle, changeVolume, queue, index, addToQueue, removeAt, jump, repeat, cycleRepeat: () => setRepeat((r) => (r === 'off' ? 'all' : r === 'all' ? 'one' : 'off')) };
}
