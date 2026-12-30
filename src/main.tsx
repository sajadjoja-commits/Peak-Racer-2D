import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

// Polyfill CanvasRenderingContext2D.prototype.roundRect for older Android WebView builds (< Chromium 99)
// so both Side View and Interior Cockpit View render reliably on every Android device.
if (
  typeof CanvasRenderingContext2D !== 'undefined' &&
  typeof CanvasRenderingContext2D.prototype.roundRect !== 'function'
) {
  CanvasRenderingContext2D.prototype.roundRect = function (
    x: number,
    y: number,
    w: number,
    h: number,
    radii?: number | DOMPointInit | Iterable<number | DOMPointInit>
  ) {
    let r = 0;
    if (typeof radii === 'number') {
      r = radii;
    } else if (radii && typeof radii === 'object') {
      if (Symbol.iterator in radii) {
        const first = Array.from(radii as Iterable<number | DOMPointInit>)[0];
        r = typeof first === 'number' ? first : (first?.x ?? 0);
      } else {
        r = (radii as DOMPointInit).x ?? 0;
      }
    }
    const width = w;
    const height = h;
    const rx = Math.max(0, Math.min(Math.abs(r), Math.abs(width) / 2, Math.abs(height) / 2));
    const x0 = width < 0 ? x + width : x;
    const y0 = height < 0 ? y + height : y;
    const aw = Math.abs(width);
    const ah = Math.abs(height);

    this.moveTo(x0 + rx, y0);
    this.lineTo(x0 + aw - rx, y0);
    this.quadraticCurveTo(x0 + aw, y0, x0 + aw, y0 + rx);
    this.lineTo(x0 + aw, y0 + ah - rx);
    this.quadraticCurveTo(x0 + aw, y0 + ah, x0 + aw - rx, y0 + ah);
    this.lineTo(x0 + rx, y0 + ah);
    this.quadraticCurveTo(x0, y0 + ah, x0, y0 + ah - rx);
    this.lineTo(x0, y0 + rx);
    this.quadraticCurveTo(x0, y0, x0 + rx, y0);
    this.closePath();
  };
}

createRoot(document.getElementById('root')!).render(<App />);

interface CapacitorWindow extends Window {
  Capacitor?: {
    isNativePlatform?: () => boolean;
  };
}

// Register offline Service Worker only in production web mode (never in dev or Capacitor native builds)
if (typeof window !== 'undefined' && import.meta.env.PROD && 'serviceWorker' in navigator) {
  const capWindow = window as CapacitorWindow;
  const isCapacitorNative = Boolean(capWindow.Capacitor?.isNativePlatform?.());
  const isWebProtocol =
    window.location.protocol === 'https:' || window.location.protocol === 'http:';

  if (!isCapacitorNative && isWebProtocol) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('./sw.js').catch(() => {
        // Ignore registration failure on unsupported or restricted hosts
      });
    });
  }
}
