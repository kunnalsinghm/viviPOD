import { createRoot } from 'react-dom/client';
import App from './App';
import Admin from './Admin';
import './styles.css';

if (import.meta.env.PROD && 'serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js');
createRoot(document.getElementById('root')!).render(location.pathname.startsWith('/admin') ? <Admin /> : <App />);
