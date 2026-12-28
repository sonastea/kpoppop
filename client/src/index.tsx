import { createRoot } from 'react-dom/client';
import App from './App';
import './index.css';
import { reloadWhenOutdated } from 'utils/reloadWhenOutdated';

reloadWhenOutdated();

const container = document.getElementById('root') as HTMLElement;
const root = createRoot(container);
root.render(<App />);

// For names in Korean. Only the letters that are on the page download, but the list of which file has
// which ones is larger than the rest of the CSS, so nothing waits for it.
import('@fontsource/black-han-sans/index.css').catch(() => {});
