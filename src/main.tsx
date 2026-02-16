import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './safe-area.css';

// Capacitor Preferences plugin is auto-registered via @capacitor/preferences import
// in connectionStore.ts. No additional registration needed for web or native.

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
);
