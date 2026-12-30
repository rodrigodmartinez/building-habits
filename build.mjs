// node build.mjs   (needs only Node, no packages)
// src/ becomes docs/, which GitHub Pages publishes, and out/Building-Habits-2027.html, the single-file version.
import { readFileSync, writeFileSync, mkdirSync, existsSync, copyFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = dirname(fileURLToPath(import.meta.url)), at = (...p) => join(root, ...p), text = f => readFileSync(at('src', f), 'utf8').replace(/\r\n/g, '\n');
const font = `/* Font: Archivo, SIL Open Font License 1.1 */\n@font-face{font-family:'Archivo';font-weight:100 900;font-stretch:62% 125%;font-display:block;src:url(data:font/woff2;base64,${readFileSync(at('src/archivo.woff2')).toString('base64')}) format('woff2')}\n`;
const script = ['engine.js', 'icons.js', 'guide.js', 'ui.js', 'todos.js', 'quotes.js', 'sync.js'].map(text).join('') + 'boot();\n';
const page = text('index.html').replace('/*FONTS*/', () => font).replace('/*STYLE*/', () => text('style.css')).replace('/*SCRIPT*/', () => script);
mkdirSync(at('out'), { recursive: true }); mkdirSync(at('docs'), { recursive: true });
writeFileSync(at('out/Building-Habits-2027.html'), page.replace('<!--WEB-->\n', ''));
// The web version is the same page, plus what makes it installable and lets it reach Dropbox and nothing else.
const head = `<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self' data:; font-src data:; connect-src 'self' https://api.dropboxapi.com https://content.dropboxapi.com; base-uri 'none'; form-action 'none'; object-src 'none'">
<meta name="referrer" content="no-referrer">
<link rel="manifest" href="manifest.webmanifest">
<link rel="apple-touch-icon" href="icon-180.png">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-title" content="Habits">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<script src="config.js"></script>
`;
writeFileSync(at('docs/index.html'), page.replace('<!--WEB-->\n', () => head));
const assets = ['icon-180.png', 'icon-192.png', 'icon-512.png', 'icon-mask-512.png', 'manifest.webmanifest'];
for (const f of assets) copyFileSync(at('src/web', f), at('docs', f));
if (!existsSync(at('docs/config.js'))) copyFileSync(at('src/web/config.js'), at('docs/config.js')); // yours once it exists: a build never touches your app key
const hash = createHash('sha256'); for (const f of ['index.html', ...assets]) hash.update(readFileSync(at('docs', f))); hash.update(text('web/sw.js'));
const tag = hash.digest('hex').slice(0, 10);
writeFileSync(at('docs/sw.js'), text('web/sw.js').replace('__TAG__', tag));
console.log(`Built ${Math.round(page.length / 1024)} KB, version ${tag}`);
