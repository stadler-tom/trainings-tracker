import { createApp } from 'vue';
import { installHeadingTips, vTip } from './tip';
import AnalysisApp from './AnalysisApp.vue';
import { vGlide } from './glide';
import { vCount } from './countUp';
// fonts ship with the page (no request to Google): Inter for text and tables, Barlow Condensed for titles and big numbers
import '@fontsource-variable/inter';
import '@fontsource/barlow-condensed/600.css';
import './analysis.css';

createApp(AnalysisApp).directive('glide', vGlide).directive('count', vCount).directive('tip', vTip).mount('#app');

// loaded fine: a later broken update may reload once more (see index.html)
try { sessionStorage.removeItem('tt.reloaded'); } catch { /* ignore */ }
installHeadingTips();
