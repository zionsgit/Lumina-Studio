const SAMPLE_INTERVAL = 125;
const ANALYSIS_WIDTH = 224;

function offsetColor(color, delta) {
  const channels = color.slice(1).match(/../g);
  return '#' + channels.map(channel => Math.max(0, Math.min(255, parseInt(channel, 16) + delta))
    .toString(16).padStart(2, '0')).join('');
}

export class ColorInfluence {
  constructor(overlay, note, playbackNote, getState, createProbe) {
    this.overlay = overlay;
    this.note = note;
    this.playbackNote = playbackNote;
    this.playing = true;
    this.getState = getState;
    this.createProbe = createProbe;
    this.sample = document.createElement('canvas');
    this.mask = document.createElement('canvas');
    this.readback = this.sample.getContext('2d', { willReadFrequently: true });
    this.maskContext = this.mask.getContext('2d');
    this.overlayContext = overlay.getContext('2d');
    this.revision = 0;
  }

  show(slot) {
    if (this.slot === slot) return;
    this.slot = slot;
    this.syncPlaybackNote();
    this.invalidate();
    if (slot !== undefined) this.schedule(45);
  }

  setPlaying(playing) {
    if (this.playing === playing) return;
    this.playing = playing;
    this.syncPlaybackNote();
    // Stop pending readbacks and release the probe before the next playback frame.
    if (playing) this.resetProbe();
    else this.schedule(0);
  }

  syncPlaybackNote() {
    this.playbackNote.hidden = !this.playing || this.slot === undefined;
  }

  resetProbe() {
    this.invalidate();
    this.probe?.dispose();
    this.probe = undefined;
    if (this.slot !== undefined) this.schedule(50);
  }

  invalidate() {
    this.revision++;
    clearTimeout(this.timer);
    this.timer = undefined;
    this.previousSample = undefined;
    this.overlay.hidden = true;
    this.note.hidden = true;
  }

  schedule(delay = SAMPLE_INTERVAL) {
    if (this.playing || this.timer !== undefined || this.slot === undefined) return;
    this.timer = setTimeout(() => {
      this.timer = undefined;
      if (!this.running) this.refresh();
    }, delay);
  }

  pixels(source) {
    this.readback.drawImage(source, 0, 0, this.sample.width, this.sample.height);
    return this.readback.getImageData(0, 0, this.sample.width, this.sample.height).data;
  }

  async refresh() {
    if (this.playing) return;
    const preview = this.getState();
    if (!preview) {
      this.overlay.hidden = true;
      this.note.hidden = true;
      this.previousSample = undefined;
      this.schedule();
      return;
    }
    const revision = this.revision;
    const key = [this.slot, preview.frame, preview.seed, preview.duration, preview.stretch,
      ...preview.colors, ...Object.values(preview.params), this.overlay.parentElement.clientWidth, this.overlay.parentElement.clientHeight].join('|');
    if (key === this.previousSample) {
      this.schedule();
      return;
    }

    this.running = true;
    try {
      if (!this.probe) this.probe = this.createProbe(preview);
      const { colors } = preview;
      const original = colors[this.slot];
      const lowColors = colors.slice();
      const highColors = colors.slice();
      lowColors[this.slot] = offsetColor(original, -42);
      highColors[this.slot] = offsetColor(original, 42);

      const lowFrame = await this.probe.render(preview, lowColors);
      if (revision !== this.revision || !lowFrame) return;
      this.sample.width = ANALYSIS_WIDTH;
      this.sample.height = Math.max(1, Math.min(512, Math.round(ANALYSIS_WIDTH * lowFrame.height / lowFrame.width)));
      const low = this.pixels(lowFrame);
      const highFrame = await this.probe.render(preview, highColors);
      if (revision !== this.revision || !highFrame) return;
      const high = this.pixels(highFrame);
      this.paint(low, high);
      this.previousSample = key;
    } catch (error) {
      if (revision === this.revision) {
        this.overlay.hidden = true;
        this.probe?.dispose();
        this.probe = undefined;
        this.previousSample = key;
        console.warn('Color influence preview:', error);
      }
    } finally {
      this.running = false;
      this.schedule();
    }
  }

  paint(low, high) {
    this.mask.width = this.sample.width;
    this.mask.height = this.sample.height;
    const mask = this.maskContext.createImageData(this.mask.width, this.mask.height);
    let strongest = 0;
    for (let i = 0; i < low.length; i += 4) {
      const delta = Math.round((Math.abs(low[i] - high[i]) + Math.abs(low[i + 1] - high[i + 1]) +
        Math.abs(low[i + 2] - high[i + 2])) / 3);
      mask.data[i + 3] = delta;
      strongest = Math.max(strongest, delta);
    }
    this.note.hidden = strongest >= 2;
    if (strongest < 2) {
      this.overlay.hidden = true;
      return;
    }
    const threshold = Math.max(2, strongest * 0.08);
    const full = Math.max(threshold + 3, strongest * 0.55);
    for (let i = 3; i < mask.data.length; i += 4) {
      const weight = Math.max(0, Math.min(1, (mask.data[i] - threshold) / (full - threshold)));
      mask.data[i] = Math.round(255 * weight * weight * (3 - 2 * weight));
    }
    this.maskContext.putImageData(mask, 0, 0);

    this.overlay.hidden = false;
    const width = this.overlay.clientWidth;
    const height = this.overlay.clientHeight;
    const ratio = window.devicePixelRatio || 1;
    this.overlay.width = Math.max(1, Math.round(width * ratio));
    this.overlay.height = Math.max(1, Math.round(height * ratio));
    const ctx = this.overlayContext;
    ctx.scale(ratio, ratio);
    ctx.beginPath();
    for (let x = 0; x <= width + height; x += 15) {
      ctx.moveTo(x, 0);
      ctx.lineTo(x - height, height);
    }
    ctx.strokeStyle = 'rgba(255, 255, 252, .82)';
    ctx.lineWidth = 3.4;
    ctx.stroke();
    ctx.strokeStyle = 'rgba(10, 10, 10, .94)';
    ctx.lineWidth = 1.65;
    ctx.stroke();
    ctx.globalCompositeOperation = 'destination-in';
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(this.mask, 0, 0, width, height);
  }
}
