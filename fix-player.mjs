// Run from the project folder:  node fix-player.mjs
// Makes the player load published songs from the server (/api/songs).
import { readFileSync, writeFileSync } from 'node:fs';

const file = 'src/App.tsx';
const src = readFileSync(file, 'utf8');
if (src.includes("fetch('/api/songs')")) { console.log('Already patched.'); process.exit(0); }

const re = /^([ \t]*)fetch\('\/music\/songs\.json'\)[^\n]*\n/m;
const m = re.exec(src);
if (!m) { console.error('Could not find the song loading line in src/App.tsx. Nothing changed.'); process.exit(1); }

const i = m[1];
const next = `${i}type Api = { id: string; title: string; artist: string; album: string; art_type: string | null };
${i}Promise.all([
${i}  fetch('/api/songs').then((r) => (r.ok ? (r.json() as Promise<Api[]>) : [])).catch(() => [] as Api[]),
${i}  fetch('/music/songs.json').then((r) => (r.ok ? (r.json() as Promise<Song[]>) : [])).catch(() => [] as Song[]),
${i}]).then(([online, files]) => setSongs((mine) => [
${i}  ...mine,
${i}  ...online.map((s): Song => ({ id: s.id, title: s.title, artist: s.artist, album: s.album, url: \`/api/media/\${s.id}\`, art: s.art_type ? \`/api/art/\${s.id}\` : undefined })),
${i}  ...files,
${i}]));
`;
writeFileSync(file, src.replace(re, next));
console.log('Patched src/App.tsx');
