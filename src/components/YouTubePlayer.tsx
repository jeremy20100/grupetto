import { WebView } from 'react-native-webview';

// Téléphone : YouTube refuse la lecture intégrée sans site d'origine (erreur 153). On charge le lecteur dans une petite page
// HTML dont l'adresse de base sert de « référent », comme si la vidéo était intégrée sur un site web.
const ORIGIN = 'https://grupetto.app';
const playerHtml = (id: string) => `<!DOCTYPE html><html><head><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="referrer" content="strict-origin-when-cross-origin"><style>html,body{margin:0;height:100%;background:#000}iframe{border:0;width:100%;height:100%}</style></head>
<body><iframe src="https://www.youtube.com/embed/${id}?autoplay=1&playsinline=1&rel=0&origin=${encodeURIComponent(ORIGIN)}"
referrerpolicy="strict-origin-when-cross-origin" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe></body></html>`;

export function YouTubePlayer({ id }: { id: string }) {
  return (
    <WebView
      source={{ html: playerHtml(id), baseUrl: ORIGIN }}
      originWhitelist={['*']}
      allowsInlineMediaPlayback mediaPlaybackRequiresUserAction={false} allowsFullscreenVideo javaScriptEnabled
      style={{ flex: 1, backgroundColor: '#000' }}
    />
  );
}
