import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { store } from './store/store';
import { App } from './ui/App';
import './print/print.css';

void store.start();
createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
