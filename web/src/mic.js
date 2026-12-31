/** Hands the microphone over in pieces of a hundredth of a second. Runs where sound is made, so a busy page never drops any. */
registerProcessor(
  "mic",
  class extends AudioWorkletProcessor {
    #part = new Float32Array(480);
    #n = 0;
    process([[ch] = []]) {
      if (!ch) return true;
      for (let i = 0; i < ch.length; i++) {
        this.#part[this.#n++] = ch[i];
        if (this.#n === 480) {
          this.port.postMessage(this.#part, [this.#part.buffer]);
          this.#part = new Float32Array(480);
          this.#n = 0;
        }
      }
      return true;
    }
  },
);
