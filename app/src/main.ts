import { createApp } from 'vue';
import App from './App.vue';
import './style.css';
import { vHint } from './hint';
import { vGlide } from './analysis/glide';
import { applyDarkMode, loadDarkMode } from './storage';

applyDarkMode(loadDarkMode());

// No pinch zoom in the phone app: Android follows the viewport tag in index.html,
// iOS Safari ignores it, so the pinch gesture itself is cancelled here.
document.addEventListener('gesturestart', (event) => event.preventDefault());
document.addEventListener('touchmove', (event) => { if (event.touches.length > 1) event.preventDefault(); }, { passive: false });

createApp(App).directive('hint', vHint).directive('glide', vGlide).mount('#app');

// loaded fine: a later broken update may reload once more (see index.html)
try { sessionStorage.removeItem('tt.reloaded'); } catch { /* ignore */ }
