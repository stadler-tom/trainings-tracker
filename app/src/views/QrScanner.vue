<script setup lang="ts">
// Camera overlay that reads the setup QR code shown by "Handy verbinden" in the sheet.
import { onBeforeUnmount, onMounted, ref } from 'vue';
import { parseSetupLink } from '../storage';

const emit = defineEmits<{ found: [link: string]; close: [] }>();

const video = ref<HTMLVideoElement | null>(null);
const error = ref('');
const wrongCode = ref(false);
let stream: MediaStream | null = null;
let frame = 0;
let stopped = false;

function stop() {
  stopped = true;
  cancelAnimationFrame(frame);
  stream?.getTracks().forEach((track) => track.stop());
  stream = null;
}

onMounted(async () => {
  if (!navigator.mediaDevices?.getUserMedia) {
    error.value = 'Dieses Gerät erlaubt hier keine Kamera. Bitte den Link aus dem Sheet einfügen.';
    return;
  }
  try {
    const [{ default: jsQR }, media] = await Promise.all([
      import('jsqr'),   // loaded only when scanning, keeps the app small
      navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' }, audio: false }),
    ]);
    if (stopped) { media.getTracks().forEach((track) => track.stop()); return; }
    stream = media;
    const el = video.value!;
    el.srcObject = media;
    await el.play();
    const canvas = document.createElement('canvas');
    const context = canvas.getContext('2d', { willReadFrequently: true })!;
    const scan = () => {
      if (stopped) return;
      if (el.videoWidth) {
        const scale = Math.min(1, 640 / el.videoWidth);   // smaller picture: faster on older phones
        canvas.width = Math.round(el.videoWidth * scale);
        canvas.height = Math.round(el.videoHeight * scale);
        context.drawImage(el, 0, 0, canvas.width, canvas.height);
        const image = context.getImageData(0, 0, canvas.width, canvas.height);
        const code = jsQR(image.data, image.width, image.height, { inversionAttempts: 'dontInvert' });
        if (code?.data) {
          if (parseSetupLink(code.data)) {
            stop();
            emit('found', code.data);
            return;
          }
          wrongCode.value = true;
        }
      }
      frame = requestAnimationFrame(scan);
    };
    scan();
  } catch (e) {
    const denied = e instanceof DOMException && (e.name === 'NotAllowedError' || e.name === 'SecurityError');
    error.value = denied
      ? 'Kamera nicht erlaubt. In den Einstellungen des Handys die Kamera für diese App bzw. den Browser erlauben, oder den Link einfügen.'
      : 'Kamera konnte nicht gestartet werden. Bitte den Link aus dem Sheet einfügen.';
  }
});

onBeforeUnmount(stop);
</script>

<template>
  <div class="backdrop" role="dialog" aria-modal="true" aria-label="QR-Code scannen">
    <div class="scanner">
      <p v-if="error" class="message error">{{ error }}</p>
      <template v-else>
        <div class="view">
          <video ref="video" playsinline muted autoplay></video>
          <div class="frame" aria-hidden="true"></div>
        </div>
        <p class="hint">Den QR-Code aus „Handy verbinden“ im Sheet in den Rahmen halten.</p>
        <p v-if="wrongCode" class="message error">Das ist kein Einrichtungs-Code aus dem Sheet.</p>
      </template>
      <button class="big" @click="emit('close')">Abbrechen</button>
    </div>
  </div>
</template>

<style scoped>
.backdrop { position: fixed; inset: 0; z-index: 30; background: #000; display: flex; justify-content: center; }
.scanner { width: 100%; max-width: 560px; display: flex; flex-direction: column; gap: 12px;
  padding: calc(env(safe-area-inset-top) + 16px) 16px calc(env(safe-area-inset-bottom) + 16px); color: #fff; }
.view { position: relative; flex: 1; min-height: 0; border-radius: var(--radius); overflow: hidden; background: #111; }
video { width: 100%; height: 100%; object-fit: cover; display: block; }
.frame { position: absolute; top: 50%; left: 50%; width: min(65vw, 260px); aspect-ratio: 1; transform: translate(-50%, -50%);
  border: 3px solid #fff; border-radius: 16px; box-shadow: 0 0 0 9999px rgb(0 0 0 / 35%); }
.hint { margin: 0; text-align: center; }
.message { margin: 0; }
</style>
