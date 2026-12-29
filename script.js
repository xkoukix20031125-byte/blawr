
/* ======================================
   WEB BRAWL Ver.0.2
   PLATFORM COLLISION + BLAST ZONE
   ====================================== */

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

const W = 960;
const H = 540;

const gravity = 0.65;

let gameOver = false;
let frame = 0;
let shake = 0;

const keys = {};

// ======================================
// STAGE
// ======================================

const platforms = [
  { x: 105, y: 430, w: 750, h: 25 },
  { x: 260, y: 315, w: 145, h: 12 },
  { x: 555, y: 315, w: 145, h: 12 }
];

// ======================================
// CHARACTERS
// ======================================

function createFighter(x, color, dark, name, facing) {
  return {
    x,
    y: 430 - 55,
    vx: 0,
    vy: 0,

    w: 34,
    h: 55,

    color,
    dark,
    name,
    facing,

    damage: 0,
    stocks: 3,

    grounded: true,

    attack: 0,
    attackType: "",
    cooldown: 0,

    invincible: 0,

    aiTimer: 0
  };
}

const player = createFighter(
  260, "#20cfff", "#075caa", "NINJA", 1
);

const cpu = createFighter(
  680, "#ff5252", "#a51d42", "KNIGHT", -1
);

// ======================================
// DRAW HELPERS
// ======================================

function rect(x, y, w, h, color) {
  ctx.fillStyle = color;
  ctx.fillRect(
    Math.round(x),
    Math.round(y),
    w,
    h
  );
}

// ======================================
// BACKGROUND
// ======================================

function drawBackground() {
  const gradient = ctx.createLinearGradient(0, 0, 0, H);

  gradient.addColorStop(0, "#17183d");
  gradient.addColorStop(1, "#34346d");

  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, W, H);

  // Stars
  for (let i = 0; i < 55; i++) {
    const x = (i * 173) % W;
    const y = (i * 79) % 300;

    rect(x, y, 2, 2, "#aaaaff");
  }

  // Moon
  ctx.fillStyle = "#eeeaff";

  ctx.beginPath();
  ctx.arc(790, 105, 38, 0, Math.PI * 2);
  ctx.fill();

  // Buildings
  for (let i = 0; i < 12; i++) {
    const x = i * 85;
    const height = 65 + (i * 37) % 100;

    rect(
      x,
      430 - height,
      65,
      height,
      "#24264e"
    );

    for (let j = 0; j < 3; j++) {
      rect(
        x + 12 + j * 17,
        430 - height + 15,
        7,
        9,
        "#6263a0"
      );
    }
  }

  // Platforms
  platforms.forEach((p, index) => {
    rect(
      p.x,
      p.y,
      p.w,
      p.h,
      index === 0 ? "#353b58" : "#7777b8"
    );

    rect(
      p.x,
      p.y,
      p.w,
      4,
      "#00e5ff"
    );

    rect(
      p.x,
      p.y + p.h,
      p.w,
      5,
      "#17182e"
    );
  });
}

// ======================================
// CHARACTER DRAW
// ======================================

function drawFighter(f) {
  if (
    f.invincible > 0 &&
    frame % 6 < 3
  ) return;

  const x = Math.round(f.x);
  const y = Math.round(f.y);

  // Shadow
  ctx.fillStyle = "#00000055";

  ctx.beginPath();

  ctx.ellipse(
    x + f.w / 2,
    434,
    24,
    6,
    0,
    0,
    Math.PI * 2
  );

  ctx.fill();

  // Legs
  rect(x + 5, y + 39, 10, 16, f.dark);
  rect(x + 20, y + 39, 10, 16, f.dark);

  // Body
  rect(x + 3, y + 18, 29, 25, f.color);
  rect(x + 7, y + 22, 21, 15, f.dark);

  // Head
  rect(x + 5, y, 27, 23, f.color);
  rect(x + 9, y + 5, 19, 10, "#ffe0b2");

  // Eye
  const eyeX =
    f.facing === 1 ? x + 24 : x + 10;

  rect(eyeX, y + 8, 4, 4, "#17172b");

  // Scarf
  rect(
    f.facing === 1 ? x - 12 : x + 28,
    y + 21,
    16,
    6,
    f.dark
  );

  // Attack effect
  if (f.attack > 0) {
    ctx.save();

    ctx.globalAlpha = 0.7;

    if (f.attackType === "special") {
      ctx.fillStyle = "#ffe45c";

      ctx.beginPath();

      ctx.arc(
        x + (f.facing === 1 ? 48 : -14),
        y + 25,
        24,
        0,
        Math.PI * 2
      );

      ctx.fill();
    } else {
      rect(
        f.facing === 1 ? x + 30 : x - 32,
        y + 15,
        35,
        12,
        f.attackType === "smash"
          ? "#ffcc33"
          : "#ffffff"
      );
    }

    ctx.restore();
  }
}

// ======================================
// PHYSICS + PLATFORM COLLISION
// ======================================

function updateFighter(f) {
  const previousBottom = f.y + f.h;

  f.x += f.vx;
  f.y += f.vy;

  f.vy += gravity;

  f.grounded = false;

  // Landing on platforms
  if (f.vy >= 0) {
    for (const p of platforms) {
      const currentBottom = f.y + f.h;

      const horizontalOverlap =
        f.x + f.w > p.x &&
        f.x < p.x + p.w;

      const crossedTop =
        previousBottom <= p.y + 2 &&
        currentBottom >= p.y;

      if (horizontalOverlap && crossedTop) {
        f.y = p.y - f.h;
        f.vy = 0;
        f.grounded = true;

        break;
      }
    }
  }

  // Friction
  f.vx *= 0.88;

  if (Math.abs(f.vx) < 0.05) {
    f.vx = 0;
  }

  if (f.cooldown > 0) f.cooldown--;
  if (f.attack > 0) f.attack--;
  if (f.invincible > 0) f.invincible--;
}

// ======================================
// JUMP
// ======================================

function jump(f) {
  if (f.grounded && !gameOver) {
    f.vy = -13;
    f.grounded = false;
  }
}

// ======================================
// ATTACK
// ======================================

function attack(attacker, defender, type) {
  if (
    attacker.cooldown > 0 ||
    gameOver
  ) return;

  attacker.attack = type === "smash" ? 18 : 12;
  attacker.attackType = type;

  attacker.cooldown =
    type === "special" ? 45 : 25;

  const distance =
    defender.x - attacker.x;

  const inFront =
    distance * attacker.facing > 0;

  const close =
    Math.abs(distance) <
    (type === "smash" ? 100 : 75);

  const heightClose =
    Math.abs(defender.y - attacker.y) < 75;

  if (
    inFront &&
    close &&
    heightClose &&
    defender.invincible <= 0
  ) {
    const damage =
      type === "smash" ? 18 :
      type === "special" ? 15 : 8;

    defender.damage += damage;

    const power =
      4 + defender.damage * 0.105;

    defender.vx =
      attacker.facing * power;

    defender.vy = -power * 0.8;

    defender.invincible = 24;

    shake = 10;
  }
}

// ======================================
// RESPAWN
// ======================================

function respawn(f) {
  if (f.stocks <= 0) return;

  f.stocks--;

  if (f.stocks <= 0) {
    gameOver = true;
    return;
  }

  f.x = f === player ? 260 : 680;
  f.y = 430 - f.h;

  f.vx = 0;
  f.vy = 0;

  f.damage = 0;

  f.grounded = true;

  f.attack = 0;
  f.cooldown = 0;

  f.invincible = 100;
}

// ======================================
// BLAST ZONE
// ======================================

function checkFall(f) {
  if (gameOver) return;

  const outside =
    f.y > 590 ||
    f.y < -180 ||
    f.x + f.w < 20 ||
    f.x > 940;

  if (outside && f.invincible <= 0) {
    respawn(f);
  }
}

// ======================================
// PLAYER CONTROL
// ======================================

function updatePlayer() {
  if (gameOver) return;

  if (
    keys["a"] ||
    keys["arrowleft"]
  ) {
    player.vx -= 0.8;
    player.facing = -1;
  }

  if (
    keys["d"] ||
    keys["arrowright"]
  ) {
    player.vx += 0.8;
    player.facing = 1;
  }

  player.vx = Math.max(
    -6,
    Math.min(6, player.vx)
  );
}

// ======================================
// CPU AI
// ======================================

function updateCPU() {
  if (gameOver) return;

  const distance =
    player.x - cpu.x;

  cpu.facing =
    distance >= 0 ? 1 : -1;

  if (cpu.aiTimer > 0) {
    cpu.aiTimer--;
    return;
  }

  const abs = Math.abs(distance);

  if (abs > 65) {
    cpu.vx += Math.sign(distance) * 0.55;

    cpu.vx = Math.max(
      -4,
      Math.min(4, cpu.vx)
    );
  } else if (Math.random() < 0.65) {
    attack(
      cpu,
      player,
      Math.random() < 0.3
        ? "smash"
        : "normal"
    );
  }

  if (
    cpu.grounded &&
    Math.random() < 0.025
  ) {
    jump(cpu);
  }

  cpu.aiTimer = 8;
}

// ======================================
// HUD
// ======================================

function drawHUD() {
  rect(0, 0, W, 65, "#101026dd");

  ctx.textAlign = "left";

  ctx.font = "bold 21px Arial";
  ctx.fillStyle = player.color;

  ctx.fillText("NINJA", 30, 28);

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 28px Arial";

  ctx.fillText(
    player.damage + "%",
    30,
    57
  );

  ctx.font = "bold 15px Arial";

  ctx.fillText(
    "STOCK: " + "● ".repeat(player.stocks),
    155,
    42
  );

  ctx.textAlign = "right";

  ctx.fillStyle = cpu.color;
  ctx.font = "bold 21px Arial";

  ctx.fillText("KNIGHT", 930, 28);

  ctx.fillStyle = "#ffffff";
  ctx.font = "bold 28px Arial";

  ctx.fillText(
    cpu.damage + "%",
    930,
    57
  );

  ctx.font = "bold 15px Arial";

  ctx.fillText(
    "STOCK: " + "● ".repeat(cpu.stocks),
    805,
    42
  );

  ctx.textAlign = "center";
}

// ======================================
// GAME OVER
// ======================================

function drawGameOver() {
  if (!gameOver) return;

  rect(0, 0, W, H, "#000000aa");

  ctx.textAlign = "center";

  ctx.fillStyle = "#ffe45c";
  ctx.font = "bold 48px Arial";

  const winner =
    player.stocks > 0
      ? "YOU WIN!"
      : "CPU WINS!";

  ctx.fillText(winner, W / 2, 235);

  ctx.fillStyle = "#ffffff";
  ctx.font = "20px Arial";

  ctx.fillText(
    "PRESS R TO RESTART",
    W / 2,
    290
  );
}

// ======================================
// RESTART
// ======================================

function restart() {
  Object.assign(
    player,
    createFighter(
      260,
      "#20cfff",
      "#075caa",
      "NINJA",
      1
    )
  );

  Object.assign(
    cpu,
    createFighter(
      680,
      "#ff5252",
      "#a51d42",
      "KNIGHT",
      -1
    )
  );

  gameOver = false;
}

// ======================================
// KEYBOARD
// ======================================

window.addEventListener("keydown", e => {
  const key = e.key.toLowerCase();

  keys[key] = true;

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

  if (e.repeat) return;

  if (
    key === "w" ||
    key === "arrowup"
  ) jump(player);

  if (key === "j") {
    attack(player, cpu, "normal");
  }

  if (key === "k") {
    attack(player, cpu, "smash");
  }

  if (key === "l") {
    attack(player, cpu, "special");
  }

  if (key === "r" && gameOver) {
    restart();
  }
});

window.addEventListener("keyup", e => {
  keys[e.key.toLowerCase()] = false;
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

  if (!gameOver) {
    updatePlayer();
    updateCPU();

    updateFighter(player);
    updateFighter(cpu);

    checkFall(player);
    checkFall(cpu);
  }

  if (shake > 0) {
    shake *= 0.8;
  }
}

// ======================================
// DRAW
// ======================================

function draw() {
  ctx.save();

  if (shake > 0.5) {
    ctx.translate(
      (Math.random() - 0.5) * shake,
      (Math.random() - 0.5) * shake
    );
  }

  drawBackground();

  drawFighter(player);
  drawFighter(cpu);

  drawHUD();
  drawGameOver();

  ctx.restore();
}

// ======================================
// MAIN LOOP
// ======================================

function loop() {
  update();
  draw();

  requestAnimationFrame(loop);
}

loop();

console.log("WEB BRAWL Ver.0.2 loaded!");
