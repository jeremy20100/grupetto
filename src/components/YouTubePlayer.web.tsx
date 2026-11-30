import { createElement } from 'react';

// Site web : simple lecteur YouTube intégré (le navigateur fournit lui-même le site d'origine)
export function YouTubePlayer({ id }: { id: string }) {
  return createElement('iframe', {
    src: `https://www.youtube.com/embed/${id}?autoplay=1&playsinline=1&rel=0`,
    allow: 'autoplay; encrypted-media; picture-in-picture; fullscreen',
    allowFullScreen: true,
    referrerPolicy: 'strict-origin-when-cross-origin',
    style: { border: 0, width: '100%', height: '100%', display: 'block' },
  });
}
