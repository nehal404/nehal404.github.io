/**
 * Listens to the microphone for a moment and resolves true when the visitor blows into it.
 *
 * Blowing on a mic is loud, broadband noise, so a short run of loud frames is enough. The
 * microphone is only opened after the visitor clicks "Blow", is never recorded or sent
 * anywhere, and is switched off again as soon as this resolves.
 */
export async function listenForBlow({ timeout = 8000 } = {}) {
  if (!navigator.mediaDevices?.getUserMedia) return false;
  let stream;
  let ctx;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    ctx = new (window.AudioContext || window.webkitAudioContext)();
    const src = ctx.createMediaStreamSource(stream);
    const an = ctx.createAnalyser();
    an.fftSize = 1024;
    src.connect(an);
    const buf = new Float32Array(an.fftSize);
    const start = performance.now();
    let loud = 0;
    return await new Promise((resolve) => {
      const tick = () => {
        an.getFloatTimeDomainData(buf);
        let sum = 0;
        for (let i = 0; i < buf.length; i++) sum += buf[i] * buf[i];
        const rms = Math.sqrt(sum / buf.length);
        loud = rms > 0.12 ? loud + 1 : Math.max(0, loud - 1);
        if (loud >= 6) return resolve(true); // ~100 ms of blowing
        if (performance.now() - start > timeout) return resolve(false);
        requestAnimationFrame(tick);
      };
      tick();
    });
  } catch {
    return false;
  } finally {
    stream?.getTracks().forEach((t) => t.stop());
    ctx?.close();
  }
}
