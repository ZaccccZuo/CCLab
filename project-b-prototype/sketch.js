const drawingSize = 0.76;
const soundVolume = 0.8;
const turnsToTopSpeed = 12;
const maxSpeed = 40960000;

let piece;

function setup() {
  piece = new Piece();
  piece.setup();
}

function draw() {
  piece.draw();
}

function windowResized() {
  piece.windowResized();
}

function mousePressed() {
  piece.mousePressed();
}

class Piece {
  constructor() {
    this.chords = [];
    this.drone = [];
    this.highNote = null;
    this.playing = false;
    this.seconds = 0;
    this.speed = 1;
    this.turns = 0;
    this.lastTurn = 0;
    this.lastChime = -100;
    this.stretch = 0;
    this.ringStart = null;
    this.trailStart = 0;
    this.normalSince = -100;
    this.oldRings = [];
    this.camera = null;
    this.tracker = null;
    this.handAnchor = null;
    this.lastVideoTime = -1;
  }

  setup() {
    createCanvas(windowWidth, windowHeight);
    textFont('monospace');

    this.chords.push(new Chord(this, 30, 9, [130.813, 164.814, 783.991, 987.767]));
    this.chords.push(new Chord(this, 60, 17, [146.832, 174.614, 880, 1046.502]));
    this.chords.push(new Chord(this, 90, 19, [82.407, 97.999, 493.883, 587.330]));
    this.chords.push(new Chord(this, 120, 47, [41.203, 51.913, 246.942, 311.127]));
    this.chords.push(new Chord(this, 150, 53, [48.999, 61.735, 293.665, 349.228]));
    this.chords.push(new Chord(this, 180, 65, [25.957, 30.868, 155.563, 184.997]));
    this.chords.push(new Chord(this, 210, 67, [29.135, 34.648, 164.814, 207.652]));
    this.startPiece();
  }

  draw() {

    let now = millis() / 1000;
    this.readHand();
    this.updateTime(now);
    this.updateSound(now);

    background(this.shade(248));

    push();
    strokeWeight(0.7);
    translate(width / 2, height / 2);
    scale(drawingSize * min(width, height) / 550);
    for (let i = 0; i < this.chords.length; i++) {
      this.chords[i].draw(now);
    }
    this.drawString(now);
    this.drawTextRing(now);
    pop();

    noStroke();
    fill(this.shade(64));
    textAlign(CENTER, BOTTOM);
    textSize(20);
    text('×' + this.speed.toFixed(1), width / 2, height - 22);
    textSize(11);
    if (getAudioContext().state === 'suspended') {
      text('Click to enable sound', width / 2, height - 6);
      return;
    }
    text('Face your palm toward the screen and turn your wrist clockwise to speed up.', width / 2, height - 6);
  }

  windowResized() {
    resizeCanvas(windowWidth, windowHeight);
  }

  mousePressed() {
    userStartAudio();
  }

  startPiece() {
    userStartAudio();
    let now = millis() / 1000;

    // Each chords.
    for (let i = 0; i < this.chords.length; i++) {
      for (let j = 0; j < this.chords[i].notes.length; j++) {
        this.chords[i].tones.push(this.sineTone(this.chords[i].notes[j]));
      }
      this.chords[i].hit = now;
    }

    // fast-forward.
    let droneNotes = [40, 80, 2560, 3840, 5120, 7680];
    for (let i = 0; i < droneNotes.length; i++) {
      this.drone.push(this.sineTone(droneNotes[i]));
    }

    this.highNote = this.sineTone(3136);
    this.playing = true;
    this.lastChime = now;
    this.startCamera();
  }

  updateTime(now) {
    let dt = deltaTime / 1000;
    let previous = this.seconds;
    let wasFast = this.speed > 1;

    // Slow down 
    // man
    if (now - this.lastTurn > 2) {
      this.turns = max(0, this.turns - dt / TWO_PI);
    }

    let progress = this.turns / turnsToTopSpeed;
    this.speed = pow(maxSpeed, 0.24 * progress + 0.76 * pow(progress, 6));
    this.seconds = this.seconds + dt * this.speed;
    this.stretch = lerp(this.stretch, progress, min(1, dt));

    // Normal speedagain
    if (wasFast && this.speed == 1) {
      this.normalSince = now;
      this.ringStart = this.seconds;
    }

    // Remove rings
    let keep = [];
    for (let i = 0; i < this.oldRings.length; i++) {
      if (now - this.oldRings[i].time < 5) {
        keep.push(this.oldRings[i]);
      }
    }
    this.oldRings = keep;

    // which balls reach the top
    for (let i = 0; i < this.chords.length; i++) {
      let chord = this.chords[i];
      if (floor(this.seconds / chord.period) == floor(previous / chord.period)) {
        continue;
      }
      chord.hit = now;

      // xiaoqiu jixian.
      for (let j = 0; j < i; j++) {
        let together = chord.period * this.chords[j].period;
        if (floor(this.seconds / together) > floor(previous / together)) {
          this.lastChime = now;
        }
      }
    }
  }

  shade(gray) {
    let flash = exp(-(millis() / 1000 - this.lastChime) / 1.25);
    return lerp(gray, 255 - gray, flash);
  }

  sineTone(hz) {
    let tone = new p5.Oscillator('sine');
    tone.freq(hz);
    tone.amp(0, 0);
    tone.start();
    return tone;
  }

  fadeIn(start, end) {
    let t = log(this.speed / start) / log(end / start);
    t = constrain(t, 0, 1);
    return t * t * (3 - 2 * t);
  }

  updateSound(now) {
    let bass = this.fadeIn(100, 2000);
    let high = this.fadeIn(1000, 100000);
    let level = soundVolume * (1 - (bass + high) / 2);

    for (let i = 0; i < this.chords.length; i++) {
      this.chords[i].play(level);
    }

    let levels = [0.11 * bass, 0.035 * bass, 0.012 * high, 0.008 * high, 0.005 * high, 0.002 * high];
    for (let i = 0; i < this.drone.length; i++) {
      this.drone[i].amp(soundVolume * levels[i], 0.08);
    }

    let chime = max(0, 1 - (now - this.lastChime) / 0.35);
    this.highNote.amp(0.012 * level * chime, 0.025);
  }

  drawString(now) {
    let red = min(1, 2 * (this.speed - 1));
    stroke(this.shade(80 + 145 * red), this.shade(80 - 45 * red), this.shade(80 - 36 * red));
    noFill();
    beginShape();

    for (let y = -210; y <= -30 + 100 * this.stretch; y += 2) {
      let x = 12 * (noise(y * 0.045, now / 1.4) - 0.5);
      for (let i = 0; i < this.chords.length; i++) {
        let age = now - this.chords[i].hit;
        let distance = abs(y + this.chords[i].radius);
        if (age < 0.4 && distance < 30) {
          x = x + 6 * sin(PI * age / 0.4) * (1 - distance / 30);
        }
      }
      vertex(x, y);
    }
    endShape();
  }

  addLetters(list, words) {
    for (let i = 0; i < words.length; i++) {
      list.push(words[i]);
    }
  }

  timeColumns() {
    let columns = [];
    for (let i = 0; i < this.chords.length; i++) {
      let parts = (this.seconds / this.chords[i].period).toFixed(2).split('.');
      this.addLetters(columns, this.chords[i].period + 's×');
      columns.push(parts[0]); // Stack the whole-number digits in one column.
      this.addLetters(columns, '.' + parts[1] + ' = ');
    }

    let total = 1000 * 365.2425 * 24 * 60 * 60;
    let elapsed = this.seconds.toFixed(2).padStart(14, '0');
    let remaining = (total - this.seconds).toFixed(2).padStart(14);
    this.addLetters(columns, elapsed + 's = ' + total.toFixed(2) + 's − ' + remaining + 's');
    return columns;
  }

  ribbonPoint(index, count, now) {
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

    // Follow the circle
    let wind = this.turns / turnsToTopSpeed;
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

  drawTextRing(now) {
    let columns = this.timeColumns();
    noStroke();
    fill(this.shade(20));
    circle(223, 0, 3);
    textAlign(CENTER, CENTER);
    textSize(10);

    for (let i = 0; i < columns.length; i++) {
      let here = this.ribbonPoint(i + 0.5, columns.length, now);
      let next = this.ribbonPoint(i + 0.6, columns.length, now);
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

  followTurn(angle, previous) {
    if (previous == null) {
      return angle;
    }

    let change = angle - previous;
    if (change > PI) change = change - TWO_PI;
    if (change < -PI) change = change + TWO_PI;

    if (abs(change) < 0.12) return previous; // Ignore small shakes.
    if (change > 1.6 || change < 0) return angle; // Skip big jumps and backward turns.

    let now = millis() / 1000;
    if (this.turns == 0) {
      this.oldRings.push({ start: this.ringStart, end: this.seconds, time: now });
      if (now - this.normalSince >= 5) {
        this.trailStart = this.seconds;
      }
    }
    this.turns = min(turnsToTopSpeed, this.turns + change / TWO_PI);
    this.lastTurn = now;
    return angle;
  }

  async startCamera() {
    try {
      this.camera = document.createElement('video');
      this.camera.muted = true;
      this.camera.playsInline = true;
      this.camera.srcObject = await navigator.mediaDevices.getUserMedia({ video: true });
      await this.camera.play();

      let library = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22-rc.20250304';
      let vision = await import(library + '/vision_bundle.mjs');
      let files = await vision.FilesetResolver.forVisionTasks(library + '/wasm');
      this.tracker = await vision.HandLandmarker.createFromOptions(files, {
        baseOptions: {
          modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task'
        },
        runningMode: 'VIDEO',
        numHands: 1
      });
    } catch (error) {
      this.stopCamera();
    }
  }

  stopCamera() {
    if (this.camera && this.camera.srcObject) {
      let tracks = this.camera.srcObject.getTracks();
      for (let i = 0; i < tracks.length; i++) {
        tracks[i].stop();
      }
    }
    if (this.tracker) {
      this.tracker.close();
    }
    this.tracker = null;
  }

  readHand() {
    if (!this.tracker) return;
    if (this.camera.readyState < 2) return;
    if (this.camera.currentTime - this.lastVideoTime < 0.065) return; // Check the hand less often.

    this.lastVideoTime = this.camera.currentTime;
    try {
      let result = this.tracker.detectForVideo(this.camera, performance.now());
      let hand = result.landmarks[0];
      if (!hand) {
        this.handAnchor = null;
        return;
      }
      // Use the wrist and middle knuckle to find the angle.
      let dx = (hand[0].x - hand[9].x) * this.camera.videoWidth;
      let dy = (hand[9].y - hand[0].y) * this.camera.videoHeight;
      this.handAnchor = this.followTurn(atan2(dy, dx), this.handAnchor);
    } catch (error) {
      this.stopCamera();
    }
  }
}

class Chord {
  constructor(piece, radius, period, notes) {
    this.piece = piece;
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
    let age = this.piece.seconds % this.period;
    let fade = 1 - age / this.period;
    if (this.period / this.piece.speed < 0.12) {
      fade = 0.65;
    }

    for (let i = 0; i < this.tones.length; i++) {
      let volume = 0.018 * level * fade;
      // Play one note at a time at normal speed.
      if (this.piece.speed == 1 && age < i * 0.14) {
        volume = 0;
      }
      this.tones[i].amp(volume, 0.025);
    }
  }

  ring(start, end, fade) {
    let size = 2 * this.radius;
    noFill();
    stroke(this.piece.shade(180), 255 * fade);
    if (start == null || end - start >= this.period) {
      circle(0, 0, size);
    } else if (end > start) {
      arc(0, 0, size, size, this.angle(start), this.angle(end));
    }
  }

  draw(now) {
    // Fade out old rings
    for (let i = 0; i < this.piece.oldRings.length; i++) {
      let old = this.piece.oldRings[i];
      this.ring(old.start, old.end, 1 - (now - old.time) / 5);
    }
    if (this.piece.speed == 1) {
      this.ring(this.piece.ringStart, this.piece.seconds, 1);
    }

    // hua
    // ball.
    let angle = this.angle(this.piece.seconds);
    let x = this.radius * cos(angle);
    let y = this.radius * sin(angle);
    noStroke();
    fill(this.piece.shade(20));
    circle(x, y, 9);

    // hua
    // trail.
    let fade = 1;
    if (this.piece.speed == 1) {
      fade = max(0, 1 - (now - this.piece.normalSince) / 5);
    }
    if (fade == 0) {
      return;
    }

    let longest = min(44, this.piece.seconds - this.piece.trailStart);
    for (let age = 0.25; age <= longest; age += 0.25) {
      let past = this.angle(this.piece.seconds - age);
      let oldX = this.radius * cos(past) - 16 * age;
      let oldY = this.radius * sin(past);
      stroke(this.piece.shade(58), 155 * fade * (1 - age / 44) * min(1, fade + age / 5));
      line(x, y, oldX, oldY);
      x = oldX;
      y = oldY;
    }
  }
}
