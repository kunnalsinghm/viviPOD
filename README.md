# viviPOD
Independent iPod-inspired player. Not affiliated with Apple. Needs Node.js 20 or newer.

## Run locally (PowerShell, one line at a time)
    npm install
    Copy-Item .dev.vars.example .dev.vars
    npm run db:local
    npm run dev

Player: http://localhost:8787  Admin: http://localhost:8787/admin
Upload, then press Publish. Admin asks for the ADMIN_PASSWORD in `.dev.vars`.

## Deploy
    npx wrangler login
    npx wrangler d1 create vivipod          # put the id in wrangler.jsonc
    npx wrangler r2 bucket create vivipod-media
    npx wrangler d1 migrations apply vivipod --remote
    npm run deploy

Set the live admin password (12+ characters):

    npx wrangler secret put ADMIN_PASSWORD

Upload only music and artwork you have the right to share.

## Not built
Playlists, queue editing, separate artist/album management, metadata editing after upload,
tag and duration extraction, settings, upload progress, file signature checks, automated tests.

## On your phone (free, no card)
    npm run deploy:phone
Open the printed workers.dev address in Chrome on your Android phone, menu, Add to Home screen / Install app.
Choose Add Music to pick songs from the phone. They are saved on the phone. Controls appear on the lock screen.

## Putting your music online (free)
1. Copy songs into `public/music`. Name them `Artist - Title.mp3`. A folder per album works; put `cover.jpg` inside it for artwork.
2. `git add -A`, `git commit -m "Add music"`, `git push`. Vercel rebuilds and every device sees the new songs.
Only add music you have the right to share: the site address is public.
