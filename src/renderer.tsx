import './shared/renderer-logger';
import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './renderer/App';

const rootEl = document.getElementById('root');
if (!rootEl) throw new Error('Root element not found');
const root = createRoot(rootEl);
root.render(<App />);
