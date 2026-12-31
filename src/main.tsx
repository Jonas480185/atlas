import { createRoot } from 'react-dom/client';
import '@fontsource-variable/archivo/wdth.css';
import '@fontsource-variable/archivo/wdth-italic.css';
import './ui/styles.css';
import { App } from './ui/App';
import './ui/actions.css';
import './ui/dials.css';
import './ui/markets.css';
import './ui/time.css';
import './ui/compact.css';
import './ui/terminal.css';
import './ui/workspace.css';
import './ui/flight.css';
import './ui/research.css';
import './ui/desk.css';
import './ui/cartography.css';
import './ui/scenarios.css';
import * as store from './ui/store';

createRoot(document.getElementById('root')!).render(<App />);
if (import.meta.env.DEV) Object.assign(window, { S: store }); // handle for inspection scripts
