import { createApp } from 'vue';
import AnalysisApp from './AnalysisApp.vue';
import { vGlide } from './glide';
import './analysis.css';

createApp(AnalysisApp).directive('glide', vGlide).mount('#app');

// loaded fine: a later broken update may reload once more (see index.html)
try { sessionStorage.removeItem('tt.reloaded'); } catch { /* ignore */ }
