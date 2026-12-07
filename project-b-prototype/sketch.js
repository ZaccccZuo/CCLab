// Settings
const drawingSize = 0.76;
const soundVolume = 0.8;
const turnsToTopSpeed = 12;
const maxSpeed = 40960000;

let chords = [];
let drone = [];
let highNote;
let playing = false;

let seconds = 0;
let speed = 1;
let turns = 0;
let lastTurn = 0;
let lastChime = -100;
let stretch = 0;

let ringStart = null;
let trailStart = 0;
let normalSince = -100;
let oldRings = [];

let camera;
let tracker;
let mouseAnchor = null;
let handAnchor = null;
let lastVideoTime = -1;

function setup() {
  createCanvas(windowWidth, windowHeight);
  textFont('monospace');

  chords.push(new Chord(30, 9, [130.813, 164.814, 783.991, 987.767]));
  chords.push(new Chord(60, 17, [146.832, 174.614, 880, 1046.502]));
  chords.push(new Chord(90, 19, [82.407, 97.999, 493.883, 587.330]));
  chords.push(new Chord(120, 47, [41.203, 51.913, 246.942, 311.127]));
  chords.push(new Chord(150, 53, [48.999, 61.735, 293.665, 349.228]));
  chords.push(new Chord(180, 65, [25.957, 30.868, 155.563, 184.997]));
  chords.push(new Chord(210, 67, [29.135, 34.648, 164.814, 207.652]));
}

function draw() {
  if (!playing) {
    drawIntro();
    return;
  }

  let now = millis() / 1000;
  readHand();
  updateTime(now);
  updateSound(now);

  background(shade(248));

  push();
  strokeWeight(0.7);
  translate(width / 2, height / 2);
  scale(drawingSize * min(width, height) / 550);
  for (let i = 0; i < chords.length; i++) {
    chords[i].draw(now);
  }
  drawString(now);
  drawTextRing(now);
  pop();

  noStroke();
  fill(shade(64));
  textAlign(CENTER, BOTTOM);
  textSize(20);
  text('×' + speed.toFixed(1), width / 2, height - 22);
  textSize(11);
  text('Face your palm toward the screen and turn your wrist clockwise to speed up.', width / 2, height - 6);
}

function drawIntro() {
  background(255);
  noStroke();
  fill(20);
  textAlign(CENTER, CENTER);
  textSize(52);
  text('Post Post Rock', width / 2, height / 2 - 32);
  textSize(20);
  text('Zac Zuo', width / 2, height / 2 + 20);
  textSize(14);
  text('Please wear headphones', width / 2, height / 2 + 54);
  textSize(26);
  text('Click to start', width / 2, height - 54);
}

function windowResized() {
  resizeCanvas(windowWidth, windowHeight);
}

function mousePressed() {
  mouseAnchor = mouseAngle();
  if (playing) {
    return;
  }

  userStartAudio();
  let now = millis() / 1000;

  // Each chord has four notes.
  for (let i = 0; i < chords.length; i++) {
    for (let j = 0; j < chords[i].notes.length; j++) {
      chords[i].tones.push(sineTone(chords[i].notes[j]));
    }
    chords[i].hit = now;
  }

  // Start the fast-forward hum.
  let droneNotes = [40, 80, 2560, 3840, 5120, 7680];
  for (let i = 0; i < droneNotes.length; i++) {
    drone.push(sineTone(droneNotes[i]));
  }

  highNote = sineTone(3136);
  playing = true;
  lastChime = now;
  startCamera();
}

function updateTime(now) {
  let dt = deltaTime / 1000;
  let previous = seconds;
  let wasFast = speed > 1;

  // Slow down after two seconds without a turn.
  if (now - lastTurn > 2) {
    turns = max(0, turns - dt / TWO_PI);
  }

  let progress = turns / turnsToTopSpeed;
  speed = pow(maxSpeed, 0.24 * progress + 0.76 * pow(progress, 6));
  seconds = seconds + dt * speed;
  stretch = lerp(stretch, progress, min(1, dt));

  // Normal speed starts again.
  if (wasFast && speed == 1) {
    normalSince = now;
    ringStart = seconds;
  }

  // Remove rings after five seconds.
  let keep = [];
  for (let i = 0; i < oldRings.length; i++) {
    if (now - oldRings[i].time < 5) {
      keep.push(oldRings[i]);
    }
  }
  oldRings = keep;

  // Check which balls reach the top.
  for (let i = 0; i < chords.length; i++) {
    let chord = chords[i];
    if (floor(seconds / chord.period) == floor(previous / chord.period)) {
      continue;
    }
    chord.hit = now;

    // Flash when two balls reach the top together.
    for (let j = 0; j < i; j++) {
      let together = chord.period * chords[j].period;
      if (floor(seconds / together) > floor(previous / together)) {
        lastChime = now;
      }
    }
  }
}

// Flip the colors during a flash.
function shade(gray) {
  let flash = exp(-(millis() / 1000 - lastChime) / 1.25);
  return lerp(gray, 255 - gray, flash);
}

function sineTone(hz) {
  let tone = new p5.Oscillator('sine');
  tone.freq(hz);
  tone.amp(0);
  tone.start();
  return tone;
}

// Fade in as the speed rises.
function fadeIn(start, end) {
  let t = log(speed / start) / log(end / start);
  t = constrain(t, 0, 1);
  return t * t * (3 - 2 * t);
}

function updateSound(now) {
  let bass = fadeIn(100, 2000);
  let high = fadeIn(1000, 100000);
  let level = soundVolume * (1 - (bass + high) / 2);

  for (let i = 0; i < chords.length; i++) {
    chords[i].play(level);
  }

  let levels = [0.11 * bass, 0.035 * bass, 0.012 * high, 0.008 * high, 0.005 * high, 0.002 * high];
  for (let i = 0; i < drone.length; i++) {
    drone[i].amp(soundVolume * levels[i], 0.08);
  }

  let chime = max(0, 1 - (now - lastChime) / 0.35);
  highNote.amp(0.012 * level * chime, 0.025);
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
    let age = seconds % this.period;
    let fade = 1 - age / this.period;
    if (this.period / speed < 0.12) {
      fade = 0.65;
    }

    for (let i = 0; i < this.tones.length; i++) {
      let volume = 0.018 * level * fade;
      // Play one note at a time at normal speed.
      if (speed == 1 && age < i * 0.14) {
        volume = 0;
      }
      this.tones[i].amp(volume, 0.025);
    }
  }

  ring(start, end, fade) {
    let size = 2 * this.radius;
    noFill();
    stroke(shade(180), 255 * fade);
    if (start == null || end - start >= this.period) {
      circle(0, 0, size);
    } else if (end > start) {
      arc(0, 0, size, size, this.angle(start), this.angle(end));
    }
  }

  draw(now) {
    // Fade out the old rings.
    for (let i = 0; i < oldRings.length; i++) {
      let old = oldRings[i];
      this.ring(old.start, old.end, 1 - (now - old.time) / 5);
    }
    if (speed == 1) {
      this.ring(ringStart, seconds, 1);
    }

    // Draw the ball.
    let angle = this.angle(seconds);
    let x = this.radius * cos(angle);
    let y = this.radius * sin(angle);
    noStroke();
    fill(shade(20));
    circle(x, y, 9);

    // Draw its trail.
    let fade = 1;
    if (speed == 1) {
      fade = max(0, 1 - (now - normalSince) / 5);
    }
    if (fade == 0) {
      return;
    }

    let longest = min(44, seconds - trailStart);
    for (let age = 0.25; age <= longest; age += 0.25) {
      let past = this.angle(seconds - age);
      let oldX = this.radius * cos(past) - 16 * age;
      let oldY = this.radius * sin(past);
      stroke(shade(58), 155 * fade * (1 - age / 44) * min(1, fade + age / 5));
      line(x, y, oldX, oldY);
      x = oldX;
      y = oldY;
    }
  }
}

// Draw the moving string.
function drawString(now) {
  let red = min(1, 2 * (speed - 1));
  stroke(shade(80 + 145 * red), shade(80 - 45 * red), shade(80 - 36 * red));
  noFill();
  beginShape();

  for (let y = -210; y <= -30 + 100 * stretch; y += 2) {
    let x = 12 * (noise(y * 0.045, now / 1.4) - 0.5);
    for (let i = 0; i < chords.length; i++) {
      let age = now - chords[i].hit;
      let distance = abs(y + chords[i].radius);
      if (age < 0.4 && distance < 30) {
        x = x + 6 * sin(PI * age / 0.4) * (1 - distance / 30);
      }
    }
    vertex(x, y);
  }
  endShape();
}

// Add one letter at a time.
function addLetters(list, words) {
  for (let i = 0; i < words.length; i++) {
    list.push(words[i]);
  }
}

// Build the text around the ring.
function timeColumns() {
  let columns = [];
  for (let i = 0; i < chords.length; i++) {
    let parts = (seconds / chords[i].period).toFixed(2).split('.');
    addLetters(columns, chords[i].period + 's×');
    columns.push(parts[0]); // Stack the whole-number digits in one column.
    addLetters(columns, '.' + parts[1] + ' = ');
  }

  let total = 1000 * 365.2425 * 24 * 60 * 60;
  let elapsed = seconds.toFixed(2).padStart(14, '0');
  let remaining = (total - seconds).toFixed(2).padStart(14);
  addLetters(columns, elapsed + 's = ' + total.toFixed(2) + 's − ' + remaining + 's');
  return columns;
}

// Find this column on the ring.
// The two ends open as the speed rises.
function ribbonPoint(index, count, now) {
  let split = round(count / 4);
  let short = index < split;

  let along;
  let arcSize;
  let tipY;
  let endX;
  if (short) {
    along = (split - index) / split;
    arcSize = -HALF_PI;
    tipY = -68;
    endX = -7;
  } else {
    along = (index - split) / (count - split);
    arcSize = 3 * HALF_PI;
    tipY = 90;
    endX = -367;
  }

  // Follow the circle.
  let wind = turns / turnsToTopSpeed;
  let attached = min(along, 1 - wind);
  let angle = arcSize * attached;
  let tail = 223 * arcSize * (along - attached);
  let wave = sin(5 * arcSize * along - 2 * now);
  let radius = 223 + min(1, 8 * wind) * along * (10 + 8 * wave);
  let x = radius * cos(angle) - tail * sin(angle);
  let y = radius * sin(angle) + tail * cos(angle);

  // Let the ends wave.
  let ribbonX = lerp(223, endX, along);
  let ribbonY = along * (tipY + 22 * wave);

  let bend = pow(max(0, (wind - 0.1) / 0.9), 2);
  return { x: lerp(x, ribbonX, bend), y: lerp(y, ribbonY, bend) };
}

function drawTextRing(now) {
  let columns = timeColumns();
  noStroke();
  fill(shade(20));
  circle(223, 0, 3);
  textAlign(CENTER, CENTER);
  textSize(10);

  for (let i = 0; i < columns.length; i++) {
    let here = ribbonPoint(i + 0.5, columns.length, now);
    let next = ribbonPoint(i + 0.6, columns.length, now);
    push();
    translate(here.x, here.y);
    rotate(atan2(next.y - here.y, next.x - here.x));
    // Write the digits from bottom to top.
    let letters = columns[i];
    for (let j = 0; j < letters.length; j++) {
      text(letters[letters.length - 1 - j], 0, -10 * j);
    }
    pop();
  }
}

function mouseAngle() {
  return atan2(mouseY - height / 2, mouseX - width / 2);
}

function mouseDragged() {
  if (playing) {
    mouseAnchor = followTurn(mouseAngle(), mouseAnchor);
  }
}

// Turn clockwise with the mouse or your hand.
function followTurn(angle, previous) {
  if (previous == null) {
    return angle;
  }

  let change = angle - previous;
  if (change > PI) change = change - TWO_PI;
  if (change < -PI) change = change + TWO_PI;

  if (abs(change) < 0.12) return previous; // Ignore small shakes.
  if (change > 1.6 || change < 0) return angle; // Skip big jumps and backward turns.

  let now = millis() / 1000;
  if (turns == 0) {
    oldRings.push({ start: ringStart, end: seconds, time: now });
    if (now - normalSince >= 5) {
      trailStart = seconds;
    }
  }
  turns = min(turnsToTopSpeed, turns + change / TWO_PI);
  lastTurn = now;
  return angle;
}

// Start the camera and load the hand tracker.
async function startCamera() {
  try {
    camera = document.createElement('video');
    camera.muted = true;
    camera.playsInline = true;
    camera.srcObject = await navigator.mediaDevices.getUserMedia({ video: true });
    await camera.play();

    let library = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22-rc.20250304';
    let vision = await import(library + '/vision_bundle.mjs');
    let files = await vision.FilesetResolver.forVisionTasks(library + '/wasm');
    tracker = await vision.HandLandmarker.createFromOptions(files, {
      baseOptions: {
        modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task'
      },
      runningMode: 'VIDEO',
      numHands: 1
    });
  } catch (error) {
    stopCamera();
  }
}

function stopCamera() {
  if (camera && camera.srcObject) {
    let tracks = camera.srcObject.getTracks();
    for (let i = 0; i < tracks.length; i++) {
      tracks[i].stop();
    }
  }
  if (tracker) {
    tracker.close();
  }
  tracker = null;
}

function readHand() {
  if (!tracker) return;
  if (camera.readyState < 2) return;
  if (camera.currentTime - lastVideoTime < 0.065) return; // Check the hand less often.

  lastVideoTime = camera.currentTime;
  try {
    let result = tracker.detectForVideo(camera, performance.now());
    let hand = result.landmarks[0];
    if (!hand) {
      handAnchor = null;
      return;
    }
    // Use the wrist and middle knuckle to find the angle.
    let dx = (hand[0].x - hand[9].x) * camera.videoWidth;
    let dy = (hand[9].y - hand[0].y) * camera.videoHeight;
    handAnchor = followTurn(atan2(dy, dx), handAnchor);
  } catch (error) {
    stopCamera();
  }
}