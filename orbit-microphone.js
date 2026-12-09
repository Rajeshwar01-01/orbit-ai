class OrbitMicrophone extends AudioWorkletProcessor {
  buffer = new Float32Array(4096);
  size = 0;
  stopped = false;

  constructor() {
    super();
    this.port.onmessage = () => {
      this.flush();
      this.stopped = true;
      this.port.postMessage(null);
    };
  }

  flush() {
    if (!this.size) return;
    const samples = this.buffer.slice(0, this.size);
    this.port.postMessage(samples, [samples.buffer]);
    this.size = 0;
  }

  process(inputs) {
    if (this.stopped) return false;
    const channel = inputs[0]?.[0];
    if (channel) {
      if (this.size + channel.length > this.buffer.length) this.flush();
      if (channel.length <= this.buffer.length) {
        this.buffer.set(channel, this.size);
        this.size += channel.length;
      } else {
        const chunk = channel.slice();
        this.port.postMessage(chunk, [chunk.buffer]);
      }
    }
    return true;
  }
}

registerProcessor("orbit-microphone", OrbitMicrophone);
