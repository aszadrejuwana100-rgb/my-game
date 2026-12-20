import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import './index.css';
import { initSecurityShield } from './security/antiCheat';

initSecurityShield();

createRoot(document.getElementById('root')!).render(<App />);
