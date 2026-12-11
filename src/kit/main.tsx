import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { KitApp } from './KitApp';
import './kit.css';

if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) document.documentElement.classList.add('reduced');

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <KitApp />
  </StrictMode>,
);
