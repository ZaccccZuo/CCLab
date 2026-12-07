let mouseAnchor = null;
let handAnchor = null;
let camera, tracker;
let lastVideoTime = -1;
let cameraStatus = 'Click the canvas to start';

function mouseAngle() {
  return atan2(mouseY - height / 2, mouseX - width / 2);
}

function mouseDragged() {
  if (lastAudioTime === null) return;
  mouseAnchor = followTurn(mouseAngle(), mouseAnchor);
}

function followTurn(angle, previous) {
  if (previous === null) return angle;
  let change = angle - previous;
  if (change > PI) change -= TWO_PI;
  if (change < -PI) change += TWO_PI;
  if (abs(change) < 0.12) return previous;
  if (abs(change) < 1.6) turnPaper(change);
  return angle;
}

async function startCamera() {
  cameraStatus = 'Connecting to camera…';
  try {
    camera = document.createElement('video');
    camera.muted = true;
    camera.playsInline = true;
    camera.srcObject = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' } });
    await camera.play();

    const library = 'https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@0.10.22-rc.20250304';
    const vision = await import(library + '/vision_bundle.mjs');
    const files = await vision.FilesetResolver.forVisionTasks(library + '/wasm');
    tracker = await vision.HandLandmarker.createFromOptions(files, {
      baseOptions: { modelAssetPath: 'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task' },
      runningMode: 'VIDEO',
      numHands: 1
    });
    cameraStatus = 'Show your palm and turn clockwise';
  } catch (error) {
    if (camera.srcObject) {
      for (const track of camera.srcObject.getTracks()) track.stop();
    }
    cameraStatus = 'Camera unavailable. Drag around the center.';
  }
}

function readHand() {
  if (!tracker || camera.currentTime - lastVideoTime < 0.065) return;
  lastVideoTime = camera.currentTime;
  const hand = tracker.detectForVideo(camera, performance.now()).landmarks[0];
  if (!hand) {
    handAnchor = null;
    cameraStatus = 'Show your palm and turn clockwise';
    return;
  }

  const wrist = hand[0];
  const knuckle = hand[9];
  const dx = (wrist.x - knuckle.x) * camera.videoWidth;
  const dy = (knuckle.y - wrist.y) * camera.videoHeight;
  handAnchor = followTurn(atan2(dy, dx), handAnchor);
  cameraStatus = speed > 1 ? 'Turn your wrist back and forth to speed up' : 'Turn clockwise to speed up';
}
