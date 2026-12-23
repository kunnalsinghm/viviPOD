import { useEffect, useState } from 'react';
type Row = { id: string; title: string; artist: string; album: string; published: number };

async function api(path: string, init: RequestInit = {}) {
  const r = await fetch(`/api/admin/${path}`, { ...init, headers: { 'X-Admin': '1', ...init.headers } });
  if (!r.ok) throw new Error(((await r.json().catch(() => null)) as any)?.error ?? `Request failed (${r.status})`);
  return r.json() as Promise<any>;
}

export default function Admin() {
  const [rows, setRows] = useState<Row[] | null>(null); // null = signed out
  const [msg, setMsg] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const [files, setFiles] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const load = () => api('songs').then(setRows).catch((e) => { setRows(null); if (e.message !== 'Please sign in') setMsg(e.message); });
  useEffect(() => { load(); }, []);
  const run = (p: Promise<unknown>) => p.then(() => { setMsg(''); return load(); }).catch((e) => setMsg(e.message));

  const upload = async (form: HTMLFormElement) => {
    const data = new FormData(form);
    const art = data.get('art') as File;
    const log: string[] = [];
    setBusy(true);
    for (const f of data.getAll('audio') as File[]) {
      const name = f.name.replace(/\.[^.]+$/, '');
      const [a, ...t] = name.split(' - ');
      const q = new URLSearchParams({ title: t.length ? t.join(' - ') : name, artist: String(data.get('artist') || (t.length ? a : '')), album: String(data.get('album')) });
      try {
        const { id } = await api(`songs?${q}`, { method: 'POST', body: f, headers: { 'Content-Type': f.type } });
        if (art.size) await api(`art/${id}`, { method: 'PUT', body: art, headers: { 'Content-Type': art.type } });
        log.push(`${f.name}: saved as draft`);
      } catch (e) { log.push(`${f.name}: ${(e as Error).message}`); }
      setMsg(log.join('\n'));
    }
    form.reset(); setFiles([]); setBusy(false); load();
  };

  if (!rows) return (
    <div className="admin">
      <form className="card" onSubmit={(e) => { e.preventDefault(); run(api('login', { method: 'POST', body: JSON.stringify({ password: new FormData(e.currentTarget).get('password') }) })); }}>
        <h1>Sign in</h1>
        <input name="password" type="password" placeholder="Admin password" aria-label="Admin password" autoComplete="current-password" required />
        <button className="primary">Sign in</button>
        <p role="alert">{msg}</p>
      </form>
    </div>
  );

  return (
    <div className="admin">
      <header><h1>Your music</h1><button onClick={() => run(api('logout', { method: 'POST' }))}>Sign out</button></header>
      <form className="card" onSubmit={(e) => { e.preventDefault(); upload(e.currentTarget); }}>
        <label className="drop">
          <b>{files.length ? `${files.length} selected` : 'Choose songs or drop them here'}</b>
          <span>{files.join(', ') || 'Name them "Artist - Title" to fill in details'}</span>
          <input name="audio" type="file" accept="audio/*" multiple required aria-label="Audio files" onChange={(e) => setFiles([...e.target.files ?? []].map((f) => f.name))} />
        </label>
        <div className="pair">
          <input name="artist" placeholder="Artist (optional)" aria-label="Artist" />
          <input name="album" placeholder="Album (optional)" aria-label="Album" />
        </div>
        <label>Cover image (optional) <input name="art" type="file" accept="image/jpeg,image/png,image/webp" /></label>
        <button className="primary" disabled={busy}>{busy ? 'Uploading…' : 'Upload'}</button>
      </form>
      <p role="status">{msg}</p>
      {!rows.length && <p>No songs yet. Upload your first one.</p>}
      {rows.map((s) => (
        <article className="card" key={s.id}>
          {editing === s.id ? (
            <form className="pair" onSubmit={(e) => { e.preventDefault(); const d = new FormData(e.currentTarget);
              run(api(`songs/${s.id}`, { method: 'PATCH', body: JSON.stringify({ title: d.get('title'), artist: d.get('artist'), album: d.get('album') }) }).then(() => setEditing(null))); }}>
              <input name="title" defaultValue={s.title} aria-label="Title" required />
              <input name="artist" defaultValue={s.artist} aria-label="Artist" required />
              <input name="album" defaultValue={s.album} aria-label="Album" required />
              <button className="primary">Save</button><button type="button" onClick={() => setEditing(null)}>Cancel</button>
            </form>
          ) : <div><b>{s.title}</b><span>{s.artist}, {s.album}</span></div>}
          <em className={s.published ? 'live' : ''}>{s.published ? 'Published' : 'Draft'}</em>
          <audio controls preload="metadata" src={`/api/admin/media/${s.id}`} />
          <button onClick={() => run(api(`songs/${s.id}`, { method: 'PATCH', body: JSON.stringify({ published: !s.published }) }))}>{s.published ? 'Unpublish' : 'Publish'}</button>
          <button onClick={() => setEditing(s.id)}>Edit</button>
          <button className="danger" onClick={() => confirm(`Delete ${s.title}?`) && run(api(`songs/${s.id}`, { method: 'DELETE' }))}>Delete</button>
        </article>
      ))}
    </div>
  );
}
