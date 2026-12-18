// Short confirmation at the bottom of the analysis after saving or deleting ("Tag gespeichert").
import { ref } from 'vue';

export const toastText = ref('');
let timer = 0;

export function showToast(text: string): void {
  toastText.value = text;
  window.clearTimeout(timer);
  timer = window.setTimeout(() => { toastText.value = ''; }, 2600);
}
