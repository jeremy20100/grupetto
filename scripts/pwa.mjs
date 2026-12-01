// Après `expo export -p web` : rend le site installable (manifeste, icônes iPhone, plein écran) et met la page en français
import { readFileSync, writeFileSync, copyFileSync } from 'node:fs';
const SITE = 'https://jeremy20100.github.io/grupetto/';
// Compteur de visites GoatCounter : mettre le nom du compte dans app.json > expo.extra.goatcounter (vide = pas de compteur)
const gc = JSON.parse(readFileSync('app.json', 'utf8')).expo?.extra?.goatcounter || '';
const f = 'dist/index.html';
let html = readFileSync(f, 'utf8');
html = html.replace('<html lang="en">', '<html lang="fr">').replace('<meta httpEquiv=', '<meta http-equiv=');
html = html.replace('</head>', `  <link rel="manifest" href="/grupetto/manifest.json">
  <link rel="apple-touch-icon" href="/grupetto/apple-touch-icon.png">
  <meta name="apple-mobile-web-app-capable" content="yes">
  <meta name="mobile-web-app-capable" content="yes">
  <meta name="apple-mobile-web-app-status-bar-style" content="default">
  <meta name="apple-mobile-web-app-title" content="Grupetto">
  <meta name="description" content="Crée ta ligue, pronostique chaque cyclo-cross et chambre tes potes au classement. Gratuit, sans pub.">
  <meta property="og:type" content="website">
  <meta property="og:site_name" content="Grupetto">
  <meta property="og:title" content="Grupetto · Les pronos cyclo-cross entre potes">
  <meta property="og:description" content="Crée ta ligue, pronostique chaque cross et chambre tes potes au classement. Gratuit, sans pub.">
  <meta property="og:url" content="${SITE}">
  <meta property="og:image" content="${SITE}og.png">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:locale" content="fr_FR">
  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:image" content="${SITE}og.png">
  <style>html, body { background: #FAF6F0; }</style>
${gc ? `  <script data-goatcounter="https://${gc}.goatcounter.com/count" async src="//gc.zgo.at/count.js"></script>\n` : ''}</head>`);
html = html.replace(/<title>[^<]*<\/title>/, '<title>Grupetto · Les pronos cyclo-cross entre potes</title>');
html = html.replace('width=device-width, initial-scale=1, shrink-to-fit=no', 'width=device-width, initial-scale=1, viewport-fit=cover');
writeFileSync(f, html);
copyFileSync(f, 'dist/404.html');   // GitHub Pages : toute adresse inconnue retombe sur l'app
console.log('PWA ok');
