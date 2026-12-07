const drawingSize = 0.90;
const soundVolume = 0.8;
const turnsToTopSpeed = 12;
const maxSpeed = 40960000;

const ringSpacing = 30;
const fullTurnDistance = turnsToTopSpeed * 2 * Math.PI;
let chords = [];
let seconds = 0;
let speed = 1;
let turnDistance = 0;
let lastTurn = 0;
let lastAudioTime = null;
let starting = false;
let flash = 0;
let stringStretch = 0;
let trailStart = 0;
let trailFadeTime = -Infinity;
let ringStart = null;
let fadingRings = [];

function setup() {
  createCanvas(windowWidth, windowHeight);
  chords = [
    new Chord(9,  [130.813, 164.814, 783.991, 987.767]),
    new Chord(17, [146.832, 174.614, 880.000, 1046.502]),
    new Chord(19, [82.407, 97.999, 493.883, 587.330]),
    new Chord(47, [41.203, 51.913, 246.942, 311.127]),
    new Chord(53, [48.999, 61.735, 293.665, 349.228]),
    new Chord(65, [25.957, 30.868, 155.563, 184.997]),
    new Chord(67, [29.135, 34.648, 164.814, 207.652])
  ];
  for (let i = 0; i < chords.length; i++) {
    chords[i].radius = (i + 1) * ringSpacing;
  }
}

function draw() {
  if (lastAudioTime !== null) {
    readHand();
    updateTime();
    updateSound();
  }

  background(shade(248));
  push();
  translate(width / 2, height / 2);
  scale(drawingSize * min(width / 760, height / 550));
  drawScene();
  pop();

  noStroke();
  fill(shade(64));
  textSize(12);
  textAlign(LEFT, TOP);
  text(cameraStatus + '  ×' + speed.toFixed(1), 14, 12);
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
}

function keyPressed() {
  if (key === 'f' || key === 'F') fullscreen(!fullscreen());
}

async function mousePressed() {
  mouseAnchor = mouseAngle();
  if (starting || lastAudioTime !== null) return;
  starting = true;
  try {
    await userStartAudio();
    for (const chord of chords) chord.start();
    for (const hz of [40, 80, 2560, 3840, 5120, 7680]) {
      drone.push(sineTone(hz));
    }
    highNote = sineTone(3136);
    lastAudioTime = getAudioContext().currentTime;
    for (const chord of chords) chord.hitTime = lastAudioTime;
    flash = 1;
    lastChime = lastAudioTime;
    startCamera();
  } finally {
    starting = false;
  }
}

function turnPaper(change) {
  if (speed === 1) {
    if (change <= 0) return;
    fadingRings.push({start: ringStart, end: seconds, time: lastAudioTime});
    if (lastAudioTime - trailFadeTime >= 5) trailStart = seconds;
  }
  turnDistance = min(fullTurnDistance, turnDistance + abs(change));
  lastTurn = getAudioContext().currentTime;
  speed = turnSpeed();
}

function turnSpeed() {
  const turns = turnDistance / fullTurnDistance;
  return maxSpeed ** (0.24 * turns + 0.76 * turns ** 6);
}

function updateTime() {
  const now = getAudioContext().currentTime;
  const dt = now - lastAudioTime;
  const previous = seconds;
  const wasFast = speed > 1;
  if (now > lastTurn + 2) {
    turnDistance = max(0, turnDistance - min(dt, now - lastTurn - 2));
  }
  speed = turnSpeed();
  seconds += dt * speed;
  lastAudioTime = now;
  stringStretch = lerp(stringStretch, turnDistance / fullTurnDistance, min(1, dt));
  flash *= Math.exp(-dt / 1.25);

  if (wasFast && speed === 1) {
    trailFadeTime = now;
    ringStart = seconds;
  }
  while (fadingRings.length && now - fadingRings[0].time >= 5) fadingRings.shift();

  for (let i = 0; i < chords.length; i++) {
    const chord = chords[i];
    if (!crossed(chord.period, previous)) continue;
    chord.hitTime = now;
    for (let j = 0; j < i; j++) {
      if (crossed(chord.period * chords[j].period, previous)) {
        flash = 1;
        lastChime = now;
      }
    }
  }
}

function crossed(period, previous) {
  return floor(seconds / period) > floor(previous / period);
}

function ballAngle(time, period) {
  return TWO_PI * ((time % period) / period) - HALF_PI;
}

function shade(gray) {
  return lerp(gray, 255 - gray, flash);
}

class Chord {
  constructor(period, notes) {
    this.period = period;
    this.notes = notes;
    this.tones = [];
    this.hitTime = -Infinity;
  }

  start() {
    for (const hz of this.notes) this.tones.push(sineTone(hz));
  }

  play(level) {
    const age = seconds % this.period;
    let fade = 1 - age / this.period;
    if (this.period / speed < 0.12) fade = 0.65;
    for (let i = 0; i < this.tones.length; i++) {
      let amplitude = level * fade;
      if (speed === 1 && age < i * 0.14) amplitude = 0;
      this.tones[i].amp(amplitude, 0.025);
    }
  }
}

let drone = [];
let highNote;
let lastChime = -Infinity;

function sineTone(hz) {
  const tone = new p5.Oscillator('sine');
  tone.freq(hz);
  tone.amp(0);
  tone.start();
  return tone;
}

function fadeIn(start, end) {
  const amount = constrain(Math.log(speed / start) / Math.log(end / start), 0, 1);
  return amount * amount * (3 - 2 * amount);
}

function updateSound() {
  const bass = fadeIn(100, 2000);
  const high = fadeIn(1000, 100000);
  const chordLevel = soundVolume * (1 - (bass + high) / 2);
  for (const chord of chords) chord.play(0.018 * chordLevel);

  const levels = [0.11 * bass, 0.035 * bass, 0.012 * high, 0.008 * high, 0.005 * high, 0.002 * high];
  for (let i = 0; i < drone.length; i++) drone[i].amp(soundVolume * levels[i], 0.08);
  const chime = max(0, 1 - (lastAudioTime - lastChime) / 0.35);
  highNote.amp(0.012 * chordLevel * chime, 0.025);
}
