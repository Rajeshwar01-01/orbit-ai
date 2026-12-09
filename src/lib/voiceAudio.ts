export const voiceSampleRate = 16000;

export async function openMicrophone(signal: AbortSignal) {
  if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia || !window.AudioWorkletNode) {
    throw new Error("Recording needs microphone access in a browser on HTTPS or localhost.");
  }
  const context = new AudioContext();
  const resume = context.resume().catch(() => {});
  let stream: MediaStream | undefined;
  let node: AudioWorkletNode | undefined;
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    signal.removeEventListener("abort", close);
    stream?.getTracks().forEach(track => track.stop());
    node?.disconnect();
    node?.port.close();
    void context.close().catch(() => {});
  };
  signal.addEventListener("abort", close, { once: true });
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
    if (signal.aborted) {
      stream.getTracks().forEach(track => track.stop());
      signal.throwIfAborted();
    }
    await Promise.all([resume, context.audioWorklet.addModule(new URL("orbit-microphone.js", document.baseURI))]);
    signal.throwIfAborted();
    if (context.state !== "running") throw new Error("Audio is paused by the browser. Click the microphone again.");
    const source = context.createMediaStreamSource(stream);
    const recorder = new AudioWorkletNode(context, "orbit-microphone", { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1] });
    node = recorder;
    const chunks: Float32Array[] = [];
    let finish: (() => void) | undefined;
    recorder.port.onmessage = ({ data }: MessageEvent<Float32Array | null>) => {
      if (data === null) finish?.();
      else chunks.push(data);
    };
    source.connect(recorder).connect(context.destination);
    return {
      close,
      async samples() {
        await new Promise<void>(resolve => {
          const timer = setTimeout(() => resolve(), 350);
          finish = () => { clearTimeout(timer); resolve(); };
          recorder.port.postMessage("flush");
        });
        close();
        signal.throwIfAborted();
        const count = chunks.reduce((sum, chunk) => sum + chunk.length, 0);
        if (count < context.sampleRate / 5) throw new Error("No audio was captured. Check your input device and try again.");
        if (context.sampleRate === voiceSampleRate) {
          const samples = new Float32Array(count);
          let offset = 0;
          for (const chunk of chunks) { samples.set(chunk, offset); offset += chunk.length; }
          return samples;
        }
        const render = new OfflineAudioContext(1, Math.ceil(count * voiceSampleRate / context.sampleRate), voiceSampleRate);
        const audio = render.createBuffer(1, count, context.sampleRate);
        let offset = 0;
        const channel = audio.getChannelData(0);
        for (const chunk of chunks) { channel.set(chunk, offset); offset += chunk.length; }
        const input = render.createBufferSource();
        input.buffer = audio;
        input.connect(render.destination);
        input.start();
        return (await render.startRendering()).getChannelData(0).slice();
      },
    };
  } catch (error) {
    close();
    throw error;
  }
}

export function encodeVoiceWav(samples: Float32Array, rate: number) {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const wav = new DataView(buffer);
  const label = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i++) wav.setUint8(offset + i, value.charCodeAt(i));
  };
  label(0, "RIFF");
  wav.setUint32(4, buffer.byteLength - 8, true);
  label(8, "WAVE");
  label(12, "fmt ");
  wav.setUint32(16, 16, true);
  wav.setUint16(20, 1, true);
  wav.setUint16(22, 1, true);
  wav.setUint32(24, rate, true);
  wav.setUint32(28, rate * 2, true);
  wav.setUint16(32, 2, true);
  wav.setUint16(34, 16, true);
  label(36, "data");
  wav.setUint32(40, samples.length * 2, true);
  samples.forEach((sample, index) => {
    const value = Math.max(-1, Math.min(1, sample));
    wav.setInt16(44 + index * 2, value < 0 ? value * 32768 : value * 32767, true);
  });
  return buffer;
}

export async function decodeVoiceFile(file: File) {
  const buffer = await file.arrayBuffer();
  if (!buffer.byteLength) throw new Error("The audio file is empty.");
  const decoder = new OfflineAudioContext(1, 1, voiceSampleRate);
  const audio = await decoder.decodeAudioData(buffer);
  if (audio.duration > 150) throw new Error("Choose an audio clip up to 2 minutes and 30 seconds.");
  const mono = new OfflineAudioContext(1, Math.max(1, Math.round(audio.duration * voiceSampleRate)), voiceSampleRate);
  const source = mono.createBufferSource();
  source.buffer = audio;
  source.connect(mono.destination);
  source.start();
  return (await mono.startRendering()).getChannelData(0);
}

export function voiceNote(samples: Float32Array) {
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  return new File([encodeVoiceWav(samples, voiceSampleRate)], `voice-${stamp}.wav`, { type: "audio/wav" });
}
