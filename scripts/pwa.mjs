// Après `expo export -p web` : rend le site installable (manifeste, icônes iPhone, plein écran) et met la page en français
import { readFileSync, writeFileSync, copyFileSync } from 'node:fs';
const f = 'dist/index.html';
let html = readFileSync(f, 'utf8');
html = html.replace('<html lang="en">', '<html lang="fr">').replace('<meta httpEquiv=', '<meta http-equiv=');
html = html.replace('</head>', `  <link rel="manifest" href="/grupetto/manifest.json">
  <link rel="apple-touch-icon" href="/grupetto/apple-touch-icon.png">
  <meta name="apple-mobile-web-app-capable" content="yes">
  <meta name="mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-status-bar-style" content="default">
  <meta name="apple-mobile-web-app-title" content="Grupetto">
  <style>html, body { background: #FAF6F0; }</style>
</head>`);
html = html.replace('width=device-width, initial-scale=1, shrink-to-fit=no', 'width=device-width, initial-scale=1, viewport-fit=cover');
writeFileSync(f, html);
copyFileSync(f, 'dist/404.html');   // GitHub Pages : toute adresse inconnue retombe sur l'app
console.log('PWA ok');
