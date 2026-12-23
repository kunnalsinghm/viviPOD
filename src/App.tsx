import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { uploadSong } from './upload';
import { usePlayer, type Song } from './usePlayer';

type Screen = { name: 'main' | 'music' | 'songs' | 'artists' | 'artist' | 'now' | 'flow' | 'album' | 'search' | 'favs' | 'recent' | 'add' | 'queue'; sel: number; artist?: string };
type Row = { label: string; go: () => void; song?: Song; remove?: () => void };
const load = (k: string): string[] => { try { return JSON.parse(localStorage.getItem(k) ?? '[]'); } catch { return []; } };
const save = (k: string, v: string[]) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* storage blocked */ } };
const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export default function App() {
  const p = usePlayer();
  const [songs, setSongs] = useState<Song[]>([]);
  const [stack, setStack] = useState<Screen[]>([{ name: 'main', sel: 0 }]);
  const file = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const drag = useRef({ angle: 0, total: 0, down: false, turned: false });
  const [query, setQuery] = useState('');
  const [favs, setFavs] = useState<string[]>(() => load('favs'));
  const [recent, setRecent] = useState<string[]>(() => load('recent'));
  useEffect(() => {
    type Api = { id: string; title: string; artist: string; album: string; art_type: string | null };
    Promise.all([
      fetch('/api/songs').then((r) => (r.ok ? (r.json() as Promise<Api[]>) : [])).catch(() => [] as Api[]),
      fetch('/music/songs.json').then((r) => (r.ok ? (r.json() as Promise<Song[]>) : [])).catch(() => [] as Song[]),
    ]).then(([online, files]) => setSongs((mine) => [
      ...mine,
      ...online.map((s): Song => ({ id: s.id, title: s.title, artist: s.artist, album: s.album, url: `/api/media/${s.id}`, art: s.art_type ? `/api/art/${s.id}` : undefined })),
      ...files,
    ]));
  }, []);
  useEffect(() => save('favs', favs), [favs]);
  useEffect(() => save('recent', recent), [recent]);
  const heard = p.time.at > 10 ? p.song?.id : undefined;
  useEffect(() => { if (heard) setRecent((r) => [heard, ...r.filter((x) => x !== heard)].slice(0, 30)); }, [heard]);
  const albums = [...new Set(songs.map((s) => s.album))].sort();
  const byId = (ids: string[]) => ids.flatMap((id) => songs.filter((s) => s.id === id));
  const screen = stack[stack.length - 1];

  const open = (name: Screen['name'], artist?: string) => setStack((s) => [...s, { name, sel: 0, artist }]);
  const back = () => setStack((s) => (s.length > 1 ? s.slice(0, -1) : s));
  const playFrom = (l: Song[], i: number) => { p.play(l, i); open('now'); };
  const songRows = (l: Song[]): Row[] => l.map((s, i) => ({ label: s.title, go: () => playFrom(l, i), song: s }));
  const shuffle = () => {
    const l = [...songs];
    for (let i = l.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [l[i], l[j]] = [l[j], l[i]]; }
    if (l.length) playFrom(l, 0);
  };
  const [log, setLog] = useState<string[]>([]);
  const getToken = () => { try { return localStorage.getItem('gh') ?? ''; } catch { return ''; } };
  const add = () => {
    if (!getToken()) {
      const t = window.prompt('Paste your GitHub token. It is kept only on this device.')?.trim();
      if (!t) return;
      try { localStorage.setItem('gh', t); } catch { return; }
    }
    file.current?.click();
  };

  const rows: Row[] =
    screen.name === 'main' ? [
      { label: 'Music', go: () => open('music') },
      { label: 'Cover Flow', go: () => open('flow') },
      { label: 'Search', go: () => open('search') },
      { label: 'Favourites', go: () => open('favs') },
      { label: 'Recently Played', go: () => open('recent') },
      ...(p.song ? [{ label: 'Queue', go: () => open('queue') }] : []),
      { label: 'Add Music', go: () => add() },
      ...(songs.length ? [{ label: 'Shuffle Songs', go: shuffle }] : []),
      ...(p.song ? [{ label: 'Now Playing', go: () => open('now') }] : []),
    ] : screen.name === 'music' ? [
      { label: 'Songs', go: () => open('songs') },
      { label: 'Artists', go: () => open('artists') },
    ] : screen.name === 'songs' ? songRows(songs)
      : screen.name === 'artists' ? [...new Set(songs.map((s) => s.artist))].sort().map((a) => ({ label: a, go: () => open('artist', a) }))
      : screen.name === 'flow' ? albums.map((a) => ({ label: a, go: () => open('album', a) }))
      : screen.name === 'album' ? songRows(songs.filter((s) => s.album === screen.artist))
      : screen.name === 'search' ? songRows(query.trim() ? songs.filter((s) => `${s.title} ${s.artist} ${s.album}`.toLowerCase().includes(query.trim().toLowerCase())) : [])
      : screen.name === 'queue' ? p.queue.slice(p.index + 1).map((s, i) => ({ label: s.title, go: () => p.jump(p.index + 1 + i), remove: () => p.removeAt(p.index + 1 + i) }))
      : screen.name === 'favs' ? songRows(byId(favs))
      : screen.name === 'recent' ? songRows(byId(recent))
      : screen.name === 'artist' ? songRows(songs.filter((s) => s.artist === screen.artist))
      : [];
  const sel = Math.min(screen.sel, Math.max(0, rows.length - 1));

  const step = (d: number) => {
    if (screen.name === 'now') return p.changeVolume(d * 0.05);
    setStack((s) => [...s.slice(0, -1), { ...s[s.length - 1], sel: Math.min(rows.length - 1, Math.max(0, sel + d)) }]);
  };
  const select = () => rows[sel]?.go();

  useEffect(() => { list.current?.children[sel]?.scrollIntoView({ block: 'nearest' }); }, [sel, screen.name]);
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      // Enter and Space keep their normal job on a focused button
      if ((e.key === 'Enter' || e.key === ' ') && (e.target as HTMLElement).tagName === 'BUTTON') return;
      if ((e.target as HTMLElement).tagName === 'INPUT' && (e.key === ' ' || e.key === 'Backspace')) return;
      const act: Record<string, () => void> = { ArrowUp: () => step(-1), ArrowDown: () => step(1), Enter: select, Escape: back, Backspace: back, ' ': p.toggle };
      if (act[e.key]) { e.preventDefault(); act[e.key](); }
    };
    window.addEventListener('keydown', key);
    return () => window.removeEventListener('keydown', key);
  });

  const angleOf = (e: PointerEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect();
    return Math.atan2(e.clientY - r.top - r.height / 2, e.clientX - r.left - r.width / 2) * 180 / Math.PI;
  };
  const down = (e: PointerEvent<HTMLDivElement>) => { drag.current = { angle: angleOf(e), total: 0, down: true, turned: false }; };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d.down) return;
    const a = angleOf(e);
    d.total += ((a - d.angle + 540) % 360) - 180;
    d.angle = a;
    if (Math.abs(d.total) >= 24) {
      if (!d.turned) e.currentTarget.setPointerCapture(e.pointerId);
      d.turned = true;
      step(Math.sign(d.total)); d.total = 0;
    }
  };
  const press = (fn: () => void) => () => { if (!drag.current.turned) fn(); drag.current.turned = false; };

  const addFiles = async (files: FileList | null) => {
    const picked = [...(files ?? [])];
    if (!picked.length) return;
    setStack((s) => [...s, { name: 'add', sel: 0 }]);
    setLog(['Uploading…']);
    const out: string[] = [];
    for (const f of picked) {
      const r = await uploadSong(f, getToken());
      if (r === 'token') { try { localStorage.removeItem('gh'); } catch { /* ignore */ } out.push('Token not accepted. Try Add Music again.'); break; }
      out.push(`${f.name}: ${r === 'ok' ? 'saved' : r}`);
      setLog([...out, 'Uploading…']);
    }
    setLog([...out, 'Done. Songs show up in about a minute.']);
  };

  const title = screen.artist ?? { main: 'viviPOD', music: 'Music', songs: 'Songs', artists: 'Artists', artist: '', now: 'Now Playing', flow: 'Cover Flow', album: '', search: 'Search', favs: 'Favourites', recent: 'Recently Played', queue: 'Queue', add: 'Add Music' }[screen.name];

  return (
    <main className="ipod">
      <section className="lcd" aria-label="viviPOD screen">
        <header><b>{title}</b><span>{p.playing ? '▶' : p.song ? '❚❚' : ''}</span></header>
        {screen.name === 'add' ? (
          <div className="now log">{log.map((l, i) => <p key={i}>{l}</p>)}</div>
        ) : screen.name === 'now' && p.song ? (
          <div className="now">
            <div className="art">{p.song.art ? <img src={p.song.art} alt="" /> : '♫'}</div>
            <div><b>{p.song.title}</b><p>{p.song.artist}</p></div>
            {p.error && <p role="alert">{p.error}</p>}
            <progress max={p.time.total || 1} value={p.time.at} />
            <small><span>{clock(p.time.at)}</span><span>Vol {Math.round(p.volume * 100)}%</span><span>-{clock(p.time.total - p.time.at)}</span></small>
            <div className="extra">
              <button aria-pressed={favs.includes(p.song.id)} onClick={() => { const id = p.song!.id; setFavs((f) => f.includes(id) ? f.filter((x) => x !== id) : [...f, id]); }}>{favs.includes(p.song.id) ? '♥ Favourite' : '♡ Favourite'}</button>
              <button onClick={p.cycleRepeat}>Repeat: {p.repeat}</button>
            </div>
          </div>
        ) : screen.name === 'flow' && rows.length ? (
          <div className="flow">
            {rows.map((r, i) => Math.abs(i - sel) < 4 && (
              <button key={r.label} aria-label={r.label} onClick={i === sel ? r.go : () => step(i - sel)}
                style={{ transform: `translateX(${(i - sel) * 55}%) rotateY(${Math.sign(sel - i) * 55}deg) scale(${i === sel ? 1 : 0.75})`, zIndex: 9 - Math.abs(i - sel) }}>
                {songs.find((s) => s.album === r.label && s.art) ? <img src={songs.find((s) => s.album === r.label && s.art)!.art} alt="" /> : r.label}
              </button>
            ))}
            <p>{rows[sel].label}</p>
          </div>
        ) : <>
          {screen.name === 'search' && <input autoFocus aria-label="Search music" placeholder="Song, artist or album" value={query} onChange={(e) => setQuery(e.target.value)} />}
          {rows.length ? (
          <ul ref={list}>{rows.map((r, i) => (
            <li key={i}>
              <button className={i === sel ? 'on' : ''} onClick={r.go}>{r.label}<span>›</span></button>
              {r.song && <button className="plus" aria-label={`Add ${r.label} to queue`} onClick={() => p.addToQueue(r.song!)}>+</button>}
              {r.remove && <button className="plus" aria-label={`Remove ${r.label} from queue`} onClick={r.remove}>×</button>}
            </li>
          ))}</ul>
        ) : <p className="empty">{screen.name === 'search' ? (query ? 'No matches.' : 'Type to search.') : 'Nothing here yet.'}</p>}
        </>}
      </section>
      <div className="wheel" onPointerDown={down} onPointerMove={move} onPointerUp={() => (drag.current.down = false)}
        onPointerLeave={() => (drag.current.down = false)} onWheel={(e) => step(Math.sign(e.deltaY))}>
        <button className="top" onClick={press(back)}>MENU</button>
        <button className="left" aria-label="Previous" onClick={press(p.prev)}>⏮︎</button>
        <button className="right" aria-label="Next" onClick={press(p.next)}>⏭︎</button>
        <button className="bottom" aria-label="Play or pause" onClick={press(p.toggle)}>▶︎❚❚</button>
        <button className="centre" aria-label="Select" onPointerDown={(e) => { e.stopPropagation(); drag.current.turned = false; }} onClick={select} />
      </div>
      <input ref={file} type="file" accept="audio/*" multiple hidden onChange={(e) => { addFiles(e.target.files); e.target.value = ''; }} />
    </main>
  );
}
