// Web Audio 音效 —— 无需任何音频资源文件，全部实时合成
let ac = null
let master = null
let enabled = true
let volume = 70

function ensure() {
  if (!ac) {
    const Ctor = window.AudioContext || window.webkitAudioContext
    if (!Ctor) return null
    ac = new Ctor()
    master = ac.createGain()
    master.gain.value = volume / 100
    master.connect(ac.destination)
  }
  if (ac.state === 'suspended') ac.resume()
  return ac
}

export function initAudio() {
  ensure()
}

export function setVolume(v) {
  volume = v
  if (master) master.gain.value = v / 100
}

export function setEnabled(v) {
  enabled = v
}

function tone(freq, dur, type = 'sine', vol = 0.2, delay = 0, glideTo = null) {
  if (!enabled || !master || !ac) return
  const t0 = ac.currentTime + delay
  const osc = ac.createOscillator()
  const gain = ac.createGain()
  osc.type = type
  osc.frequency.setValueAtTime(freq, t0)
  if (glideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(1, glideTo), t0 + dur)
  gain.gain.setValueAtTime(vol, t0)
  gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur)
  osc.connect(gain)
  gain.connect(master)
  osc.start(t0)
  osc.stop(t0 + dur + 0.03)
}

export const sounds = {
  hit() {
    tone(920, 0.06, 'square', 0.16)
    tone(1380, 0.09, 'sine', 0.12)
  },
  miss() {
    tone(150, 0.11, 'sawtooth', 0.11)
  },
  count() {
    tone(520, 0.09, 'sine', 0.22)
  },
  go() {
    tone(1040, 0.18, 'sine', 0.28)
  },
  end() {
    tone(660, 0.12, 'sine', 0.22)
    tone(440, 0.26, 'sine', 0.22, 0.12)
  },
}
