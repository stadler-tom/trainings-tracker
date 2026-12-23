import { createApp } from 'vue';
import ImportApp from './ImportApp.vue';
import { vTip } from '../analysis/tip';
import { vCount } from '../analysis/countUp';
// same look as the analysis: its fonts, styles and colour scheme
import '@fontsource-variable/inter';
import '@fontsource/barlow-condensed/600.css';
import '../analysis/analysis.css';

createApp(ImportApp).directive('tip', vTip).directive('count', vCount).mount('#app');

// loaded fine: a later broken update may reload once more (see index.html)
try { sessionStorage.removeItem('tt.reloaded'); } catch { /* ignore */ }
