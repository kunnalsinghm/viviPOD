// Run from the project folder:  node patch-queue-edit.mjs
// Adds: edit song details in admin, and a Queue screen with "+" buttons in the player.
import { readFileSync, writeFileSync, appendFileSync } from 'node:fs';

const edit = (file, steps) => {
  let s = readFileSync(file, 'utf8');
  for (const [from, to] of steps) {
    if (!s.includes(from)) { console.error(`Could not patch ${file}. Missing: ${from.slice(0, 60)}`); process.exit(1); }
    s = s.replace(from, () => to);
  }
  writeFileSync(file, s);
};
if (readFileSync('src/usePlayer.ts', 'utf8').includes('addToQueue')) { console.log('Already patched.'); process.exit(0); }

// 1. Server: PATCH accepts title, artist, album and published
let w = readFileSync('worker/index.ts', 'utf8');
const a = w.indexOf("if (req.method === 'PATCH' && b === 'songs' && c) {");
const z = w.indexOf('\n    }\n', a) + 7;
if (a < 0 || z < 7) { console.error('Could not find the PATCH handler in worker/index.ts'); process.exit(1); }
w = w.slice(0, a) + `if (req.method === 'PATCH' && b === 'songs' && c) {
      const body = await req.json<{ published?: boolean; title?: string; artist?: string; album?: string }>();
      const sets: string[] = [], vals: (string | number)[] = [];
      for (const k of ['title', 'artist', 'album'] as const) {
        if (body[k] === undefined) continue;
        const v = String(body[k]).trim();
        if (!v || v.length > 200) return fail(400, \`\${k} must be 1 to 200 characters\`);
        sets.push(\`\${k} = ?\`); vals.push(v);
      }
      if (body.published !== undefined) { sets.push('published = ?'); vals.push(body.published ? 1 : 0); }
      if (!sets.length) return fail(400, 'Nothing to change');
      await env.DB.prepare(\`UPDATE songs SET \${sets.join(', ')} WHERE id = ?\`).bind(...vals, c).run();
      return Response.json({ ok: true });
    }
` + w.slice(z);
writeFileSync('worker/index.ts', w);

// 2. Admin: Edit button with inline form
edit('src/Admin.tsx', [
  ["const [msg, setMsg] = useState('');", "const [msg, setMsg] = useState('');\n  const [editing, setEditing] = useState<string | null>(null);"],
  ['<div><b>{s.title}</b><span>{s.artist}, {s.album}</span></div>',
`{editing === s.id ? (
            <form className="pair" onSubmit={(e) => { e.preventDefault(); const d = new FormData(e.currentTarget);
              run(api(\`songs/\${s.id}\`, { method: 'PATCH', body: JSON.stringify({ title: d.get('title'), artist: d.get('artist'), album: d.get('album') }) }).then(() => setEditing(null))); }}>
              <input name="title" defaultValue={s.title} aria-label="Title" required />
              <input name="artist" defaultValue={s.artist} aria-label="Artist" required />
              <input name="album" defaultValue={s.album} aria-label="Album" required />
              <button className="primary">Save</button><button type="button" onClick={() => setEditing(null)}>Cancel</button>
            </form>
          ) : <div><b>{s.title}</b><span>{s.artist}, {s.album}</span></div>}`],
  ["<button className=\"danger\"", "<button onClick={() => setEditing(s.id)}>Edit</button>\n          <button className=\"danger\""],
]);

// 3. Player engine: queue operations
edit('src/usePlayer.ts', [
  ["const changeVolume =", "const addToQueue = (s: Song) => { if (index < 0) play([s], 0); else setQueue((q) => [...q, s]); };\n  const removeAt = (i: number) => setQueue((q) => q.filter((_, k) => k !== i));\n  const jump = (i: number) => play(queue, i);\n  const changeVolume ="],
  ["changeVolume, repeat,", "changeVolume, queue, index, addToQueue, removeAt, jump, repeat,"],
]);

// 4. Player screens
edit('src/App.tsx', [
  ["'add'; sel: number", "'add' | 'queue'; sel: number"],
  ["type Row = { label: string; go: () => void };", "type Row = { label: string; go: () => void; song?: Song; remove?: () => void };"],
  ["go: () => playFrom(l, i) }))", "go: () => playFrom(l, i), song: s }))"],
  ["{ label: 'Recently Played', go: () => open('recent') },", "{ label: 'Recently Played', go: () => open('recent') },\n      ...(p.song ? [{ label: 'Queue', go: () => open('queue') }] : []),"],
  [": screen.name === 'favs' ?", ": screen.name === 'queue' ? p.queue.slice(p.index + 1).map((s, i) => ({ label: s.title, go: () => p.jump(p.index + 1 + i), remove: () => p.removeAt(p.index + 1 + i) }))\n      : screen.name === 'favs' ?"],
  ["recent: 'Recently Played'", "recent: 'Recently Played', queue: 'Queue'"],
  ["<li key={i}><button className={i === sel ? 'on' : ''} onClick={r.go}>{r.label}<span>›</span></button></li>",
   `<li key={i}>
              <button className={i === sel ? 'on' : ''} onClick={r.go}>{r.label}<span>›</span></button>
              {r.song && <button className="plus" aria-label={\`Add \${r.label} to queue\`} onClick={() => p.addToQueue(r.song!)}>+</button>}
              {r.remove && <button className="plus" aria-label={\`Remove \${r.label} from queue\`} onClick={r.remove}>×</button>}
            </li>`],
]);
appendFileSync('src/styles.css', '\nli{display:flex}li>button:first-child{flex:1;width:auto}li .plus{width:2.4em;justify-content:center;background:#eef1f4}\n');
console.log('Patched. Now run: npm run dev');
