import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { App } from './App';
import { RACERS, portrait } from '../shared/racers';

// Fetch and decode every racer portrait in the background once the page is idle, so the first
// "Meet the racers" / draft screen doesn't stall while 30 images load at once.
const warm: HTMLImageElement[] = [];
const preload = () => {
  for (const r of RACERS) {
    const img = new Image();
    img.decoding = 'async';
    img.src = portrait(r.id);
    img.decode().catch(() => {});
    warm.push(img);
  }
};
if ('requestIdleCallback' in window) requestIdleCallback(preload, { timeout: 2000 });
else setTimeout(preload, 800);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
