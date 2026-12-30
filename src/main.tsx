import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';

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
