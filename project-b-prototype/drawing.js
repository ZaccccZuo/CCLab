function drawScene() {
  drawTrails();
  drawString();
  for (const chord of chords) {
    for (const ring of fadingRings) {
      const fade = 1 - (lastAudioTime - ring.time) / 5;
      drawRing(chord, ring.start, ring.end, fade);
    }
    if (speed === 1) drawRing(chord, ringStart, seconds, 1);
    const angle = ballAngle(seconds, chord.period);
    noStroke();
    fill(shade(20));
    circle(chord.radius * cos(angle), chord.radius * sin(angle), 9);
  }
  drawTimeText();
}

function drawRing(chord, start, end, fade) {
  const size = 2 * chord.radius;
  noFill();
  stroke(shade(180), 255 * fade);
  if (start === null || end - start >= chord.period) {
    circle(0, 0, size);
  } else if (end > start) {
    const from = ballAngle(start, chord.period);
    const length = TWO_PI * (end - start) / chord.period;
    arc(0, 0, size, size, from, from + length);
  }
}

function drawTrails() {
  let fade = 1;
  if (speed === 1) fade = 1 - (lastAudioTime - trailFadeTime) / 5;
  if (fade <= 0) return;
  const length = min(44, seconds - trailStart);
  for (const chord of chords) {
    const angle = ballAngle(seconds, chord.period);
    let x = chord.radius * cos(angle);
    let y = chord.radius * sin(angle);
    for (let age = 0.25; age <= length; age += 0.25) {
      const past = ballAngle(seconds - age, chord.period);
      const oldX = chord.radius * cos(past) - 16 * age;
      const oldY = chord.radius * sin(past);
      let ink = 1 - age / 44;
      if (speed === 1) ink *= min(1, fade + age / 5);
      stroke(shade(58), 155 * fade * ink);
      line(x, y, oldX, oldY);
      x = oldX;
      y = oldY;
    }
  }
}

function drawString() {
  const dots = [];
  const top = -chords.length * ringSpacing;
  const bottom = -ringSpacing + 100 * stringStretch;
  const time = millis() / 1400;
  for (let y = top; y <= bottom; y += 2) {
    let x = 12 * (noise(y * 0.045, time) - 0.5);
    for (const chord of chords) {
      const age = lastAudioTime - chord.hitTime;
      const distance = abs(y + chord.radius);
      if (age < 0.4 && distance < ringSpacing) {
        x += 6 * sin(PI * age / 0.4) * (1 - distance / ringSpacing);
      }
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
    const turns = (seconds / chord.period).toFixed(2).split('.');
    for (const letter of chord.period + 's×') columns.push(letter);
    columns.push(turns[0]);
    for (const letter of '.' + turns[1] + ' = ') columns.push(letter);
  }
  const total = 1000 * 365.2425 * 24 * 60 * 60;
  const elapsed = seconds.toFixed(2).padStart(14, '0');
  const left = (total - seconds).toFixed(2).padStart(14);
  const ending = elapsed + 's = ' + total.toFixed(2) + 's − ' + left + 's';
  for (const letter of ending) columns.push(letter);
  return columns;
}

function ribbonPoint(index, count, time) {
  const radius = ringSpacing * chords.length + 13;
  const split = round(count / 4);
  let along = (index - split) / (count - split);
  let arcSize = 3 * HALF_PI;
  let length = 590;
  let drop = 90;
  if (index < split) {
    along = (split - index) / split;
    arcSize = -HALF_PI;
    length = 230;
    drop = -68;
  }
  const wind = turnDistance / fullTurnDistance;
  const attached = min(along, 1 - wind);
  const angle = arcSize * attached;
  const loose = radius * arcSize * (along - attached);
  const ripple = sin(5 * arcSize * along - 2 * time);
  const lift = min(1, 8 * wind) * along * (10 + 8 * ripple);
  const x = (radius + lift) * cos(angle) - loose * sin(angle);
  const y = (radius + lift) * sin(angle) + loose * cos(angle);
  const sway = 22 * sin(8 * along - 2 * time);
  const bend = max(0, (wind - 0.1) / 0.9) ** 2;
  return {
    x: lerp(x, radius - length * along, bend),
    y: lerp(y, along * (drop + sway), bend)
  };
}

function drawTimeText() {
  const columns = timeColumns();
  const time = millis() / 1000;
  noStroke();
  fill(shade(20));
  circle(ringSpacing * chords.length + 13, 0, 3);
  textSize(10);
  textFont('monospace');
  textAlign(CENTER, CENTER);
  for (let i = 0; i < columns.length; i++) {
    const here = ribbonPoint(i + 0.5, columns.length, time);
    const next = ribbonPoint(i + 0.6, columns.length, time);
    push();
    translate(here.x, here.y);
    rotate(atan2(next.y - here.y, next.x - here.x));
    let height = 0;
    for (let j = columns[i].length - 1; j >= 0; j--) {
      text(columns[i][j], 0, height);
      height -= 10;
    }
    pop();
  }
}
