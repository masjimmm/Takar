import { createRoot } from 'react-dom/client';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { GasAuthBridge } from './components/GasAuthBridge.tsx';
import './index.css';

const isGasAuthBridge =
  typeof window !== 'undefined' &&
  new URLSearchParams(window.location.search).get('gas_auth') === '1';

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    {isGasAuthBridge ? <GasAuthBridge /> : <App />}
  </ErrorBoundary>
);
