function setup() {
  createCanvas(800, 500);
}

function draw() {
  if (lastAudioTime !== null) {
    readHand();
    updateTime();
  }

  background(shade(248));
  push();
  translate(width / 2, height / 2);
  scale(0.88);
  translate(-width / 2, -height / 2);
  drawTrails();
  drawWave();
  drawRingsAndBalls();
  drawTime(seconds);
  pop();

  drawHint();
}

async function mousePressed() {
  if (mouseX < 0 || mouseX > width || mouseY < 0 || mouseY > height) return;
  mouseAnchor = atan2(mouseY - height / 2, mouseX - width / 2);
  if (starting || lastAudioTime !== null) return;
  starting = true;
  try {
    await userStartAudio();
    startSound();
    lastAudioTime = getAudioContext().currentTime;
    triggerCrossings(0, 0, lastAudioTime);
    startCamera();
  } finally {
    starting = false;
  }
}

function mouseDragged() {
  if (lastAudioTime === null) return;
  const angle = atan2(mouseY - height / 2, mouseX - width / 2);
  mouseAnchor = trackTurn(angle, mouseAnchor);
}

let seconds = 0;
let speed = 1;
let lastTurn = 0;
let stringStretch = 0;
const idleDelay = 2;
const maxSpeed = 40960000;
const fullTurnDistance = 12 * 2 * Math.PI;
let turnDistance = 0;
let trailFadeTime = -Infinity;
let ringStart = null;
let fadingRings = [];
let lastAudioTime = null;
let starting = false;
let trailStart = 0;
let flash = 0;
let mouseAnchor = null;

function updateTime() {
  const now = getAudioContext().currentTime;
  const elapsed = now - lastAudioTime;
  const idleSeconds = Math.min(elapsed, Math.max(0, now - lastTurn - idleDelay));
  const wasFast = speed > 1;
  turnDistance = Math.max(0, turnDistance - idleSeconds);
  speed = speedFromTurn(turnDistance);
  updateVolume(now);

  const targetStretch = Math.log(speed) / Math.log(maxSpeed);
  stringStretch += (targetStretch - stringStretch) * (1 - Math.exp(-elapsed / 1.5));
  lastAudioTime = now;
  flash *= Math.exp(-elapsed / 1.25);
  const previous = seconds;
  seconds += elapsed * speed;
  if (wasFast && speed === 1) {
    trailFadeTime = now;
    ringStart = seconds;
  }
  fadingRings = fadingRings.filter(ring => now - ring.time < 5);
  const first = Math.max(Math.floor(previous) + 1, Math.ceil(seconds - speed * 0.15));
  triggerCrossings(first, seconds, now);
}

function speedFromTurn(distance) {
  const progress = distance / fullTurnDistance;
  return maxSpeed ** (0.24 * progress + 0.76 * progress ** 6);
}

function turnPaper(delta) {
  if (speed === 1 && delta <= 0) return;
  if (speed === 1) {
    fadingRings.push({ start: ringStart, end: seconds, time: getAudioContext().currentTime });
  }
  if (speed === 1 && lastAudioTime - trailFadeTime >= 5) trailStart = seconds;
  turnDistance = Math.min(fullTurnDistance, turnDistance + Math.abs(delta));
  speed = speedFromTurn(turnDistance);
  lastTurn = getAudioContext().currentTime;
}

function trackTurn(angle, anchor) {
  if (anchor === null) return angle;
  const delta = Math.atan2(Math.sin(angle - anchor), Math.cos(angle - anchor));
  if (Math.abs(delta) < 0.12) return anchor;
  if (Math.abs(delta) < 1.6) turnPaper(delta);
  return angle;
}

const volume = 0.018;
let highTone;
let nextHighTone = 0;
let chordGain, bassGain, overtoneGain;
let lastMixSpeed = 1;
let droneMix = 0;

class Chord {
  constructor(period, freqs) {
    this.period = period;
    this.freqs = freqs;
    this.sounds = [];
    this.hitTime = -Infinity;
    this.nextSoundTime = 0;
  }
  start() {
    for (const hz of this.freqs) {
      this.sounds.push(startNote(hz));
    }
  }
  play(now) {
    this.hitTime = now;
    if (droneMix === 1 || (speed > 1 && now < this.nextSoundTime)) return;
    const gap = speed === 1 ? 0.14 : 0;
    const duration = Math.max(0.1, this.period / speed);
    for (let i = 0; i < this.sounds.length; i++) {
      const delay = i * gap;
      playNote(this.sounds[i], now + delay, duration - delay, volume);
    }
    this.nextSoundTime = speed > 1 ? now + 0.1 : now;
  }
}

const chords = [
  new Chord(9, [130.813, 164.814, 783.991, 987.767]),
  new Chord(17, [146.832, 174.614, 880.000, 1046.502]),
  new Chord(19, [82.407, 97.999, 493.883, 587.330]),
  new Chord(47, [41.203, 51.913, 246.942, 311.127]),
  new Chord(53, [48.999, 61.735, 293.665, 349.228]),
  new Chord(65, [25.957, 30.868, 155.563, 184.997]),
  new Chord(67, [29.135, 34.648, 164.814, 207.652]),
];

function makeVolume(level, output) {
  const gain = getAudioContext().createGain();
  gain.gain.value = level;
  gain.connect(output);
  return gain;
}

function startTone(hz, level, output) {
  const tone = getAudioContext().createOscillator();
  tone.frequency.value = hz;
  tone.connect(makeVolume(level, output));
  tone.start();
}

function startSound() {
  const speakers = getAudioContext().destination;
  chordGain = makeVolume(1, speakers);
  bassGain = makeVolume(0, speakers);
  overtoneGain = makeVolume(0, speakers);

  startTone(40, 0.11, bassGain);
  startTone(80, 0.035, bassGain);
  startTone(2560, 0.012, overtoneGain);
  startTone(3840, 0.008, overtoneGain);
  startTone(5120, 0.005, overtoneGain);
  startTone(7680, 0.002, overtoneGain);

  for (const chord of chords) chord.start();
  highTone = startNote(3136);
}

function startNote(hz) {
  const sound = new p5.Oscillator('sine');
  sound.freq(hz);
  sound.amp(0);
  sound.disconnect();
  sound.connect(chordGain);
  sound.start();
  return sound;
}

function playNote(sound, when, duration, level) {
  const gain = sound.amp();
  gain.cancelScheduledValues(when);
  gain.setValueAtTime(level, when);
  gain.linearRampToValueAtTime(0, when + duration);
}

function updateVolume(now) {
  if (speed === lastMixSpeed) return;
  const bass = fadeBetween(speed, 100, 2000);
  const overtones = fadeBetween(speed, 1000, 100000);
  droneMix = (bass + overtones) / 2;
  bassGain.gain.setTargetAtTime(bass, now, 0.08);
  overtoneGain.gain.setTargetAtTime(overtones, now, 0.08);
  chordGain.gain.setTargetAtTime(1 - droneMix, now, 0.08);
  lastMixSpeed = speed;
}

function fadeBetween(value, start, end) {
  const t = Math.max(0, Math.min(1, Math.log(value / start) / Math.log(end / start)));
  return smoothFade(t);
}

function smoothFade(t) {
  return t * t * (3 - 2 * t);
}

function commonPeriod(a, b) {
  let seconds = a;
  while (seconds % b !== 0) seconds += a;
  return seconds;
}

function crossed(period, first, end) {
  const nextHit = Math.ceil(first / period) * period;
  return nextHit <= end;
}

function triggerCrossings(first, end, now) {
  let together = false;
  for (let i = 0; i < chords.length; i++) {
    const chord = chords[i];
    if (!crossed(chord.period, first, end)) continue;
    chord.play(now);
    for (let j = 0; j < i; j++) {
      const repeat = commonPeriod(chord.period, chords[j].period);
      if (crossed(repeat, first, end)) together = true;
    }
  }
  if (together) {
    flash = 1;
    if (droneMix < 1 && now >= nextHighTone) {
      playNote(highTone, now, 0.35, 0.012);
      nextHighTone = now + 0.1;
    }
  }
}

const ringSpacing = 30;

function shade(gray) {
  return gray + (255 - 2 * gray) * flash;
}

function ballAngle(time, period) {
  const fraction = (time % period) / period;
  return TWO_PI * fraction - HALF_PI;
}

function drawRingsAndBalls() {
  for (let i = 0; i < chords.length; i++) {
    const radius = ringSpacing * (i + 1);
    const angle = ballAngle(seconds, chords[i].period);
    noFill();
    for (const ring of fadingRings) {
      const opacity = 1 - (lastAudioTime - ring.time) / 5;
      drawRing(radius, chords[i].period, ring.start, ring.end, opacity);
    }
    if (speed === 1) drawRing(radius, chords[i].period, ringStart, seconds, 1);
    noStroke();
    fill(shade(20));
    circle(width / 2 + radius * cos(angle), height / 2 + radius * sin(angle), 9);
  }
}

function drawRing(radius, period, start, end, opacity) {
  stroke(shade(180), 255 * opacity);
  if (start === null || end - start >= period) {
    circle(width / 2, height / 2, radius * 2);
  } else if (end > start) {
    const angle = ballAngle(start, period);
    const sweep = TWO_PI * (end - start) / period;
    arc(width / 2, height / 2, radius * 2, radius * 2, angle, angle + sweep);
  }
}

function drawTrails() {
  let opacity = 1;
  if (speed === 1) {
    const remaining = 1 - (lastAudioTime - trailFadeTime) / 5;
    if (remaining <= 0) return;
    opacity = smoothFade(remaining);
  }
  const history = Math.min(seconds - trailStart, 44);
  noFill();

  for (let i = 0; i < chords.length; i++) {
    const radius = ringSpacing * (i + 1);
    const period = chords[i].period;
    const segment = speed === 1 ? 0.5 : 2;
    for (let start = 0; start < history; start += segment) {
      const ink = speed === 1 ? Math.min(1, 1 - (seconds - start - ringStart) / 5) : 1;
      stroke(shade(58), 155 * opacity * ink * (1 - start / 44) ** 1.5);
      beginShape();
      for (let step = 0; step <= segment * 10; step++) {
        const age = Math.min(start + step / 10, history);
        const angle = ballAngle(seconds - age, period);
        vertex(width / 2 + radius * cos(angle) - age * 16, height / 2 + radius * sin(angle));
        if (age === history) break;
      }
      endShape();
    }
  }
}

function drawWave() {
  const dots = [];
  const top = height / 2 - ringSpacing * chords.length;
  const bottom = height / 2 - ringSpacing + 100 * stringStretch;
  const time = millis() / 1400;

  for (let y = top; y <= bottom; y += 2) {
    let x = width / 2 + 12 * (noise(y * 0.045, time) - 0.5);
    for (let i = 0; i < chords.length; i++) {
      const age = lastAudioTime - chords[i].hitTime;
      const hitY = height / 2 - ringSpacing * (i + 1);
      const distance = Math.abs(y - hitY);
      if (age < 0.4 && distance < ringSpacing) {
        x += 6 * sin(PI * age / 0.4) * (1 - distance / ringSpacing);
      }
    }
    dots.push({ x, y });
  }

  const red = Math.min(1, (speed - 1) * 2);
  push();
  stroke(shade(80 + 145 * red), shade(80 - 45 * red), shade(80 - 36 * red));
  strokeWeight(1.6);
  for (const dot of dots) point(dot.x, dot.y);
  pop();
}

const thousandYears = 1000 * 365.2425 * 24 * 60 * 60;

function timeColumns(seconds) {
  const columns = [];
  for (const chord of chords) {
    const parts = (seconds / chord.period).toFixed(2).split('.');
    columns.push(...(chord.period + 's×'));
    columns.push(parts[0]);
    columns.push(...('.' + parts[1] + ' = '));
  }

  const elapsed = seconds.toFixed(2).padStart(14, '0');
  const remaining = (thousandYears - seconds).toFixed(2).padStart(14);
  columns.push(...(elapsed + 's = ' + thousandYears.toFixed(2) + 's − ' + remaining + 's'));

  return columns;
}

function drawTime(seconds) {
  const columns = timeColumns(seconds);
  const radius = ringSpacing * chords.length + 13;
  const split = Math.round(columns.length / 4);
  const wind = turnDistance / fullTurnDistance;
  const time = millis() / 1000;

  function position(i, short) {
    const u = short ? (split - i) / split : (i - split) / (columns.length - split);
    const arc = short ? -HALF_PI : 3 * HALF_PI;
    const loose = Math.max(0, u - (1 - wind));
    const contact = arc * (u - loose);
    const tail = radius * arc * loose;
    const phase = Math.abs(arc) * u;
    const ripple = 10 + 7 * Math.sin(5 * phase - 2 * time) + 3 * Math.sin(9 * phase - 3 * time);
    const lift = (1 - Math.exp(-12 * wind)) * Math.sin(HALF_PI * u) * ripple;
    const arcX = (radius + lift) * Math.cos(contact) - tail * Math.sin(contact);
    const arcY = (radius + lift) * Math.sin(contact) + tail * Math.cos(contact);
    const length = short ? 230 : 590;
    const wave = 22 * Math.sin(8 * u - time * 2) + 8 * Math.sin(15 * u - time);
    const swing = Math.max(0, (wind - 0.1) / 0.9);
    const bend = smoothFade(swing);
    const x = arcX + bend * (radius - length * u - arcX);
    const y = arcY + bend * (u * ((short ? -68 : 90) + wave) - arcY);
    return [width / 2 + x, height / 2 + y];
  }

  noStroke();
  fill(shade(20));
  circle(width / 2 + radius, height / 2, 3);
  textAlign(CENTER, CENTER);
  textFont('monospace');
  textSize(10);
  for (let i = 0; i < columns.length; i++) {
    const short = i < split;
    const [x, y] = position(i + 0.5, short);
    const [nextX, nextY] = position(i + 0.6, short);
    const angle = Math.atan2(nextY - y, nextX - x);
    push();
    translate(x, y);
    rotate(angle);
    const column = columns[i];
    let yOffset = 0;
    for (let j = column.length - 1; j >= 0; j--) {
      text(column[j], 0, yOffset);
      yOffset -= 10;
    }
    pop();
  }
}

function drawHint() {
  noStroke();
  fill(shade(64));
  textSize(10);
  textAlign(LEFT, TOP);
  text(cameraStatus + '  ×' + speed.toFixed(1), 12, 10);
}

let camera, tracker;
let cameraStatus = 'Click the canvas to start';
let lastFrame = -1;
let lastDetection = 0;
let handAnchor = null;

async function startCamera() {
  cameraStatus = 'Connecting to camera…';
  try {
    const stream = await navigator.mediaDevices.getUserMedia({video: {facingMode:'user'}, audio:false});
    camera = document.createElement('video');
    camera.muted = true;
    camera.playsInline = true;
    camera.srcObject = stream;
    await camera.play();
    const base = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22-rc.20250304';
    const vision = await import(base + '/vision_bundle.mjs');
    const files = await vision.FilesetResolver.forVisionTasks(base + '/wasm');
    tracker = await vision.HandLandmarker.createFromOptions(files, {
      baseOptions: {modelAssetPath:'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task'},
      runningMode:'VIDEO', numHands:1
    });
    cameraStatus = 'Show your palm and turn clockwise';
  } catch (error) {
    if (camera && camera.srcObject) camera.srcObject.getTracks().forEach(track => track.stop());
    cameraStatus = 'Camera unavailable. Drag around the center.';
    console.warn(error.message);
  }
}

function readHand() {
  const now = performance.now();
  if (!tracker || now - lastDetection < 65 || camera.currentTime === lastFrame) return;
  lastFrame = camera.currentTime;
  lastDetection = now;
  const hand = tracker.detectForVideo(camera, now).landmarks[0];
  if (!hand) {
    handAnchor = null;
    cameraStatus = 'Show your palm and turn clockwise';
    return;
  }
  const dx = (hand[0].x - hand[9].x) * camera.videoWidth;
  const dy = (hand[9].y - hand[0].y) * camera.videoHeight;
  handAnchor = trackTurn(Math.atan2(dy, dx), handAnchor);
  cameraStatus = speed > 1 ? 'Turn your wrist back and forth to speed up' : 'Turn your wrist clockwise';
}
