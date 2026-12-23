// Builds public/music/songs.json from the files in public/music
import { readdirSync, writeFileSync, existsSync } from 'node:fs';
import { join, extname, basename } from 'node:path';

const root = 'public/music';
const audio = ['.mp3', '.m4a', '.wav', '.ogg', '.flac'];
const images = ['.jpg', '.jpeg', '.png', '.webp'];
if (!existsSync(root)) { console.error('Create the folder public/music and put your songs in it first.'); process.exit(1); }

const songs = [];
const scan = (dir, album) => {
  const files = readdirSync(dir, { withFileTypes: true });
  const pic = (name) => files.map((f) => f.name).find((f) => images.includes(extname(f).toLowerCase()) && [basename(name, extname(name)), 'cover'].includes(basename(f, extname(f))));
  for (const f of files) {
    const path = join(dir, f.name).replaceAll('\\', '/');
    if (f.isDirectory()) { scan(path, f.name); continue; }
    if (!audio.includes(extname(f.name).toLowerCase())) continue;
    const name = basename(f.name, extname(f.name));
    const [a, ...t] = name.split(' - ');
    const art = pic(f.name);
    songs.push({
      id: path, title: t.length ? t.join(' - ') : name, artist: t.length ? a : 'Unknown Artist', album,
      url: encodeURI('/' + path.replace('public/', '')), art: art ? encodeURI('/' + join(dir, art).replaceAll('\\', '/').replace('public/', '')) : undefined,
    });
  }
};
scan(root, 'Unknown Album');
writeFileSync(join(root, 'songs.json'), JSON.stringify(songs, null, 1));
console.log(`${songs.length} song(s) listed.`);
