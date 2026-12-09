const sampleRate = 16000;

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

export async function voiceNote(parts: Blob[]) {
  const buffer = await new Blob(parts).arrayBuffer();
  if (!buffer.byteLength) throw new Error("The microphone recorded no audio. Try again.");
  const decoder = new OfflineAudioContext(1, 1, sampleRate);
  const audio = await decoder.decodeAudioData(buffer);
  const mono = new OfflineAudioContext(1, Math.max(1, Math.round(audio.duration * sampleRate)), sampleRate);
  const source = mono.createBufferSource();
  source.buffer = audio;
  source.connect(mono.destination);
  source.start();
  const rendered = await mono.startRendering();
  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  return new File([encodeVoiceWav(rendered.getChannelData(0), sampleRate)], `voice-${stamp}.wav`, { type: "audio/wav" });
}
