// ======================================
// WEB BRAWL Ver.0.8
// ONLINE MOVEMENT + JUMP SYNC
// ======================================

// ======================================
// ONLINE BATTLE SYSTEM
// ======================================

let onlinePeer = null;
let onlineConnection = null;
let onlineRole = null;

let onlineSelectedCharacter = null;
let onlineOpponentCharacter = null;

let onlineReady = false;
let onlineOpponentReady = false;
let onlineMode = false;

let onlineRemoteInput = {
  left: false,
  right: false,
  jump: false
};

let onlinePreviousJump = false;

function startOnlineConnection() {
  if (typeof Peer !== "function") {
    alert("PeerJSが読み込まれていません！");
    return;
  }

  const choice = prompt(
    "ONLINE BATTLE\n\n1：ルームを作成\n2：ルームに参加"
  );

  if (choice !== "1" && choice !== "2") return;

  onlineRole = choice === "1" ? "host" : "guest";
  onlinePeer = new Peer();

  onlinePeer.on("open", (id) => {
    if (onlineRole === "host") {
      alert("ルームを作成しました！\n\nルームID:\n" + id);

      document.getElementById("status").textContent =
        "WAITING FOR PLAYER...";
    } else {
      const roomId = prompt("参加するルームIDを入力");

      if (!roomId) {
        onlinePeer.destroy();
        onlinePeer = null;
        return;
      }

      onlineConnection = onlinePeer.connect(roomId);
      setupOnlineConnection(onlineConnection);
    }
  });

  if (onlineRole === "host") {
    onlinePeer.on("connection", (connection) => {
      if (onlineConnection) {
        connection.close();
        return;
      }

      onlineConnection = connection;
      setupOnlineConnection(connection);
    });
  }

  onlinePeer.on("error", (error) => {
    alert("オンライン接続エラー:\n" + error.type);

    document.getElementById("status").textContent =
      "CONNECTION ERROR";
  });
}


function setupOnlineConnection(connection) {
  connection.on("open", () => {
    onlineMode = true;

    onlineSelectedCharacter = null;
    onlineOpponentCharacter = null;

    onlineReady = false;
    onlineOpponentReady = false;

    onlineRemoteInput = {
      left: false,
      right: false,
      jump: false
    };

    onlinePreviousJump = false;

    selectingCPU = false;
    selectIndex = 0;

    gameState = "select";

    document.getElementById("status").textContent =
      "ONLINE CHARACTER SELECT";

    connection.send({ type: "hello" });

    alert("オンライン接続成功！\nキャラクターを選択してください。");
  });

  // データ受信
  connection.on("data", (data) => {
    if (!data) return;

    if (data.type === "hello") {
      document.getElementById("status").textContent =
        "PLAYER CONNECTED!";
    }

    if (data.type === "character") {
      onlineOpponentCharacter = chooseCharacter(data.character);
      onlineOpponentReady = true;

      tryStartOnlineBattle();
    }

    if (data.type === "input") {
      onlineRemoteInput = data.input;
    }
  });

  // 切断
  connection.on("close", () => {
    onlineMode = false;
    onlineReady = false;
    onlineOpponentReady = false;

    onlineRemoteInput = {
      left: false,
      right: false,
      jump: false
    };

    onlineConnection = null;

    document.getElementById("status").textContent =
      "PLAYER DISCONNECTED";
  });

  
  // 通信エラー
  connection.on("error", (error) => {
    console.error("Connection error:", error);
  });
}

function tryStartOnlineBattle() {
  if (!onlineReady || !onlineOpponentReady) return;

  // 両方の端末で自分がplayer、相手がcpuになる
  playerCharacter = onlineSelectedCharacter;
  cpuCharacter = onlineOpponentCharacter;

  startBattle();

  document.getElementById("status").textContent =
    "ONLINE BATTLE!";
}


function updateOnlineOpponent() {
  if (!onlineMode || gameOver || cpu.respawning) return;

  if (cpu.grabbedBy || cpu.grabbingTarget) return;

  if (onlineRemoteInput.left) {
    cpu.vx = -5;
    cpu.facing = -1;
  } else if (onlineRemoteInput.right) {
    cpu.vx = 5;
    cpu.facing = 1;
  }

  if (onlineRemoteInput.jump && !onlinePreviousJump) {
    cpu.vy = -13;
    cpu.grounded = false;
    cpu.jumps = 1;
  }

  onlinePreviousJump = onlineRemoteInput.jump;
}

// ======================================
// ONLINE INPUT
// ======================================

function sendOnlineInput() {
  if (
    !onlineMode ||
    !onlineConnection ||
    !onlineConnection.open ||
    gameState !== "battle"
  ) return;

  onlineConnection.send({
    type: "input",
    input: {
      left: !!(keys["a"] || keys["arrowleft"]),
      right: !!(keys["d"] || keys["arrowright"]),
      jump: !!(keys["w"] || keys["arrowup"])
    }
  });
}

function updateOnlineOpponent() {
  if (!onlineMode || gameOver || cpu.respawning) return;

  if (cpu.grabbedBy || cpu.grabbingTarget) return;

  // 移動
  const moveSpeed = 5;

  if (onlineRemoteInput.left) {
    cpu.vx = -moveSpeed;
    cpu.facing = -1;
  } else if (onlineRemoteInput.right) {
    cpu.vx = moveSpeed;
    cpu.facing = 1;
  } else {
    cpu.vx *= 0.8;
  }

  // ジャンプ
  if (onlineRemoteInput.jump && !onlinePreviousJump) {
    jump(cpu);
  }

  onlinePreviousJump = onlineRemoteInput.jump;
}

// ======================================
// WEB BRAWL Ver.0.8
// ======================================

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

const W = 960;
const H = 540;
const gravity = 0.455;
const floorY = 430;

let frame = 0;
let shake = 0;
let hitStop = 0;
let gameOver = false;
let gameState = "title";

let menuIndex = 0;
let selectIndex = 0;
let selectingCPU = false;

const keys = {};
const projectiles = [];
const particles = [];
const effects = [];

let audioContext = null;

const platforms = [
  { x: 105, y: 430, w: 750, h: 25 },
  { x: 260, y: 315, w: 145, h: 12 },
  { x: 555, y: 315, w: 145, h: 12 }
];

const BLAST_ZONE = {
  left: -120,
  right: W + 120,
  top: -160,
  bottom: H + 140
};

// ======================================
// ATTACK PLATFORM COLLISION
// ======================================

function segmentIntersectsRect(x1, y1, x2, y2, r) {
  let t0 = 0;
  let t1 = 1;

  const dx = x2 - x1;
  const dy = y2 - y1;

  function clip(p, q) {
    if (p === 0) return q >= 0;

    const t = q / p;

    if (p < 0) {
      if (t > t1) return false;
      if (t > t0) t0 = t;
    } else {
      if (t < t0) return false;
      if (t < t1) t1 = t;
    }

    return true;
  }

  return (
    clip(-dx, x1 - r.x) &&
    clip(dx, r.x + r.w - x1) &&
    clip(-dy, y1 - r.y) &&
    clip(dy, r.y + r.h - y1)
  );
}

function isAttackBlocked(x1, y1, x2, y2) {
  for (const p of platforms) {
    if (segmentIntersectsRect(x1, y1, x2, y2, p)) {
      return true;
    }
  }

  return false;
}

// ======================================
// CHARACTER DATA
// ======================================

// ======================================
// CHARACTER DATA
// ======================================

const characters = {
  A: {
    id: "A",
    name: "FIGHTER",
    title: "CLOSE RANGE",
    color: "#20cfff",
    dark: "#075caa",
    skin: "#ffe0b2",
    accent: "#ffffff",
    maxJumps: 2,
    normalMultiplier: 1.35,
    smashMultiplier: 1.15,
    airMultiplier: 1,
    special: "BURST IMPACT",
    description: "Creates powerful ground shockwaves."
  },

  B: {
    id: "B",
    name: "RANGER",
    title: "LONG RANGE",
    color: "#64e58b",
    dark: "#167544",
    skin: "#f5d4a6",
    accent: "#eaff72",
    maxJumps: 2,
    normalMultiplier: 1,
    smashMultiplier: 0.95,
    airMultiplier: 1,
    special: "CHARGE SHOT",
    description: "Hold L to charge a powerful energy shot."
  },

  C: {
    id: "C",
    name: "SKY",
    title: "AERIAL",
    color: "#c28aff",
    dark: "#6335a0",
    skin: "#ffe0c0",
    accent: "#ffffff",
    maxJumps: 3,
    normalMultiplier: 1,
    smashMultiplier: 1,
    airMultiplier: 1.5,
    special: "SKY DASH",
    description: "Dashes in any direction."
  }
};

const choices = ["A", "B", "C", "RANDOM"];

let playerCharacter = characters.A;
let cpuCharacter = characters.B;

function chooseCharacter(id) {
  if (id === "RANDOM") {
    const available = ["A", "B", "C"];
    id = available[Math.floor(Math.random() * available.length)];
  }

  return characters[id];
}

function randomCharacter() {
  const ids = ["A", "B", "C"];
  return characters[ids[Math.floor(Math.random() * 3)]];
}
const choices = ["A", "B", "C", "RANDOM"];

let playerCharacter = characters.A;
let cpuCharacter = characters.B;

function chooseCharacter(id) {
  if (id === "RANDOM") {
    const available = ["A", "B", "C"];
    id = available[Math.floor(Math.random() * available.length)];
  }

  return characters[id];
}

function randomCharacter() {
  const ids = ["A", "B", "C"];
  return characters[ids[Math.floor(Math.random() * 3)]];
}

// ======================================
// AUDIO
// ======================================

function playSound(type) {
  try {
    if (!audioContext) {
      const AudioContextClass =
        window.AudioContext || window.webkitAudioContext;

      if (!AudioContextClass) return;

      audioContext = new AudioContextClass();
    }

    if (audioContext.state === "suspended") {
      audioContext.resume();
    }

    const now = audioContext.currentTime;

    const oscillator = audioContext.createOscillator();
    const gain = audioContext.createGain();

    oscillator.connect(gain);
    gain.connect(audioContext.destination);

    let frequency = 180;
    let duration = 0.09;
    let volume = 0.12;
    let wave = "square";

    if (type === "normal") {
      frequency = 220;
      duration = 0.07;
    }

    if (type === "smash") {
      frequency = 85;
      duration = 0.22;
      volume = 0.2;
      wave = "sawtooth";
    }

    if (type === "special") {
      frequency = 520;
      duration = 0.18;
      volume = 0.13;
      wave = "triangle";
    }

    if (type === "grab") {
      frequency = 330;
      duration = 0.1;
      wave = "triangle";
    }

    if (type === "throw") {
      frequency = 130;
      duration = 0.2;
      volume = 0.18;
      wave = "sawtooth";
    }

    oscillator.type = wave;
    oscillator.frequency.setValueAtTime(frequency, now);

    if (type === "smash" || type === "throw") {
      oscillator.frequency.exponentialRampToValueAtTime(
        45,
        now + duration
      );
    }

    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(
      0.001,
      now + duration
    );

    oscillator.start(now);
    oscillator.stop(now + duration);
  } catch (error) {
    // Audio is optional.
  }
}

// ======================================
// FIGHTER
// ======================================

function createFighter(x, character, facing) {
  return {
    x,
    y: floorY - 55,
    vx: 0,
    vy: 0,

    w: 34,
    h: 55,

    character,
    color: character.color,
    dark: character.dark,
    name: character.name,
    facing,

    damage: 0,
    stocks: 3,

    grounded: true,
    jumps: 0,
    maxJumps: character.maxJumps,

    dropPlatformIndex: -1,
    lastDown: 0,

    attack: 0,
    attackType: "",
    attackDirection: "side",
    attackHit: false,
    cooldown: 0,

    invincible: 0,

    dodgeCooldown: 0,
    airDodgeUsed: false,
    dodging: 0,

    shield: false,

    grabbingTarget: null,
    grabbedBy: null,
    grabTimer: 0,

    // CHARACTER SPECIAL
    specialCharge: 0,
    specialCharging: false,

    specialDashTimer: 0,
    specialDashHit: false,
    specialDashVx: 0,
    specialDashVy: 0,

    animation: 0,
    previousX: x,
    aiTimer: 0
  };
}
let player = createFighter(260, playerCharacter, 1);
let cpu = createFighter(680, cpuCharacter, -1);

// ======================================
// HELPERS
// ======================================

function rect(x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(
    Math.round(x),
    Math.round(y),
    Math.round(w),
    Math.round(h)
  );
}

function text(str, x, y, size, color, align = "center") {
  ctx.fillStyle = color;
  ctx.font = `bold ${size}px Arial`;
  ctx.textAlign = align;
  ctx.fillText(str, x, y);
}

function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

function getCenter(f) {
  return {
    x: f.x + f.w / 2,
    y: f.y + f.h / 2
  };
}

function otherFighter(f) {
  return f === player ? cpu : player;
}

// ======================================
// PARTICLES & EFFECTS
// ======================================

function spawnParticles(x, y, color, amount, power = 5) {
  for (let i = 0; i < amount; i++) {
    const angle = Math.random() * Math.PI * 2;
    const speed = 1 + Math.random() * power;

    particles.push({
      x,
      y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      life: 12 + Math.random() * 15,
      maxLife: 27,
      size: 2 + Math.random() * 5,
      color
    });
  }
}

function spawnImpact(x, y, type, color) {
  const smash = type === "smash";
  const special = type === "special";

  effects.push({
    x,
    y,
    type,
    color: special ? color : smash ? "#ff9d32" : "#ffffff",
    life: smash ? 20 : 12,
    maxLife: smash ? 20 : 12,
    size: smash ? 55 : 25
  });

  spawnParticles(
    x,
    y,
    special ? color : smash ? "#ffb13b" : "#ffffff",
    smash ? 22 : 10,
    smash ? 8 : 5
  );

  shake = Math.max(shake, smash ? 17 : special ? 10 : 6);
  hitStop = Math.max(hitStop, smash ? 7 : 3);

  playSound(type);
}

function updateEffects() {
  for (let i = particles.length - 1; i >= 0; i--) {
    const p = particles[i];

    p.x += p.vx;
    p.y += p.vy;
    p.vy += 0.12;
    p.vx *= 0.97;
    p.life--;

    if (p.life <= 0) {
      particles.splice(i, 1);
    }
  }

  for (let i = effects.length - 1; i >= 0; i--) {
    effects[i].life--;

    if (effects[i].life <= 0) {
      effects.splice(i, 1);
    }
  }
}

function drawEffects() {
  particles.forEach(p => {
    ctx.globalAlpha = clamp(p.life / p.maxLife, 0, 1);
    rect(p.x, p.y, p.size, p.size, p.color);
  });

  ctx.globalAlpha = 1;

  effects.forEach(e => {
    const progress = 1 - e.life / e.maxLife;

    ctx.save();
    ctx.globalAlpha = 1 - progress;
    ctx.strokeStyle = e.color;
    ctx.lineWidth = e.type === "smash" ? 7 : 4;

    ctx.beginPath();
    ctx.arc(
      e.x,
      e.y,
      e.size * (0.35 + progress),
      0,
      Math.PI * 2
    );
    ctx.stroke();

    if (e.type !== "throw") {
      ctx.lineWidth = e.type === "smash" ? 5 : 3;

      for (let i = 0; i < 4; i++) {
        const angle = i * Math.PI / 2 + progress;

        ctx.beginPath();
        ctx.moveTo(
          e.x + Math.cos(angle) * 8,
          e.y + Math.sin(angle) * 8
        );
        ctx.lineTo(
          e.x + Math.cos(angle) * e.size,
          e.y + Math.sin(angle) * e.size
        );
        ctx.stroke();
      }
    }

    ctx.restore();
  });
}

// ======================================
// BACKGROUND
// ======================================

function drawBackground() {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, "#17183d");
  g.addColorStop(1, "#34346d");

  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);

  for (let i = 0; i < 55; i++) {
    const x = (i * 173) % W;
    const y = (i * 79) % 300;
    const pulse = Math.sin(frame * 0.04 + i) > 0;

    rect(x, y, 2, 2, pulse ? "#aaaaff" : "#555577");
  }

  ctx.fillStyle = "#eeeaff";
  ctx.beginPath();
  ctx.arc(790, 105, 38, 0, Math.PI * 2);
  ctx.fill();

  for (let i = 0; i < 12; i++) {
    const x = i * 85;
    const height = 65 + (i * 37) % 100;

    rect(x, floorY - height, 65, height, "#24264e");

    for (let j = 0; j < 3; j++) {
      rect(
        x + 12 + j * 17,
        floorY - height + 15,
        7,
        9,
        "#6263a0"
      );
    }
  }

  platforms.forEach((p, i) => {
    rect(
      p.x,
      p.y,
      p.w,
      p.h,
      i === 0 ? "#353b58" : "#7777b8"
    );

    rect(p.x, p.y, p.w, 4, "#00e5ff");
    rect(p.x, p.y + p.h, p.w, 5, "#17182e");
  });
}

// ======================================
// RESPAWN PLATFORMS
// ======================================

function drawRespawnPlatforms() {
  [player, cpu].forEach(f => {
    if (!f.respawning) return;

    const x = f.respawnPlatformX;
    const y = f.respawnPlatformY;

    ctx.save();
    ctx.globalAlpha = 0.85;

    rect(x, y, 100, 12, "#d9eaff");
    rect(x, y + 12, 100, 5, "#7899cc");
    rect(x + 5, y + 2, 90, 3, "#ffffff");

    ctx.globalAlpha = 0.25;
    rect(x - 5, y - 8, 110, 30, "#8ecaff");

    ctx.restore();
  });
}

// ======================================
// PIXEL CHARACTER DRAWING
// ======================================

function drawPixelFighter(f) {
  if (f.invincible > 0 && frame % 6 < 3) return;

  const c = f.character;

  const moving = Math.abs(f.vx) > 0.8 && f.grounded;
  const airborne = !f.grounded;

  const walk = moving ? Math.sin(f.animation * 0.65) : 0;
  const idle = Math.sin(f.animation * 0.08) * 1.5;

  let bob = idle;

  if (airborne) bob = 2;
  if (f.grabbedBy) bob = 0;

  let armAngle = 0;

  if (f.attack > 0) {
    const progress = f.attack / 18;
    armAngle = Math.sin((1 - progress) * Math.PI);
  }

  const x = Math.round(f.x);
  const y = Math.round(f.y + bob);

  ctx.save();

  ctx.translate(x + f.w / 2, 0);
  ctx.scale(f.facing, 1);

  const px = -f.w / 2;
  const py = y;

  ctx.globalAlpha = 0.35;
  ctx.fillStyle = "#000000";

  ctx.beginPath();
  ctx.ellipse(0, 434, 23, 6, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.globalAlpha = 1;

  rect(px + 2, py + 22, 9, 17, c.dark);

  let leg1 = walk * 5;
  let leg2 = -walk * 5;

  if (airborne) {
    leg1 = -4;
    leg2 = 4;
  }

  if (f.grabbedBy) {
    leg1 = -3;
    leg2 = 3;
  }

  rect(px + 5 + leg1, py + 38, 10, 16, c.dark);
  rect(px + 20 + leg2, py + 38, 10, 16, c.dark);

  rect(px + 3 + leg1, py + 51, 13, 5, "#202033");
  rect(px + 19 + leg2, py + 51, 13, 5, "#202033");

  rect(px + 3, py + 19, 29, 24, c.color);
  rect(px + 8, py + 23, 19, 14, c.dark);

  if (c.id === "A") {
    rect(px + 5, py + 36, 25, 4, "#f5d54a");
    rect(px + 15, py + 35, 5, 6, "#ffffff");
  }

  if (c.id === "B") {
    rect(px + 3, py + 1, 29, 8, c.dark);
    rect(px + 2, py + 10, 5, 12, c.dark);
    rect(px + 28, py + 10, 5, 12, c.dark);
  }

  if (c.id === "C") {
    rect(px - 8, py + 19, 12, 5, c.accent);
    rect(px - 13, py + 23, 9, 4, c.color);
  }

  rect(px + 5, py, 27, 23, c.color);
  rect(px + 9, py + 5, 19, 11, c.skin);

  if (c.id === "A") {
    rect(px + 5, py, 27, 6, c.dark);
    rect(px + 7, py - 5, 7, 7, c.dark);
    rect(px + 23, py - 4, 8, 6, c.dark);
  }

  if (c.id === "B") {
    rect(px + 5, py, 27, 8, c.dark);
    rect(px + 1, py + 5, 7, 13, c.dark);
    rect(px + 27, py + 5, 7, 13, c.dark);
  }

  if (c.id === "C") {
    rect(px + 5, py, 27, 5, "#f0eaff");
    rect(px + 8, py - 5, 6, 8, c.accent);
    rect(px + 23, py - 7, 6, 10, c.accent);
  }

  rect(px + 23, py + 9, 4, 4, "#17172b");

  let armX = px + 27;
  let armY = py + 22;

  if (f.attack > 0) {
    armX += armAngle * 13;
    armY -= armAngle * 5;
  }

  if (f.grabbingTarget) {
    armX += 10;
  }

  rect(armX, armY, 12 + armAngle * 8, 7, c.dark);

  if (f.shield) {
    ctx.globalAlpha = 0.5;
    ctx.fillStyle = "#48dfff";
    ctx.strokeStyle = "#b9f7ff";
    ctx.lineWidth = 4;

    ctx.beginPath();
    ctx.ellipse(15, py + 28, 31, 42, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.globalAlpha = 1;
  }

  if (f.dodging > 0) {
    ctx.globalAlpha = 0.35;
    ctx.fillStyle = "#ffffff";

    ctx.beginPath();
    ctx.arc(0, py + 27, 35, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = 1;
  }

  if (f.grabbedBy) {
    ctx.strokeStyle = "#ffe45c";
    ctx.lineWidth = 3;
    ctx.strokeRect(px - 5, py - 7, 44, 65);
  }

  if (f.attack > 0) {
    const progress = 1 - f.attack / 18;

    let ax = 42 + progress * 15;
    let ay = py + 27;

    if (f.attackDirection === "up") ay -= 48;
    if (f.attackDirection === "down") ay += 48;

    const effectColor =
      f.attackType === "special" ? c.accent :
      f.attackType === "smash" ? "#ff9933" :
      "#ffffff";

    ctx.strokeStyle = effectColor;
    ctx.lineWidth = f.attackType === "smash" ? 7 : 4;

    ctx.beginPath();
    ctx.arc(
      ax,
      ay,
      f.attackType === "smash" ? 25 : 17,
      -1.1,
      1.1
    );
    ctx.stroke();
  }

  ctx.restore();
}

// ======================================
// CHARACTER SELECT PREVIEW
// ======================================

function drawPreviewCharacter(character, x, y, scale = 2) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(scale, scale);

  const c = character;

  rect(-17, 0, 34, 23, c.color);
  rect(-13, 5, 26, 12, c.skin);
  rect(-17, 0, 34, 6, c.dark);
  rect(-12, 23, 10, 22, c.dark);
  rect(3, 23, 10, 22, c.dark);
  rect(-17, 44, 14, 5, "#202033");
  rect(3, 44, 14, 5, "#202033");

  rect(13, 21, 13, 7, c.dark);
  rect(10, 9, 4, 4, "#111111");

  if (c.id === "B") {
    rect(-19, 5, 5, 18, c.dark);
    rect(14, 5, 5, 18, c.dark);
  }

  if (c.id === "C") {
    rect(-28, 20, 12, 5, c.accent);
    rect(-32, 25, 10, 5, c.color);
  }

  if (c.id === "A") {
    rect(-12, 34, 24, 4, "#f5d54a");
  }

  ctx.restore();
}

// ======================================
// TITLE SCREEN
// ======================================

function drawTitleScreen() {
  drawBackground();

  rect(110, 75, 740, 390, "#101026dd");
  rect(110, 75, 740, 5, "#00e5ff");

  text("WEB BRAWL", 480, 175, 68, "#00e5ff");
  text("PIXEL FIGHTING ARENA", 480, 211, 18, "#aaaaff");

  drawPreviewCharacter(characters.A, 260, 255, 1.6);
  drawPreviewCharacter(characters.B, 480, 255, 1.6);
  drawPreviewCharacter(characters.C, 700, 255, 1.6);

  const options = [
    "START BATTLE",
    "ONLINE BATTLE",
    "HOW TO PLAY",
    "ABOUT"
  ];

  options.forEach((option, i) => {
    const y = 330 + i * 29;
    const selected = menuIndex === i;

    if (selected) {
      rect(330, y - 21, 300, 27, "#354c88");
      rect(330, y - 21, 5, 27, "#00e5ff");
    }

    text(
      (selected ? "> " : "") + option,
      480,
      y,
      18,
      selected ? "#ffffff" : "#9999bb"
    );
  });

  text("ARROWS: SELECT     ENTER: CONFIRM", 480, 447, 13, "#aaaacc");
}

// ======================================
// HOW TO PLAY
// ======================================

function drawHowTo() {
  drawBackground();

  rect(130, 45, 700, 450, "#101026ee");

  text(
    "HOW TO PLAY",
    480,
    92,
    34,
    "#00e5ff"
  );

  const lines = [
    "A / D       MOVE",
    "W           JUMP / DOUBLE JUMP",
    "S x2        DROP THROUGH SMALL PLATFORMS",
    "J           NORMAL ATTACK",
    "K           SMASH ATTACK",
    "L           SPECIAL ATTACK",
    "B: HOLD L   CHARGE SHOT",
    "C: L + DIRECTION   SKY DASH",
    "H           GRAB / THROW",
    "SHIFT       DODGE",
    "U           SHIELD",
    "R           RESTART AFTER GAME OVER"
  ];

  lines.forEach((line, i) => {
    text(
      line,
      480,
      135 + i * 27,
      15,
      "#ffffff"
    );
  });

  text(
    "PRESS ENTER OR ESC TO RETURN",
    480,
    470,
    14,
    "#00e5ff"
  );
}

// ======================================
// CHARACTER SELECT
// ======================================

function drawCharacterSelect() {
  drawBackground();

  rect(45, 45, 870, 450, "#101026ee");
  rect(45, 45, 870, 5, "#00e5ff");

  text(
    onlineMode
      ? "ONLINE CHARACTER SELECT"
      : selectingCPU
        ? "CPU CHARACTER SELECT"
        : "PLAYER CHARACTER SELECT",
    480,
    100,
    32,
    "#00e5ff"
  );

  text(
    selectingCPU && !onlineMode
      ? "CHOOSE YOUR OPPONENT"
      : "CHOOSE YOUR FIGHTER",
    480,
    130,
    14,
    "#aaaacc"
  );

  const cardW = 180;
  const gap = 24;
  const startX = 90;

  choices.forEach((id, i) => {
    const x = startX + i * (cardW + gap);
    const selected = selectIndex === i;

    rect(
      x,
      170,
      cardW,
      235,
      selected ? "#303b70" : "#191b38"
    );

    rect(
      x,
      170,
      cardW,
      5,
      selected ? "#00e5ff" : "#555577"
    );

    if (id === "RANDOM") {
      text("?", x + cardW / 2, 275, 90, "#ffe45c");
      text("RANDOM", x + cardW / 2, 335, 20, "#ffe45c");
      text("ANY FIGHTER", x + cardW / 2, 365, 12, "#aaaacc");
    } else {
      const c = characters[id];

      drawPreviewCharacter(c, x + cardW / 2, 225, 1.6);

      text(id + " / " + c.name, x + cardW / 2, 335, 17, c.color);
      text(c.title, x + cardW / 2, 365, 12, "#ffffff");
    }

    if (selected) {
      ctx.strokeStyle = "#00e5ff";
      ctx.lineWidth = 3;
      ctx.strokeRect(x, 170, cardW, 235);

      text("▼", x + cardW / 2, 430, 23, "#00e5ff");
    }
  });

  const selectedId = choices[selectIndex];

  if (selectedId !== "RANDOM") {
    const c = characters[selectedId];

    text(c.special, 480, 460, 18, "#ffe45c");
    text(c.description, 480, 482, 13, "#ccccdd");
  } else {
    text("A RANDOM FIGHTER WILL BE CHOSEN", 480, 465, 15, "#ffe45c");
  }

  text(
    "LEFT / RIGHT: SELECT     ENTER: CONFIRM     ESC: BACK",
    480,
    520,
    12,
    "#aaaacc"
  );
}

// ======================================
// DAMAGE & KNOCKBACK
// ======================================

function applyHit(attacker, defender, damage, direction, type) {
  if (
    defender.invincible > 0 ||
    defender.grabbedBy ||
    defender === attacker
  ) return false;

  if (defender.shield) {
    attacker.vx -= attacker.facing * 2;

    spawnParticles(
      defender.x + defender.w / 2,
      defender.y + defender.h / 2,
      "#64eaff",
      8,
      3
    );

    shake = Math.max(shake, 3);
    playSound("normal");

    return false;
  }

  defender.damage += Math.round(damage);

  const power = 4 + defender.damage * 0.105;

  let dx = attacker.facing;
  let dy = -0.5;

  if (direction === "up") {
    dx = attacker.facing * 0.25;
    dy = -1;
  }

  if (direction === "down") {
    dx = attacker.facing * 0.25;
    dy = 1;
  }

  defender.vx = dx * power;
  defender.vy = dy * power * 0.8;

  defender.jumps = Math.max(defender.jumps, 1);
  defender.invincible = 24;

  const center = getCenter(defender);

  spawnImpact(
    center.x,
    center.y,
    type,
    attacker.character.color
  );

  return true;
}

// ======================================
// PHYSICS
// ======================================

function updateFighter(f) {
  if (f.respawning) {
    f.respawnTimer--;

    f.x = f.respawnPlatformX + 15;
    f.y = f.respawnPlatformY - f.h;

    f.vx = 0;
    f.vy = 0;
    f.grounded = true;

    if (f.respawnTimer <= 0) {
      f.respawning = false;

      f.x = f === player ? 260 : 680;
      f.y = floorY - f.h;

      f.vx = 0;
      f.vy = 0;

      f.grounded = true;
      f.jumps = 0;
      f.invincible = 100;
    }

    f.animation++;
    return;
  }

  if (f.grabbedBy) {
    f.vx = 0;
    f.vy = 0;
    f.animation++;
    return;
  }

  const previousBottom = f.y + f.h;

  f.x += f.vx;
  f.y += f.vy;

  f.vy += gravity;
  f.grounded = false;

  if (f.dropPlatformIndex !== -1) {
    const p = platforms[f.dropPlatformIndex];

    if (!p || f.y > p.y + p.h + 2) {
      f.dropPlatformIndex = -1;
    }
  }

  if (f.vy >= 0) {
    for (let i = 0; i < platforms.length; i++) {
      const p = platforms[i];

      if (i === f.dropPlatformIndex) continue;

      const horizontal =
        f.x + f.w > p.x &&
        f.x < p.x + p.w;

      const crossed =
        previousBottom <= p.y + 2 &&
        f.y + f.h >= p.y;

      if (horizontal && crossed) {
        f.y = p.y - f.h;
        f.vy = 0;
        f.grounded = true;
        f.jumps = 0;
        f.airDodgeUsed = false;
        break;
      }
    }
  }

  f.vx *= 0.88;

  if (Math.abs(f.vx) < 0.05) f.vx = 0;

  if (f.cooldown > 0) f.cooldown--;
  if (f.attack > 0) f.attack--;
  if (f.invincible > 0) f.invincible--;
  if (f.dodgeCooldown > 0) f.dodgeCooldown--;
  if (f.dodging > 0) f.dodging--;

  f.animation++;
}

// ======================================
// JUMP
// ======================================

function jump(f) {
  if (
    gameOver ||
    f.shield ||
    f.grabbedBy ||
    f.grabbingTarget
  ) return;

  if (f.jumps < f.maxJumps) {
    f.vy = f.jumps === 0 ? -13 : -11.5;
    f.jumps++;
    f.grounded = false;
  }
}

// ======================================
// DROP THROUGH
// ======================================

function dropThrough(f) {
  if (
    !f.grounded ||
    gameOver ||
    f.grabbedBy
  ) return;

  const bottom = f.y + f.h;
  let standing = -1;

  for (let i = 0; i < platforms.length; i++) {
    const p = platforms[i];

    if (
      f.x + f.w > p.x &&
      f.x < p.x + p.w &&
      Math.abs(bottom - p.y) < 5
    ) {
      standing = i;
      break;
    }
  }

  if (standing <= 0) return;

  f.dropPlatformIndex = standing;
  f.y += 5;
  f.vy = 2;
  f.grounded = false;
}

// ======================================
// GRAB & THROW
// ======================================

function grab(attacker, defender) {
  if (
    gameOver ||
    attacker.cooldown > 0 ||
    attacker.grabbedBy ||
    attacker.grabbingTarget ||
    attacker.dodging > 0 ||
    attacker.shield ||
    defender.grabbedBy ||
    defender.grabbingTarget ||
    defender.invincible > 0
  ) return;

  const dx =
    defender.x + defender.w / 2 -
    (attacker.x + attacker.w / 2);

  const dy =
    defender.y + defender.h / 2 -
    (attacker.y + attacker.h / 2);

  if (
    Math.abs(dx) > 58 ||
    Math.abs(dy) > 65 ||
    Math.sign(dx) !== attacker.facing
  ) {
    return;
  }

  if (defender.shield) {
    spawnParticles(
      defender.x + defender.w / 2,
      defender.y + defender.h / 2,
      "#64eaff",
      8,
      3
    );

    playSound("normal");
    return;
  }

  attacker.grabbingTarget = defender;
  defender.grabbedBy = attacker;

  attacker.grabTimer = 0;
  attacker.cooldown = 12;

  attacker.vx = 0;
  defender.vx = 0;
  defender.vy = 0;

  playSound("grab");

  spawnParticles(
    defender.x + defender.w / 2,
    defender.y + defender.h / 2,
    "#ffe45c",
    10,
    3
  );
}

function getThrowDirection(attacker) {
  let dx = 0;
  let dy = 0;

  if (attacker === player) {
    if (keys["a"] || keys["arrowleft"]) dx = -1;
    if (keys["d"] || keys["arrowright"]) dx = 1;
    if (keys["w"] || keys["arrowup"]) dy = -1;
    if (keys["s"] || keys["arrowdown"]) dy = 1;
  }

  if (attacker === cpu) {
    if (onlineMode) {
      if (onlineRemoteInput.left) dx = -1;
      if (onlineRemoteInput.right) dx = 1;
      if (onlineRemoteInput.jump) dy = -1;
    } else {
      const target = player;
      dx = Math.sign(target.x - attacker.x);
      dy = Math.random() < 0.3 ? -1 : 0;
    }
  }

  if (dx === 0 && dy === 0) {
    dx = attacker.facing;
  }

  const length = Math.hypot(dx, dy) || 1;

  return {
    x: dx / length,
    y: dy / length
  };
}

function throwTarget(attacker) {
  const target = attacker.grabbingTarget;

  if (!target) return;

  const direction = getThrowDirection(attacker);

  target.grabbedBy = null;
  attacker.grabbingTarget = null;

  const throwDamage = 12;
  target.damage += throwDamage;

  const power = 8 + target.damage * 0.12;

  target.vx = direction.x * power;
  target.vy = direction.y * power - 2;

  target.invincible = 25;
  target.jumps = Math.max(target.jumps, 1);

  attacker.cooldown = 30;

  spawnImpact(
    target.x + target.w / 2,
    target.y + target.h / 2,
    "throw",
    "#ffe45c"
  );

  spawnParticles(
    target.x + target.w / 2,
    target.y + target.h / 2,
    "#ffe45c",
    20,
    7
  );

  playSound("throw");
}

function updateGrab(f) {
  if (f.respawning) {
    if (f.grabbingTarget) {
      f.grabbingTarget.grabbedBy = null;
      f.grabbingTarget = null;
    }

    return;
  }

  if (!f.grabbingTarget) return;

  const target = f.grabbingTarget;

  if (
    target.stocks <= 0 ||
    target.respawning ||
    gameOver
  ) {
    target.grabbedBy = null;
    f.grabbingTarget = null;
    return;
  }

  f.grabTimer++;

  target.x = f.x + (f.facing > 0 ? 30 : -30);
  target.y = f.y + 5;

  target.vx = 0;
  target.vy = 0;

  if (f.grabTimer > 55) {
    throwTarget(f);
  }
}
// ======================================
// PROJECTILES
// ======================================

function updateProjectiles() {
  for (let i = projectiles.length - 1; i >= 0; i--) {
    const p = projectiles[i];

    p.x += p.vx;
    p.life--;

    // PLATFORM COLLISION
    let blocked = false;

    if (!p.ignorePlatforms) {
      for (const platform of platforms) {
        const hitPlatform =
          p.x + p.radius > platform.x &&
          p.x - p.radius < platform.x + platform.w &&
          p.y + p.radius > platform.y &&
          p.y - p.radius < platform.y + platform.h;

        if (hitPlatform) {
          blocked = true;
          break;
        }
      }
    }

    if (blocked) {
      projectiles.splice(i, 1);
      continue;
    }

    const target = p.owner === player ? cpu : player;

    const hit =
      p.x + p.radius > target.x &&
      p.x - p.radius < target.x + target.w &&
      p.y + p.radius > target.y &&
      p.y - p.radius < target.y + target.h;

    if (
      hit &&
      !target.respawning &&
      target.invincible <= 0
    ) {
      const originalFacing = p.owner.facing;

      p.owner.facing = Math.sign(p.vx) || originalFacing;

      applyHit(
        p.owner,
        target,
        p.damage || 13,
        "side",
        "special"
      );

      p.owner.facing = originalFacing;

      projectiles.splice(i, 1);
      continue;
    }

    if (
      p.life <= 0 ||
      p.x < -60 ||
      p.x > W + 60
    ) {
      projectiles.splice(i, 1);
    }
  }
}

// ======================================
// PROJECTILE DRAW
// ======================================

function drawProjectiles() {
  projectiles.forEach(p => {
    ctx.save();

    ctx.shadowBlur = p.kind === "charge" ? 28 : 16;
    ctx.shadowColor = p.color;
    ctx.fillStyle = p.color;

    if (p.kind === "shockwave") {
      ctx.fillRect(
        p.x - 15,
        p.y - 7,
        30,
        14
      );

      ctx.fillStyle = "#ffffff";

      ctx.fillRect(
        p.x - 9,
        p.y - 3,
        18,
        4
      );
    } else {
      ctx.beginPath();

      ctx.arc(
        p.x,
        p.y,
        p.radius,
        0,
        Math.PI * 2
      );

      ctx.fill();

      ctx.fillStyle = "#ffffff";

      ctx.beginPath();

      ctx.arc(
        p.x - 3,
        p.y - 3,
        Math.max(3, p.radius * 0.3),
        0,
        Math.PI * 2
      );

      ctx.fill();
    }

    ctx.restore();
  });
}
// ======================================
// CHARACTER SPECIAL SYSTEM
// ======================================

// ======================================
// A: BURST IMPACT
// ======================================

function spawnShockwave(f) {
  const directions = [-1, 1];

  directions.forEach(direction => {
    projectiles.push({
      x: f.x + f.w / 2 + direction * 20,
      y: f.y + f.h - 8,

      vx: direction * 8,

      owner: f,
      color: "#20cfff",

      life: 42,
      radius: 14,
      damage: 14,

      kind: "shockwave",
      ignorePlatforms: true
    });
  });

  spawnParticles(
    f.x + f.w / 2,
    f.y + f.h,
    "#20cfff",
    22,
    7
  );

  shake = Math.max(shake, 8);

  playSound("special");
}

// ======================================
// B: CHARGE SHOT
// ======================================

function spawnChargedProjectile(f, charge) {
  const power = clamp(charge, 0, 1);

  const radius = 9 + power * 11;
  const damage = 9 + power * 13;
  const speed = 8 + power * 5;

  projectiles.push({
    x: f.x + f.w / 2 + f.facing * 25,
    y: f.y + 25,

    vx: f.facing * speed,

    owner: f,
    color: "#64e58b",

    life: 110,
    radius,

    damage,
    kind: "charge"
  });

  spawnParticles(
    f.x + f.w / 2,
    f.y + 25,
    "#64e58b",
    8 + Math.round(power * 15),
    4 + power * 5
  );

  playSound("special");
}

function beginRangerCharge(f) {
  if (
    f.character.id !== "B" ||
    f.cooldown > 0 ||
    f.specialCharging ||
    f.respawning ||
    f.shield ||
    f.dodging > 0 ||
    f.grabbedBy ||
    f.grabbingTarget ||
    gameOver
  ) return;

  f.specialCharging = true;
  f.specialCharge = 0;

  spawnParticles(
    f.x + f.w / 2,
    f.y + 15,
    "#64e58b",
    5,
    2
  );
}

function releaseRangerCharge(f) {
  if (!f.specialCharging) return;

  f.specialCharging = false;

  if (
    gameOver ||
    f.respawning ||
    f.grabbedBy ||
    f.grabbingTarget
  ) {
    f.specialCharge = 0;
    return;
  }

  const charge = clamp(f.specialCharge / 90, 0.1, 1);

  spawnChargedProjectile(f, charge);

  f.cooldown = 55 + charge * 25;
  f.attack = 12;
  f.attackType = "special";

  f.specialCharge = 0;
}

// ======================================
// C: SKY DASH
// ======================================

function startSkyDash(f) {
  if (
    f.cooldown > 0 ||
    f.respawning ||
    f.shield ||
    f.dodging > 0 ||
    f.grabbedBy ||
    f.grabbingTarget ||
    gameOver
  ) return;

  let dx = 0;
  let dy = 0;

  if (f === player) {
    if (keys["a"] || keys["arrowleft"]) dx--;
    if (keys["d"] || keys["arrowright"]) dx++;

    if (keys["w"] || keys["arrowup"]) dy--;
    if (keys["s"] || keys["arrowdown"]) dy++;
  } else {
    dx = Math.sign(
      player.x + player.w / 2 -
      (f.x + f.w / 2)
    );

    dy = Math.sign(
      player.y + player.h / 2 -
      (f.y + f.h / 2)
    );
  }

  if (dx === 0 && dy === 0) {
    dx = f.facing;
  }

  const length = Math.hypot(dx, dy) || 1;

  dx /= length;
  dy /= length;

  f.specialDashVx = dx * 14;
  f.specialDashVy = dy * 11;

  f.specialDashTimer = 12;
  f.specialDashHit = false;

  f.vx = f.specialDashVx;
  f.vy = f.specialDashVy;

  f.cooldown = 70;

  f.attack = 15;
  f.attackType = "special";

  if (dx !== 0) {
    f.facing = dx < 0 ? -1 : 1;
  }

  spawnParticles(
    f.x + f.w / 2,
    f.y + f.h / 2,
    "#c28aff",
    18,
    6
  );

  playSound("special");
}

// ======================================
// SPECIAL UPDATE
// ======================================

function updateSpecialMoves(f, defender) {
  if (f.specialCharging) {
    f.specialCharge = Math.min(
      90,
      f.specialCharge + 1
    );
  }

  if (f.specialDashTimer <= 0) return;

  f.vx = f.specialDashVx;
  f.vy = f.specialDashVy;

  f.specialDashTimer--;

  spawnParticles(
    f.x + f.w / 2,
    f.y + f.h / 2,
    "#c28aff",
    2,
    2
  );

  const hit =
    f.x + f.w > defender.x &&
    f.x < defender.x + defender.w &&
    f.y + f.h > defender.y &&
    f.y < defender.y + defender.h;

  if (
    hit &&
    !f.specialDashHit &&
    !defender.respawning &&
    defender.invincible <= 0
  ) {
    applyHit(
      f,
      defender,
      12,
      "side",
      "special"
    );

    f.specialDashHit = true;
  }

  if (f.specialDashTimer <= 0) {
    f.specialDashVx = 0;
    f.specialDashVy = 0;
  }
}

// ======================================
// ATTACK
// ======================================

function getAttackDirection(f) {
  if (f === player) {
    if (keys["w"] || keys["arrowup"]) return "up";
    if (keys["s"] || keys["arrowdown"]) return "down";
  }

  if (f === cpu && onlineMode) {
    if (onlineRemoteInput.jump) return "up";
  }

  return "side";
}

function attack(attacker, defender, type) {
  if (
    attacker.cooldown > 0 ||
    attacker.shield ||
    attacker.dodging > 0 ||
    attacker.grabbedBy ||
    attacker.grabbingTarget ||
    attacker.respawning ||
    defender.respawning ||
    gameOver
  ) return;

  const direction = getAttackDirection(attacker);

  attacker.attack = type === "smash" ? 18 : 12;
  attacker.attackType = type;
  attacker.attackDirection = direction;
  attacker.attackHit = false;

  attacker.cooldown =
    type === "special" ? 45 :
    type === "smash" ? 32 : 22;

  // CHARACTER SPECIAL
  if (type === "special") {
    const id = attacker.character.id;

    // A: BURST IMPACT
    if (id === "A") {
      spawnShockwave(attacker);

      attacker.cooldown = 65;
      attacker.attack = 16;
      attacker.attackType = "special";

      return;
    }

    // B: CHARGE SHOT
    // CPU uses a medium-strength shot.
    if (id === "B") {
      spawnChargedProjectile(attacker, 0.55);

      attacker.cooldown = 65;
      attacker.attack = 12;
      attacker.attackType = "special";

      return;
    }

    // C: SKY DASH
    if (id === "C") {
      startSkyDash(attacker);
      return;
    }
  }

  let damage =
    type === "smash" ? 18 :
    type === "special" ? 15 : 8;

  if (attacker.character.id === "A") {
    if (type === "normal") {
      damage *= attacker.character.normalMultiplier;
    }

    if (type === "smash") {
      damage *= attacker.character.smashMultiplier;
    }
  }

  if (
    attacker.character.id === "C" &&
    !attacker.grounded
  ) {
    damage *= attacker.character.airMultiplier;
  }

  const range =
    type === "smash" ? 105 :
    type === "special" ? 95 : 75;

  let hitX = attacker.x + attacker.w / 2;
  let hitY = attacker.y + attacker.h / 2;

  if (direction === "up") {
    hitY -= 55;
  } else if (direction === "down") {
    hitY += 55;
  } else {
    hitX += attacker.facing * 48;
  }

  const targetX = defender.x + defender.w / 2;
  const targetY = defender.y + defender.h / 2;

  const dx = targetX - hitX;
  const dy = targetY - hitY;

  const blocked = isAttackBlocked(
    hitX,
    hitY,
    targetX,
    targetY
  );

  const hit =
    !blocked &&
    Math.abs(dx) < range * 0.65 &&
    Math.abs(dy) < range * 0.65;

  if (hit && defender.invincible <= 0) {
    applyHit(
      attacker,
      defender,
      damage,
      direction,
      type
    );
  }
}
// ======================================
// DODGE
// ======================================

function dodge(f) {
  if (
    gameOver ||
    f.dodgeCooldown > 0 ||
    f.shield ||
    f.dodging > 0 ||
    f.grabbedBy ||
    f.grabbingTarget
  ) return;

  let dx = 0;
  let dy = 0;

  if (keys["a"] || keys["arrowleft"]) dx--;
  if (keys["d"] || keys["arrowright"]) dx++;
  if (keys["w"] || keys["arrowup"]) dy--;
  if (keys["s"] || keys["arrowdown"]) dy++;

  if (dx === 0 && dy === 0) dx = f.facing;

  const length = Math.hypot(dx, dy) || 1;

  dx /= length;
  dy /= length;

  if (f.grounded) {
    f.vx = dx * 10;
    f.vy = 0;

    f.dodging = 15;
    f.invincible = 15;
    f.dodgeCooldown = 38;
  } else {
    if (f.airDodgeUsed) return;

    f.vx = dx * 8;
    f.vy = dy * 8;

    f.dodging = 18;
    f.invincible = 18;
    f.dodgeCooldown = 30;

    f.airDodgeUsed = true;
  }
}

// ======================================
// SHIELD
// ======================================

function updateShield() {
  player.shield =
    !!keys["u"] &&
    player.dodging <= 0 &&
    player.attack <= 0 &&
    !player.grabbedBy &&
    !player.grabbingTarget &&
    !gameOver;
}

// ======================================
// RESPAWN
// ======================================

function respawn(f) {
  if (f.respawning) return;

  if (f.grabbedBy) {
    f.grabbedBy.grabbingTarget = null;
    f.grabbedBy = null;
  }

  if (f.grabbingTarget) {
    f.grabbingTarget.grabbedBy = null;
    f.grabbingTarget = null;
  }

  f.stocks--;

  if (f.stocks <= 0) {
    gameOver = true;
    return;
  }

  f.respawnPlatformX = f === player ? 220 : 650;
  f.respawnPlatformY = 125;

  f.x = f.respawnPlatformX + 15;
  f.y = f.respawnPlatformY - f.h;

  f.vx = 0;
  f.vy = 0;

  f.damage = 0;
  f.grounded = true;
  f.jumps = 0;
  f.dropPlatformIndex = -1;

  f.attack = 0;
  f.cooldown = 0;

  f.dodging = 0;
  f.dodgeCooldown = 0;
  f.airDodgeUsed = false;
  f.shield = false;

  f.grabbingTarget = null;
  f.grabbedBy = null;
  f.grabTimer = 0;

  f.respawning = true;
  f.respawnTimer = 300;

  f.invincible = 0;
}

// ======================================
// BLAST ZONE
// ======================================

function checkFall(f) {
  if (gameOver || f.respawning) return;

  const outside =
    f.x + f.w < BLAST_ZONE.left ||
    f.x > BLAST_ZONE.right ||
    f.y + f.h < BLAST_ZONE.top ||
    f.y > BLAST_ZONE.bottom;

  if (outside && f.invincible <= 0) {
    respawn(f);
  }
}

// ======================================
// PLAYER CONTROL
// ======================================

function updatePlayer() {
  if (player.respawning) return;
  if (gameOver) return;

  if (
    player.shield ||
    player.dodging > 0 ||
    player.grabbedBy ||
    player.grabbingTarget
  ) return;

  if (keys["a"] || keys["arrowleft"]) {
    player.vx -= 0.8;
    player.facing = -1;
  }

  if (keys["d"] || keys["arrowright"]) {
    player.vx += 0.8;
    player.facing = 1;
  }

  player.vx = clamp(player.vx, -6, 6);
}

// ======================================
// CPU AI
// ======================================

function updateCPU() {
  if (cpu.respawning) return;

  if (
    gameOver ||
    cpu.grabbedBy ||
    cpu.grabbingTarget
  ) return;

  if (cpu.aiTimer > 0) {
    cpu.aiTimer--;
    return;
  }

  const distance = player.x - cpu.x;

  cpu.facing = distance >= 0 ? 1 : -1;

  const abs = Math.abs(distance);

  const offstage =
    cpu.x < 115 ||
    cpu.x + cpu.w > 845 ||
    cpu.y > 390;

  if (offstage) {
    const target =
      cpu.x < 115 ? 230 :
      cpu.x > 845 ? 730 :
      480;

    const direction = Math.sign(target - cpu.x);

    cpu.vx += direction * 1.4;
    cpu.vx = clamp(cpu.vx, -8, 8);

    if (
      cpu.jumps < cpu.maxJumps &&
      (
        cpu.grounded ||
        cpu.y > 250 ||
        cpu.x < 130 ||
        cpu.x > 830
      )
    ) {
      jump(cpu);
    }

    cpu.aiTimer = 2;
    return;
  }

  if (abs > 65) {
    cpu.vx += Math.sign(distance) * 1.4;
    cpu.vx = clamp(cpu.vx, -8, 8);
  } else {
    const chance = Math.random();

    if (abs < 55 && chance < 0.16) {
      grab(cpu, player);
    } else if (chance < 0.55) {
      const type =
        chance < 0.22 ? "smash" :
        chance < 0.38 ? "special" :
        "normal";

      attack(cpu, player, type);
    }
  }

  if (
    cpu.grounded &&
    Math.random() < 0.035
  ) {
    jump(cpu);
  }

  cpu.aiTimer = 2;
}
// ======================================
// HUD
// ======================================

function drawHUD() {
  rect(0, 0, W, 65, "#101026dd");

  text(player.character.name, 30, 28, 21, player.color, "left");
  text(Math.round(player.damage) + "%", 30, 57, 28, "#ffffff", "left");

  text(
    "STOCK: " + "● ".repeat(player.stocks),
    155,
    42,
    15,
    "#ffffff",
    "left"
  );

  text(cpu.character.name, 930, 28, 21, cpu.color, "right");
  text(Math.round(cpu.damage) + "%", 930, 57, 28, "#ffffff", "right");

  text(
    "STOCK: " + "● ".repeat(cpu.stocks),
    805,
    42,
    15,
    "#ffffff",
    "right"
  );

  text(
    "H: GRAB / THROW     SHIFT: DODGE     U: SHIELD",
    480,
    52,
    12,
    "#b9caff"
  );

  if (player.grabbingTarget) {
    text("GRAB! PRESS H TO THROW", 480, 95, 17, "#ffe45c");
  }
}

// ======================================
// GAME OVER
// ======================================

function drawGameOver() {
  if (!gameOver) return;

  rect(0, 0, W, H, "#000000aa");

  const result = onlineMode
    ? player.stocks > 0 ? "YOU WIN!" : "YOU LOSE!"
    : player.stocks > 0 ? "YOU WIN!" : "CPU WINS!";

  text(
    result,
    W / 2,
    235,
    48,
    "#ffe45c"
  );

  text("PRESS R TO RESTART", W / 2, 290, 20, "#ffffff");
}

// ======================================
// START BATTLE
// ======================================

function startBattle() {
  player = createFighter(260, playerCharacter, 1);
  cpu = createFighter(680, cpuCharacter, -1);

  projectiles.length = 0;
  particles.length = 0;
  effects.length = 0;

  shake = 0;
  hitStop = 0;
  gameOver = false;
  gameState = "battle";

  onlineRemoteInput = {
    left: false,
    right: false,
    jump: false
  };

  onlinePreviousJump = false;

  for (const key in keys) {
    keys[key] = false;
  }

  const status = document.getElementById("status");

  if (status) {
    status.textContent = onlineMode
      ? "ONLINE BATTLE!"
      : "FIGHT!";
  }
}

// ======================================
// RESTART
// ======================================

function restart() {
  startBattle();
}

// ======================================
// MENU
// ======================================

function menuConfirm() {
  if (gameState === "title") {
    if (menuIndex === 0) {
      onlineMode = false;

      gameState = "select";
      selectingCPU = false;
      selectIndex = 0;

    } else if (menuIndex === 1) {
      startOnlineConnection();

    } else if (menuIndex === 2) {
      gameState = "howto";

    } else if (menuIndex === 3) {
      gameState = "about";
    }

    return;
  }

  if (gameState === "select") {
    const selected = choices[selectIndex];

    if (onlineMode) {
      onlineSelectedCharacter = chooseCharacter(selected);
      onlineReady = true;

      document.getElementById("status").textContent =
        "WAITING FOR OPPONENT...";

      if (onlineConnection && onlineConnection.open) {
        onlineConnection.send({
          type: "character",
          character: onlineSelectedCharacter.id
        });
      }

      tryStartOnlineBattle();
      return;
    }

    if (!selectingCPU) {
      playerCharacter = chooseCharacter(selected);
      selectingCPU = true;
      selectIndex = 0;
    } else {
      cpuCharacter = chooseCharacter(selected);
      startBattle();
    }
  }
}

function moveSelection(direction) {
  if (gameState === "title") {
    menuIndex = (menuIndex + direction + 4) % 4;
    return;
  }

  if (gameState === "select") {
    selectIndex =
      (selectIndex + direction + choices.length) % choices.length;
  }
}

// ======================================
// KEYBOARD
// ======================================

window.addEventListener("keydown", e => {
  const key = e.key.toLowerCase();

  if (
    [
      " ",
      "arrowleft",
      "arrowright",
      "arrowup",
      "arrowdown"
    ].includes(key)
  ) {
    e.preventDefault();
  }

  if (keys[key]) return;

  keys[key] = true;

  if (gameState !== "battle") {
    if (key === "arrowleft" || key === "a") {
      moveSelection(-1);
    }

    if (key === "arrowright" || key === "d") {
      moveSelection(1);
    }

    if (key === "enter" || key === " ") {
      menuConfirm();
    }

    if (key === "escape" || key === "backspace") {
      if (gameState === "select") {
        if (onlineMode) {
          onlineMode = false;
          onlineReady = false;
          onlineOpponentReady = false;
          onlineSelectedCharacter = null;
          onlineOpponentCharacter = null;

          if (onlineConnection) {
            onlineConnection.close();
            onlineConnection = null;
          }

          if (onlinePeer) {
            onlinePeer.destroy();
            onlinePeer = null;
          }

          gameState = "title";
        } else if (selectingCPU) {
          selectingCPU = false;
          selectIndex = 0;
        } else {
          gameState = "title";
        }
      } else {
        gameState = "title";
      }
    }

    return;
  }

  // BATTLE CONTROLS

  if (key === "w" || key === "arrowup") {
    jump(player);
  }

  if (key === "s" || key === "arrowdown") {
    const now = frame;

    if (now - player.lastDown < 16) {
      dropThrough(player);
      player.lastDown = 0;
    } else {
      player.lastDown = now;
    }
  }

  if (key === "j") {
    attack(player, cpu, "normal");
  }

  if (key === "k") {
    attack(player, cpu, "smash");
  }

  // SPECIAL
  if (key === "l") {
    if (player.character.id === "B") {
      beginRangerCharge(player);
    } else {
      attack(player, cpu, "special");
    }
  }

  if (key === "h") {
    if (player.grabbingTarget) {
      throwTarget(player);
    } else if (player.grabbedBy) {
      // Cannot throw while grabbed.
    } else {
      grab(player, cpu);
    }
  }

  if (key === "shift") {
    dodge(player);
  }

  if (key === "r" && gameOver) {
    restart();
  }
});

// KEY RELEASE

window.addEventListener("keyup", e => {
  const key = e.key.toLowerCase();

  keys[key] = false;

  if (
    key === "l" &&
    gameState === "battle" &&
    player.character.id === "B"
  ) {
    releaseRangerCharge(player);
  }
});

// WINDOW BLUR

window.addEventListener("blur", () => {
  if (player.specialCharging) {
    releaseRangerCharge(player);
  }

  for (const key in keys) {
    keys[key] = false;
  }
});
window.addEventListener("blur", () => {
  for (const key in keys) {
    keys[key] = false;
  }
});

// ======================================
// UPDATE
// ======================================

function update() {
  frame++;

  if (gameState !== "battle") return;

  updateEffects();

  if (hitStop > 0) {
    hitStop--;
    shake *= 0.86;
    return;
  }

  if (!gameOver) {
    updateShield();

    updatePlayer();

    if (onlineMode) {
      sendOnlineInput();
      updateOnlineOpponent();
    } else {
      updateCPU();
    }

    // SPECIAL MOVES
    updateSpecialMoves(player, cpu);
    updateSpecialMoves(cpu, player);

    updateGrab(player);
    updateGrab(cpu);

    updateFighter(player);
    updateFighter(cpu);

    updateProjectiles();

    checkFall(player);
    checkFall(cpu);
  }

  if (shake > 0) {
    shake *= 0.8;
  }

  if (shake < 0.2) {
    shake = 0;
  }
}

// ======================================
// ABOUT
// ======================================

function drawAbout() {
  drawBackground();

  rect(130, 85, 700, 370, "#101026ee");

  text("ABOUT WEB BRAWL", 480, 160, 35, "#00e5ff");
  text("PIXEL FIGHTING ARENA", 480, 220, 20, "#ffffff");
  text("Ver.0.8 - ONLINE MOVEMENT UPDATE", 480, 270, 17, "#ffe45c");
  text("A small browser fighting game.", 480, 325, 16, "#aaaacc");
  text("PRESS ENTER OR ESC TO RETURN", 480, 410, 14, "#00e5ff");
}

// ======================================
// DRAW
// ======================================

function draw() {
  ctx.clearRect(0, 0, W, H);

  if (gameState === "title") {
    drawTitleScreen();
    return;
  }

  if (gameState === "select") {
    drawCharacterSelect();
    return;
  }

  if (gameState === "howto") {
    drawHowTo();
    return;
  }

  if (gameState === "about") {
    drawAbout();
    return;
  }

  ctx.save();

  if (shake > 0.5) {
    ctx.translate(
      (Math.random() - 0.5) * shake,
      (Math.random() - 0.5) * shake
    );
  }

  drawBackground();
  drawProjectiles();
  drawRespawnPlatforms();

  drawPixelFighter(player);
  drawPixelFighter(cpu);

  drawEffects();
  drawHUD();
  drawGameOver();

  ctx.restore();
}

// ======================================
// ERROR HANDLER
// ======================================

window.onerror = function(message, source, line, column) {
  document.body.innerHTML = `
    <div style="background:#200;color:white;padding:20px;font-size:16px;">
      <h2>WEB BRAWL ERROR</h2>
      <p>${message}</p>
      <p>Line: ${line}</p>
      <p>Column: ${column}</p>
    </div>
  `;
};

// ======================================
// MAIN LOOP
// ======================================

function loop() {
  update();
  draw();

  requestAnimationFrame(loop);
}

// ======================================
// INITIALIZE
// ======================================

const status = document.getElementById("status");

if (status) {
  status.textContent = "READY TO FIGHT!";
}

console.log("WEB BRAWL Ver.0.8 loaded!");

loop();
