const canvas = document.getElementById('gameCanvas');
const ctx = canvas.getContext('2d');
const scoreDisplay = document.getElementById('scoreDisplay');
const bestDisplay = document.getElementById('bestDisplay');
const timeDisplay = document.getElementById('timeDisplay');
const overlay = document.getElementById('gameOverlay');
const overlayTitle = document.getElementById('overlayTitle');
const overlayMessage = document.getElementById('overlayMessage');
const startButton = document.getElementById('startButton');
const pauseButton = document.getElementById('pauseButton');

const ROUND_SECONDS = 30;
const MAX_BANANAS = 24;
const BEST_SCORE_KEY = 'bananaBlitzBest';
let width = window.innerWidth;
let height = window.innerHeight;
let pixelRatio = 1;
let score = 0;
let bestScore = readBestScore();
let timeLeft = ROUND_SECONDS;
let gameState = 'ready';
let lastFrame = 0;
let lastHitTime = 0;
let combo = 0;
let spawnTimer = null;
const bananas = [];
const particles = [];

bestDisplay.textContent = formatScore(bestScore);

const bananaSprite = document.createElement('canvas');
bananaSprite.width = 120;
bananaSprite.height = 120;
const bananaContext = bananaSprite.getContext('2d');
bananaContext.font = '100px Arial';
bananaContext.textAlign = 'center';
bananaContext.textBaseline = 'middle';
bananaContext.fillText('🍌', 60, 60);

function formatScore(value) {
    return String(value).padStart(4, '0');
}

function readBestScore() {
    try {
        return Number(localStorage.getItem(BEST_SCORE_KEY)) || 0;
    } catch (error) {
        return 0;
    }
}

function resizeCanvas() {
    width = window.innerWidth;
    height = window.innerHeight;
    pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.round(width * pixelRatio);
    canvas.height = Math.round(height * pixelRatio);
    ctx.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);
}
window.addEventListener('resize', resizeCanvas);
resizeCanvas();

class Banana {
    constructor() {
        this.size = Math.random() * 30 + 40;
        this.radius = this.size * 0.4;
        this.mass = this.size;
        const margin = this.radius;
        this.x = margin + Math.random() * Math.max(1, width - margin * 2);
        const top = Math.min(125, height * 0.2);
        const bottom = Math.max(top, height - margin);
        this.y = top + Math.random() * Math.max(1, bottom - top);
        const speed = (Math.random() * 4 + 3) * 0.65;
        const angle = Math.random() * Math.PI * 2;
        this.vx = Math.cos(angle) * speed;
        this.vy = Math.sin(angle) * speed;
        this.rotation = Math.random() * Math.PI * 2;
        this.rotSpeed = (Math.random() - 0.5) * 0.1;
    }

    update(step) {
        this.x += this.vx * step;
        this.y += this.vy * step;
        this.rotation += this.rotSpeed * step;
        const maxX = Math.max(this.radius, width - this.radius);
        const maxY = Math.max(this.radius, height - this.radius);
        if (this.x < this.radius || this.x > maxX) {
            this.x = Math.min(maxX, Math.max(this.radius, this.x));
            this.vx *= -1;
        }
        if (this.y < this.radius || this.y > maxY) {
            this.y = Math.min(maxY, Math.max(this.radius, this.y));
            this.vy *= -1;
        }
    }

    draw() {
        ctx.save();
        ctx.translate(this.x, this.y);
        ctx.rotate(this.rotation);
        ctx.drawImage(bananaSprite, -this.size / 2, -this.size / 2, this.size, this.size);
        ctx.restore();
    }
}

class Particle {
    constructor(x, y) {
        this.x = x;
        this.y = y;
        const angle = Math.random() * Math.PI * 2;
        const speed = Math.random() * 9 + 3;
        this.vx = Math.cos(angle) * speed;
        this.vy = Math.sin(angle) * speed;
        this.life = 1;
        this.decay = Math.random() * 0.045 + 0.025;
        this.size = Math.random() * 5 + 2;
        this.color = Math.random() > 0.5 ? '#00ff7f' : '#f1f3ed';
    }

    update(step) {
        this.x += this.vx * step;
        this.y += this.vy * step;
        this.life -= this.decay * step;
        this.vy += 0.18 * step;
    }

    draw() {
        ctx.save();
        ctx.globalAlpha = Math.max(0, this.life);
        ctx.fillStyle = this.color;
        ctx.beginPath();
        ctx.arc(this.x, this.y, this.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }
}

function resolveCollision(first, second) {
    const dx = second.x - first.x;
    const dy = second.y - first.y;
    const distance = Math.hypot(dx, dy);
    const minimum = first.radius + second.radius;
    if (distance >= minimum) return;

    const safeDistance = distance || 0.01;
    const nx = dx / safeDistance;
    const ny = dy / safeDistance;
    const overlap = minimum - safeDistance;
    first.x -= nx * overlap / 2;
    first.y -= ny * overlap / 2;
    second.x += nx * overlap / 2;
    second.y += ny * overlap / 2;

    const relativeX = first.vx - second.vx;
    const relativeY = first.vy - second.vy;
    const impulse = 2 * (nx * relativeX + ny * relativeY) / (first.mass + second.mass);
    first.vx -= impulse * second.mass * nx;
    first.vy -= impulse * second.mass * ny;
    second.vx += impulse * first.mass * nx;
    second.vy += impulse * first.mass * ny;
}

function spawnBanana() {
    if (gameState !== 'playing') return;
    if (bananas.length < MAX_BANANAS) bananas.push(new Banana());
    spawnTimer = window.setTimeout(spawnBanana, Math.random() * 650 + 350);
}

function updateScore() {
    scoreDisplay.textContent = formatScore(score);
}

function showOverlay(title, message, buttonText) {
    overlayTitle.textContent = title;
    overlayMessage.textContent = message;
    startButton.textContent = buttonText;
    overlay.hidden = false;
    startButton.focus();
}

function startRound() {
    window.clearTimeout(spawnTimer);
    bananas.length = 0;
    particles.length = 0;
    score = 0;
    combo = 0;
    timeLeft = ROUND_SECONDS;
    lastHitTime = 0;
    gameState = 'playing';
    updateScore();
    timeDisplay.textContent = String(ROUND_SECONDS);
    overlay.hidden = true;
    pauseButton.hidden = false;
    pauseButton.textContent = 'Pause';
    lastFrame = performance.now();
    spawnBanana();
}

function resumeRound() {
    gameState = 'playing';
    overlay.hidden = true;
    pauseButton.textContent = 'Pause';
    lastFrame = performance.now();
    spawnBanana();
}

function finishRound() {
    gameState = 'finished';
    window.clearTimeout(spawnTimer);
    pauseButton.hidden = true;
    if (score > bestScore) {
        bestScore = score;
        bestDisplay.textContent = formatScore(bestScore);
        try { localStorage.setItem(BEST_SCORE_KEY, String(bestScore)); } catch (error) { /* Best score stays for this visit. */ }
    }
    showOverlay('Time’s up!', `You caught ${score} points worth of bananas. Your best is ${bestScore}.`, 'Play again');
}

startButton.addEventListener('click', () => {
    if (gameState === 'paused') resumeRound();
    else startRound();
});

pauseButton.addEventListener('click', () => {
    if (gameState === 'playing') {
        gameState = 'paused';
        pauseButton.textContent = 'Resume';
        showOverlay('Paused', 'The bananas can wait. Ready when you are.', 'Resume');
    } else if (gameState === 'paused') {
        resumeRound();
    }
});

window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && gameState === 'playing') pauseButton.click();
    else if (event.key === 'Escape' && gameState === 'paused') resumeRound();
});

canvas.addEventListener('pointerdown', (event) => {
    if (gameState !== 'playing') return;
    event.preventDefault();
    const rect = canvas.getBoundingClientRect();
    const pointerX = event.clientX - rect.left;
    const pointerY = event.clientY - rect.top;
    for (let i = bananas.length - 1; i >= 0; i--) {
        const banana = bananas[i];
        if (Math.hypot(pointerX - banana.x, pointerY - banana.y) < banana.radius * 1.5) {
            bananas.splice(i, 1);
            const now = performance.now();
            combo = now - lastHitTime < 1100 ? combo + 1 : 1;
            lastHitTime = now;
            score += 10 + Math.min(combo - 1, 5) * 5;
            updateScore();
            for (let particle = 0; particle < 22; particle++) particles.push(new Particle(banana.x, banana.y));
            break;
        }
    }
}, { passive: false });

function loop(now) {
    const elapsed = Math.min(48, now - (lastFrame || now));
    const step = elapsed / 16.667;
    lastFrame = now;
    ctx.clearRect(0, 0, width, height);

    if (gameState === 'playing') {
        timeLeft -= elapsed / 1000;
        timeDisplay.textContent = String(Math.max(0, Math.ceil(timeLeft)));
        if (timeLeft <= 0) finishRound();
        for (let i = 0; i < bananas.length; i++) {
            for (let j = i + 1; j < bananas.length; j++) resolveCollision(bananas[i], bananas[j]);
        }
        for (const banana of bananas) banana.update(step);
        for (let i = particles.length - 1; i >= 0; i--) {
            particles[i].update(step);
            if (particles[i].life <= 0) particles.splice(i, 1);
        }
    }

    for (const banana of bananas) banana.draw();
    for (const particle of particles) particle.draw();
    window.requestAnimationFrame(loop);
}

window.requestAnimationFrame(loop);
