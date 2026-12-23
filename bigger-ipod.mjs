// Run from the project folder:  node bigger-ipod.mjs
// Lets the iPod grow to fill larger screens (up to 560px wide, never taller than the window).
import { readFileSync, writeFileSync } from 'node:fs';
const f = 'src/styles.css', s = readFileSync(f, 'utf8');
if (s.includes('min(560px,')) { console.log('Already patched.'); process.exit(0); }
if (!s.includes('width:min(380px,')) { console.error('Could not find the size rule. Nothing changed.'); process.exit(1); }
writeFileSync(f, s.replace('width:min(380px,', 'width:min(560px,'));
console.log('Patched. Reload the page.');
