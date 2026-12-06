/* ==========================================================================
   ENTRY POINT: the first file the browser runs.
   Loads fonts + global styles, then mounts <App/> into index.html's #root.
   ========================================================================== */
import React from 'react';
import ReactDOM from 'react-dom/client';

// Font (bundled locally, so they work offline and need no Google request)
// IBM Plex Sans: the one typeface of the app (latin covers English + French)
import '@fontsource/ibm-plex-sans/latin-400.css';
import '@fontsource/ibm-plex-sans/latin-500.css';
import '@fontsource/ibm-plex-sans/latin-600.css';
import '@fontsource/ibm-plex-sans/latin-700.css';

import './styles/tokens.css';
import './styles/global.css';
import './i18n';
import { keepDesktopEngineAlive } from './lib/desktop';

keepDesktopEngineAlive(); // desktop app only: keeps its engine running while this window is open

import { App } from './App';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
