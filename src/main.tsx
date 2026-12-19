import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import App from './App.tsx';
import { IslandOverlayApp } from './components/IslandOverlayApp.tsx';
import { QuickCaptureApp } from './components/QuickCaptureApp.tsx';

const windowParam = new URLSearchParams(window.location.search).get('window');
const isIslandWindow = windowParam === 'island';
const isQuickCaptureWindow = windowParam === 'quick-capture';

if (isIslandWindow || isQuickCaptureWindow) {
  document.documentElement.classList.add('island-overlay-body');
  document.body.classList.add('island-overlay-body');
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {isIslandWindow ? (
      <IslandOverlayApp />
    ) : isQuickCaptureWindow ? (
      <QuickCaptureApp />
    ) : (
      <App />
    )}
  </StrictMode>
);
