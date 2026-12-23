const REPO = 'kunnalsinghm/viviPOD';

/** Saves one song into the GitHub repo. Returns 'ok', 'token' (bad token) or a short problem text. */
export async function uploadSong(file: File, token: string): Promise<string> {
  if (file.size > 25e6) return 'too big (25 MB limit)';
  const name = file.name.replace(/[\\/:*?"<>|#%]/g, '').trim();
  if (!name) return 'bad file name';
  const bytes = new Uint8Array(await file.arrayBuffer());
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  try {
    const r = await fetch(`https://api.github.com/repos/${REPO}/contents/public/music/${encodeURIComponent(name)}`, {
      method: 'PUT',
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json' },
      body: JSON.stringify({ message: `Add ${name}`, content: btoa(bin) }),
    });
    if (r.ok) return 'ok';
    if (r.status === 401 || r.status === 403) return 'token';
    return r.status === 422 ? 'already exists' : `failed (${r.status})`;
  } catch { return 'no connection'; }
}
