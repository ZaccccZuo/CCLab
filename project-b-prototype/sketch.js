const drawingSize = 0.9;
const soundVolume = 0.8;
const turnsToTopSpeed = 12;
const maxSpeed = 40960000;

let chords = [], drone = [];
let highNote, playing = false, starting = false;
let seconds = 0, speed = 1, turns = 0;
let lastTurn = 0, lastChime = -100, stretch = 0;
let ringStart = null, trailStart = 0, normalSince = -100;
let oldRings = [];
let hint = 'Click to play · F for fullscreen';
let camera, tracker, mouseAnchor, handAnchor;
let lastVideoTime = -1;

function setup() {
  createCanvas(windowWidth, windowHeight);
  textFont('monospace');
  chords = [
    new Chord(30, 9, [130.813, 164.814, 783.991, 987.767]),
    new Chord(60, 17, [146.832, 174.614, 880, 1046.502]),
    new Chord(90, 19, [82.407, 97.999, 493.883, 587.330]),
    new Chord(120, 47, [41.203, 51.913, 246.942, 311.127]),
    new Chord(150, 53, [48.999, 61.735, 293.665, 349.228]),
    new Chord(180, 65, [25.957, 30.868, 155.563, 184.997]),
    new Chord(210, 67, [29.135, 34.648, 164.814, 207.652])
  ];
}

function draw() {
  const now = millis() / 1000;
  if (playing) {
    readHand();
    updateTime(now);
    updateSound(now);
  }
  background(shade(248));
  push();
  translate(width / 2, height / 2);
  scale(drawingSize * height / 550);
  for (const chord of chords) chord.draw(now);
  drawString(now);
  drawTextRing(now);
  pop();
  noStroke();
  fill(shade(64));
  textSize(12);
  text(hint + '  ×' + speed.toFixed(1), 14, 22);
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
}

function keyPressed() {
  if (key.toLowerCase() === 'f') fullscreen(!fullscreen());
}

async function mousePressed() {
  mouseAnchor = mouseAngle();
  if (playing || starting) return;
  starting = true;
  try {
    await userStartAudio();
    for (const chord of chords) {
      for (const hz of chord.notes) chord.tones.push(sineTone(hz));
      chord.hit = millis() / 1000;
    }
    for (const hz of [40, 80, 2560, 3840, 5120, 7680]) drone.push(sineTone(hz));
    highNote = sineTone(3136);
    playing = true;
    lastChime = millis() / 1000;
    startCamera();
  } finally {
    starting = false;
  }
}

function updateTime(now) {
  const dt = deltaTime / 1000;
  const previous = seconds;
  const wasFast = speed > 1;
  if (now - lastTurn > 2) turns = max(0, turns - dt / TWO_PI);
  const progress = turns / turnsToTopSpeed;
  speed = maxSpeed ** (0.24 * progress + 0.76 * progress ** 6);
  seconds += dt * speed;
  stretch = lerp(stretch, progress, min(1, dt));
  if (wasFast && speed === 1) {
    normalSince = now;
    ringStart = seconds;
  }
  while (oldRings.length && now - oldRings[0].time >= 5) oldRings.shift();
  for (let i = 0; i < chords.length; i++) {
    const chord = chords[i];
    if (floor(seconds / chord.period) === floor(previous / chord.period)) continue;
    chord.hit = now;
    for (let j = 0; j < i; j++) {
      const together = chord.period * chords[j].period;
      if (floor(seconds / together) > floor(previous / together)) lastChime = now;
    }
  }
}

function shade(gray) {
  const flash = Math.exp(-(millis() / 1000 - lastChime) / 1.25);
  return lerp(gray, 255 - gray, flash);
}

function sineTone(hz) {
  const tone = new p5.Oscillator('sine');
  tone.freq(hz);
  tone.amp(0);
  tone.start();
  return tone;
}

function fadeIn(start, end) {
  const t = constrain(Math.log(speed / start) / Math.log(end / start), 0, 1);
  return t * t * (3 - 2 * t);
}

function updateSound(now) {
  const bass = fadeIn(100, 2000);
  const high = fadeIn(1000, 100000);
  const level = soundVolume * (1 - (bass + high) / 2);
  for (const chord of chords) chord.play(level);
  const levels = [0.11 * bass, 0.035 * bass, 0.012 * high, 0.008 * high, 0.005 * high, 0.002 * high];
  for (let i = 0; i < drone.length; i++) drone[i].amp(soundVolume * levels[i], 0.08);
  highNote.amp(0.012 * level * max(0, 1 - (now - lastChime) / 0.35), 0.025);
}

class Chord {
  constructor(radius, period, notes) {
    this.radius = radius;
    this.period = period;
    this.notes = notes;
    this.tones = [];
    this.hit = -100;
  }

  angle(time) {
    return TWO_PI * (time % this.period) / this.period - HALF_PI;
  }

  play(level) {
    const age = seconds % this.period;
    let fade = 1 - age / this.period;
    if (this.period / speed < 0.12) fade = 0.65;
    for (let i = 0; i < this.tones.length; i++) {
      let volume = 0.018 * level * fade;
      if (speed === 1 && age < i * 0.14) volume = 0;
      this.tones[i].amp(volume, 0.025);
    }
  }

  ring(start, end, fade) {
    const size = 2 * this.radius;
    noFill();
    stroke(shade(180), 255 * fade);
    if (start === null || end - start >= this.period) circle(0, 0, size);
    else if (end > start) arc(0, 0, size, size, this.angle(start), this.angle(end));
  }

  draw(now) {
    for (const old of oldRings) this.ring(old.start, old.end, 1 - (now - old.time) / 5);
    if (speed === 1) this.ring(ringStart, seconds, 1);
    const angle = this.angle(seconds);
    let x = this.radius * cos(angle);
    let y = this.radius * sin(angle);
    noStroke();
    fill(shade(20));
    circle(x, y, 9);
    let fade = 1;
    if (speed === 1) fade = max(0, 1 - (now - normalSince) / 5);
    if (fade === 0) return;
    for (let age = 0.25; age <= min(44, seconds - trailStart); age += 0.25) {
      const past = this.angle(seconds - age);
      const oldX = this.radius * cos(past) - 16 * age;
      const oldY = this.radius * sin(past);
      stroke(shade(58), 155 * fade * (1 - age / 44) * min(1, fade + age / 5));
      line(x, y, oldX, oldY);
      x = oldX;
      y = oldY;
    }
  }
}

function drawString(now) {
  const dots = [];
  for (let y = -210; y <= -30 + 100 * stretch; y += 2) {
    let x = 12 * (noise(y * 0.045, now / 1.4) - 0.5);
    for (const chord of chords) {
      const age = now - chord.hit;
      const distance = abs(y + chord.radius);
      if (age < 0.4 && distance < 30) x += 6 * sin(PI * age / 0.4) * (1 - distance / 30);
    }
    dots.push({x, y});
  }
  const red = min(1, 2 * (speed - 1));
  stroke(shade(80 + 145 * red), shade(80 - 45 * red), shade(80 - 36 * red));
  strokeWeight(1.6);
  for (const dot of dots) point(dot.x, dot.y);
  strokeWeight(1);
}

function timeColumns() {
  const columns = [];
  for (const chord of chords) {
    const parts = (seconds / chord.period).toFixed(2).split('.');
    for (const letter of chord.period + 's×') columns.push(letter);
    columns.push(parts[0]);
    for (const letter of '.' + parts[1] + ' = ') columns.push(letter);
  }
  const total = 1000 * 365.2425 * 24 * 60 * 60;
  const elapsed = seconds.toFixed(2).padStart(14, '0');
  const remaining = (total - seconds).toFixed(2).padStart(14);
  const ending = elapsed + 's = ' + total.toFixed(2) + 's − ' + remaining + 's';
  for (const letter of ending) columns.push(letter);
  return columns;
}

function ribbonPoint(index, count, now) {
  const split = round(count / 4);
  const short = index < split;
  const along = short ? (split - index) / split : (index - split) / (count - split);
  const arcSize = short ? -HALF_PI : 3 * HALF_PI;
  const wind = turns / turnsToTopSpeed;
  const attached = min(along, 1 - wind);
  const angle = arcSize * attached;
  const tail = 223 * arcSize * (along - attached);
  const wave = sin(5 * arcSize * along - 2 * now);
  const radius = 223 + min(1, 8 * wind) * along * (10 + 8 * wave);
  const x = radius * cos(angle) - tail * sin(angle);
  const y = radius * sin(angle) + tail * cos(angle);
  const tipX = short ? -7 : -367;
  const tipY = short ? -68 : 90;
  const bend = max(0, (wind - 0.1) / 0.9) ** 2;
  const ribbonX = lerp(223, tipX, along);
  const ribbonY = along * (tipY + 22 * wave);
  return {x: lerp(x, ribbonX, bend), y: lerp(y, ribbonY, bend)};
}

function drawTextRing(now) {
  const columns = timeColumns();
  noStroke();
  fill(shade(20));
  circle(223, 0, 3);
  textAlign(CENTER, CENTER);
  textSize(10);
  for (let i = 0; i < columns.length; i++) {
    const here = ribbonPoint(i + 0.5, columns.length, now);
    const next = ribbonPoint(i + 0.6, columns.length, now);
    push();
    translate(here.x, here.y);
    rotate(atan2(next.y - here.y, next.x - here.x));
    const digits = columns[i];
    let offset = 0;
    for (let j = digits.length - 1; j >= 0; j--) {
      text(digits[j], 0, offset);
      offset -= 10;
    }
    pop();
  }
}

function mouseAngle() {
  return atan2(mouseY - height / 2, mouseX - width / 2);
}

function mouseDragged() {
  if (playing) mouseAnchor = followTurn(mouseAngle(), mouseAnchor);
}

function followTurn(angle, previous) {
  if (previous == null) return angle;
  let change = angle - previous;
  if (change > PI) change -= TWO_PI;
  if (change < -PI) change += TWO_PI;
  if (abs(change) < 0.12) return previous;
  if (abs(change) > 1.6 || (turns === 0 && change < 0)) return angle;
  const now = millis() / 1000;
  if (turns === 0) {
    oldRings.push({start: ringStart, end: seconds, time: now});
    if (now - normalSince >= 5) trailStart = seconds;
  }
  turns = min(turnsToTopSpeed, turns + abs(change) / TWO_PI);
  lastTurn = now;
  return angle;
}

async function startCamera() {
  hint = 'Connecting to camera…';
  try {
    camera = document.createElement('video');
    camera.muted = true;
    camera.srcObject = await navigator.mediaDevices.getUserMedia({video: true});
    await camera.play();
    const library = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22-rc.20250304';
    const vision = await import(library + '/vision_bundle.mjs');
    const files = await vision.FilesetResolver.forVisionTasks(library + '/wasm');
    tracker = await vision.HandLandmarker.createFromOptions(files, {
      baseOptions: {modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task'},
      runningMode: 'VIDEO', numHands: 1
    });
    hint = 'Show your palm and turn clockwise';
  } catch {
    if (camera.srcObject) {
      for (const track of camera.srcObject.getTracks()) track.stop();
    }
    hint = 'Drag around the center to speed up';
  }
}

function readHand() {
  if (!tracker || camera.currentTime - lastVideoTime < 0.065) return;
  lastVideoTime = camera.currentTime;
  const hand = tracker.detectForVideo(camera, performance.now()).landmarks[0];
  if (!hand) {
    handAnchor = null;
    hint = 'Show your palm and turn clockwise';
    return;
  }
  const wrist = hand[0];
  const knuckle = hand[9];
  const dx = (wrist.x - knuckle.x) * camera.videoWidth;
  const dy = (knuckle.y - wrist.y) * camera.videoHeight;
  handAnchor = followTurn(atan2(dy, dx), handAnchor);
  hint = speed > 1 ? 'Turn your wrist back and forth to speed up' : 'Turn clockwise to speed up';
}
