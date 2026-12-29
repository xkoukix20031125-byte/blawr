
/* ======================================
   WEB BRAWL Ver.0.5
   DEFENSE + PLATFORM FIX
   - DOUBLE JUMP
   - DROP THROUGH SMALL PLATFORMS ONLY
   - CPU RECOVERY
   - DIRECTIONAL ATTACK
   - GROUND DODGE
   - AIR DODGE
   - SHIELD
   ====================================== */

const canvas = document.getElementById("game");
const ctx = canvas.getContext("2d");

const W = 960;
const H = 540;

const gravity = 0.455;
const floorY = 430;

let gameOver = false;
let frame = 0;
let shake = 0;

const keys = {};

const platforms = [
  { x: 105, y: 430, w: 750, h: 25, solid: true },
  { x: 260, y: 315, w: 145, h: 12, solid: false },
  { x: 555, y: 315, w: 145, h: 12, solid: false }
];

// ======================================
// CHARACTER
// ======================================

function createFighter(x, color, dark, name, facing) {
  return {
    x,
    y: floorY - 55,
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
    jumps: 0,
    maxJumps: 2,

    // Index of the platform being passed through.
    // -1 means no platform is being passed through.
    dropPlatformIndex: -1,

    lastDown: 0,

    attack: 0,
    attackType: "",
    attackDirection: "side",
    cooldown: 0,

    invincible: 0,

    dodgeCooldown: 0,
    airDodgeUsed: false,
    dodging: 0,
    shield: false,

    aiTimer: 0,
    platformIndex: 0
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

  for (let i = 0; i < 55; i++) {
    rect(
      (i * 173) % W,
      (i * 79) % 300,
      2,
      2,
      "#aaaaff"
    );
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
      p.x, p.y, p.w, p.h,
      i === 0 ? "#353b58" : "#7777b8"
    );

    rect(p.x, p.y, p.w, 4, "#00e5ff");
    rect(p.x, p.y + p.h, p.w, 5, "#17182e");
  });
}

// ======================================
// FIGHTER DRAW
// ======================================

function drawFighter(f) {
  if (f.invincible > 0 && frame % 6 < 3) return;

  const x = Math.round(f.x);
  const y = Math.round(f.y);

  ctx.fillStyle = "#00000055";
  ctx.beginPath();
  ctx.ellipse(
    x + f.w / 2,
    434,
    24,
    6,
    0, 0, Math.PI * 2
  );
  ctx.fill();

  rect(x + 5, y + 39, 10, 16, f.dark);
  rect(x + 20, y + 39, 10, 16, f.dark);

  rect(x + 3, y + 18, 29, 25, f.color);
  rect(x + 7, y + 22, 21, 15, f.dark);

  rect(x + 5, y, 27, 23, f.color);
  rect(x + 9, y + 5, 19, 10, "#ffe0b2");

  const eyeX = f.facing === 1 ? x + 24 : x + 10;
  rect(eyeX, y + 8, 4, 4, "#17172b");

  rect(
    f.facing === 1 ? x - 12 : x + 28,
    y + 21,
    16,
    6,
    f.dark
  );

  // Shield
  if (f.shield) {
    ctx.save();

    ctx.globalAlpha = 0.55;
    ctx.fillStyle = "#48dfff";
    ctx.strokeStyle = "#b9f7ff";
    ctx.lineWidth = 4;

    ctx.beginPath();
    ctx.ellipse(
      x + f.w / 2,
      y + f.h / 2,
      32,
      42,
      0,
      0,
      Math.PI * 2
    );

    ctx.fill();
    ctx.stroke();

    ctx.restore();
  }

  // Dodge effect
  if (f.dodging > 0) {
    ctx.save();
    ctx.globalAlpha = 0.4;
    ctx.fillStyle = "#ffffff";

    ctx.beginPath();
    ctx.arc(
      x + f.w / 2,
      y + f.h / 2,
      36,
      0,
      Math.PI * 2
    );

    ctx.fill();
    ctx.restore();
  }

  // Attack effect
  if (f.attack > 0) {
    ctx.save();
    ctx.globalAlpha = 0.8;

    let ax = x + f.w / 2;
    let ay = y + 25;

    if (f.attackDirection === "up") {
      ay -= 42;
    } else if (f.attackDirection === "down") {
      ay += 42;
    } else {
      ax += f.facing * 42;
    }

    ctx.fillStyle =
      f.attackType === "special"
        ? "#ffe45c"
        : f.attackType === "smash"
          ? "#ff9933"
          : "#ffffff";

    ctx.beginPath();
    ctx.arc(
      ax,
      ay,
      f.attackType === "smash" ? 24 : 17,
      0,
      Math.PI * 2
    );

    ctx.fill();
    ctx.restore();
  }
}

// ======================================
// PHYSICS
// ======================================

function updateFighter(f) {
  const previousBottom = f.y + f.h;

  f.x += f.vx;
  f.y += f.vy;

  f.vy += gravity;

  f.grounded = false;

  // Check whether the fighter has passed completely
  // through the platform they dropped from.
  if (f.dropPlatformIndex !== -1) {
    const p = platforms[f.dropPlatformIndex];

    if (!p || f.y > p.y + p.h + 2) {
      f.dropPlatformIndex = -1;
    }
  }

  // Platform collision.
  // Only the selected small platform is ignored.
  if (f.vy >= 0) {
    for (let i = 0; i < platforms.length; i++) {
      const p = platforms[i];

      if (i === f.dropPlatformIndex) {
        continue;
      }

      const currentBottom = f.y + f.h;

      const horizontal =
        f.x + f.w > p.x &&
        f.x < p.x + p.w;

      const crossed =
        previousBottom <= p.y + 2 &&
        currentBottom >= p.y;

      if (horizontal && crossed) {
        f.y = p.y - f.h;
        f.vy = 0;
        f.grounded = true;
        f.jumps = 0;
        f.platformIndex = i;
        f.airDodgeUsed = false;
        break;
      }
    }
  }

  f.vx *= 0.88;

  if (Math.abs(f.vx) < 0.05) {
    f.vx = 0;
  }

  if (f.cooldown > 0) f.cooldown--;
  if (f.attack > 0) f.attack--;
  if (f.invincible > 0) f.invincible--;
  if (f.dodgeCooldown > 0) f.dodgeCooldown--;
  if (f.dodging > 0) f.dodging--;
}

// ======================================
// JUMP / DOUBLE JUMP
// ======================================

function jump(f) {
  if (gameOver || f.shield) return;

  if (f.jumps < f.maxJumps) {
    f.vy = f.jumps === 0 ? -13 : -11.5;
    f.jumps++;

    f.grounded = false;
  }
}

// ======================================
// DROP THROUGH PLATFORM
// ======================================

function dropThrough(f) {
  if (!f.grounded || gameOver) return;

  const bottom = f.y + f.h;

  let standingPlatform = -1;

  for (let i = 0; i < platforms.length; i++) {
    const p = platforms[i];

    const horizontal =
      f.x + f.w > p.x &&
      f.x < p.x + p.w;

    const standing =
      Math.abs(bottom - p.y) < 5;

    if (horizontal && standing) {
      standingPlatform = i;
      break;
    }
  }

  // Large main platform cannot be passed through.
  if (standingPlatform <= 0) {
    return;
  }

  f.dropPlatformIndex = standingPlatform;
  f.y += 5;
  f.vy = 2;
  f.grounded = false;
}

// ======================================
// DIRECTIONAL ATTACK
// ======================================

function getAttackDirection(attacker) {
  if (attacker === player) {
    if (keys["w"] || keys["arrowup"]) {
      return "up";
    }

    if (keys["s"] || keys["arrowdown"]) {
      return "down";
    }
  }

  return "side";
}

function attack(attacker, defender, type) {
  if (
    attacker.cooldown > 0 ||
    attacker.shield ||
    attacker.dodging > 0 ||
    gameOver
  ) return;

  const direction = getAttackDirection(attacker);

  attacker.attack = type === "smash" ? 18 : 12;
  attacker.attackType = type;
  attacker.attackDirection = direction;

  attacker.cooldown =
    type === "special" ? 45 :
    type === "smash" ? 32 : 22;

  const range =
    type === "smash" ? 105 :
    type === "special" ? 95 : 75;

  const damage =
    type === "smash" ? 18 :
    type === "special" ? 15 : 8;

  let hitX = attacker.x + attacker.w / 2;
  let hitY = attacker.y + attacker.h / 2;

  let knockX = attacker.facing;
  let knockY = -0.5;

  if (direction === "up") {
    hitY -= 55;
    knockX = 0.25 * attacker.facing;
    knockY = -1;
  } else if (direction === "down") {
    hitY += 55;
    knockX = 0.25 * attacker.facing;
    knockY = 1;
  } else {
    hitX += attacker.facing * 48;
  }

  const defenderX = defender.x + defender.w / 2;
  const defenderY = defender.y + defender.h / 2;

  const dx = defenderX - hitX;
  const dy = defenderY - hitY;

  const hit =
    Math.abs(dx) < range * 0.65 &&
    Math.abs(dy) < range * 0.65;

  if (hit && defender.invincible <= 0) {
    if (defender.shield) {
      attacker.vx -= attacker.facing * 2;
      shake = 3;
      return;
    }

    defender.damage += damage;

    const power =
      4 + defender.damage * 0.105;

    defender.vx = knockX * power;
    defender.vy = knockY * power * 0.8;

    defender.jumps = Math.max(
      defender.jumps,
      1
    );

    defender.invincible = 24;
    shake = 10;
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
    f.dodging > 0
  ) return;

  let dx = 0;
  let dy = 0;

  if (keys["a"] || keys["arrowleft"]) dx--;
  if (keys["d"] || keys["arrowright"]) dx++;
  if (keys["w"] || keys["arrowup"]) dy--;
  if (keys["s"] || keys["arrowdown"]) dy++;

  if (dx === 0 && dy === 0) {
    dx = f.facing;
  }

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
    !gameOver;
}

// ======================================
// RESPAWN
// ======================================

function respawn(f) {
  f.stocks--;

  if (f.stocks <= 0) {
    gameOver = true;
    return;
  }

  f.x = f === player ? 260 : 680;
  f.y = floorY - f.h;

  f.vx = 0;
  f.vy = 0;

  f.damage = 0;
  f.grounded = true;

  f.jumps = 0;
  f.dropPlatformIndex = -1;
  f.platformIndex = 0;

  f.attack = 0;
  f.cooldown = 0;

  f.dodging = 0;
  f.dodgeCooldown = 0;
  f.airDodgeUsed = false;
  f.shield = false;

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
    f.x + f.w < -50 ||
    f.x > W + 50;

  if (outside && f.invincible <= 0) {
    respawn(f);
  }
}

// ======================================
// PLAYER CONTROL
// ======================================

function updatePlayer() {
  if (gameOver) return;

  if (player.shield || player.dodging > 0) {
    return;
  }

  if (keys["a"] || keys["arrowleft"]) {
    player.vx -= 0.8;
    player.facing = -1;
  }

  if (keys["d"] || keys["arrowright"]) {
    player.vx += 0.8;
    player.facing = 1;
  }

  player.vx = Math.max(
    -6,
    Math.min(6, player.vx)
  );
}

// ======================================
// CPU AI + RECOVERY
// ======================================

function updateCPU() {
  if (gameOver) return;

  if (cpu.aiTimer > 0) {
    cpu.aiTimer--;
    return;
  }

  const distance = player.x - cpu.x;

  cpu.facing = distance >= 0 ? 1 : -1;

  const center = 480;

  const offstage =
    cpu.x < 115 ||
    cpu.x + cpu.w > 845 ||
    cpu.y > 390;

  if (offstage) {
    const target =
      cpu.x < 115 ? 230 :
      cpu.x > 845 ? 730 :
      center;

    const direction = Math.sign(
      target - cpu.x
    );

    cpu.vx += direction * 0.9;

    cpu.vx = Math.max(
      -5,
      Math.min(5, cpu.vx)
    );

    if (
      cpu.jumps < 2 &&
      (
        cpu.grounded ||
        cpu.y > 250 ||
        cpu.x < 130 ||
        cpu.x > 830
      )
    ) {
      jump(cpu);
    }

    cpu.aiTimer = 4;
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

  ctx.fillText(player.damage + "%", 30, 57);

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

  ctx.fillText(cpu.damage + "%", 930, 57);

  ctx.font = "bold 15px Arial";

  ctx.fillText(
    "STOCK: " + "● ".repeat(cpu.stocks),
    805,
    42
  );

  ctx.textAlign = "center";

  ctx.font = "13px Arial";
  ctx.fillStyle = "#b9caff";

  ctx.fillText(
    "SHIFT: DODGE / AIR DODGE     U: SHIELD",
    W / 2,
    52
  );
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

  ctx.fillText(
    player.stocks > 0 ? "YOU WIN!" : "CPU WINS!",
    W / 2,
    235
  );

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
      260, "#20cfff", "#075caa", "NINJA", 1
    )
  );

  Object.assign(
    cpu,
    createFighter(
      680, "#ff5252", "#a51d42", "KNIGHT", -1
    )
  );

  for (const key in keys) {
    keys[key] = false;
  }

  gameOver = false;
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

  if (key === "l") {
    attack(player, cpu, "special");
  }

  if (key === "shift") {
    dodge(player);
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
    updateShield();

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

console.log("WEB BRAWL Ver.0.5 loaded!");
