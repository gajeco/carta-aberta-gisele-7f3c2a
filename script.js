/* --------------------------------------------------------------------------
   Carta aberta — interações e primavera em Canvas
   Abertura do envelope, escrita gradual, pétalas com profundidade e reinício.
--------------------------------------------------------------------------- */

(() => {
  "use strict";

  const envelopeButton = document.getElementById("envelopeButton");
  const envelopeScene = document.getElementById("envelopeScene");
  const letterScene = document.getElementById("letterScene");
  const letterTitle = document.getElementById("letterTitle");
  const resetButton = document.getElementById("resetButton");
  const canvas = document.getElementById("petals");
  const context = canvas && canvas.getContext ? canvas.getContext("2d") : null;
  const poem = document.getElementById("poem");
  const closingNote = document.getElementById("closingNote");
  const finalVerse = document.querySelector(".verse--final");
  const verses = Array.from(document.querySelectorAll(".verse"));

  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
  const darkMode = window.matchMedia("(prefers-color-scheme: dark)");
  const smallScreen = window.matchMedia("(max-width: 600px)");

  let experienceState = "closed";
  let activeTimers = [];

  const spring = createSpringScene();

  // Espera respeitando a preferência por movimento reduzido.
  function wait(ms) {
    return new Promise((resolve) => {
      const timer = window.setTimeout(resolve, reduceMotion.matches ? 0 : ms);
      activeTimers.push(timer);
    });
  }

  function clearTimers() {
    activeTimers.forEach((timer) => window.clearTimeout(timer));
    activeTimers = [];
  }

  /* ------------------------------------------------------------------------
     Primavera em Canvas
     Sprites pré-renderizados mantêm o desenho leve: só transform/alpha mudam.
  ------------------------------------------------------------------------ */

  function createSpringScene() {
    const noop = {
      init() {},
      refresh() {},
      start() {},
      stop() {},
      setWind() {},
      peakBreeze() {},
      burstFrom() {}
    };
    if (!context) return noop;

    const PALETTES = {
      light: {
        petals: ["#c97389", "#d98a68", "#a98dc3", "#c98fa5", "#d9a184"],
        pollen: []
      },
      dark: {
        petals: ["#f2a7b8", "#ffc3a0", "#cdb8ff", "#ffe0c9", "#e8a6c8"],
        pollen: ["#ffe9b8", "#f6d1e6", "#d9c8ff"]
      }
    };

    const PETAL_WIDTH = 56;
    const PETAL_HEIGHT = 72;
    const SPRITE_WIDTH = 88;
    const SPRITE_HEIGHT = 104;

    let width = 0;
    let height = 0;
    let dpr = 1;
    let ambient = [];
    let bursts = [];
    let pollen = [];
    let sprites = [];
    let softSprites = [];
    let pollenSprite = null;
    let isDark = darkMode.matches;
    let frameId = null;
    let lastTime = 0;
    let windLevel = 0;
    let targetWind = 0;
    let gustPhase = 0;

    const pointer = { x: -9999, y: -9999, active: false };

    function random(min, max) {
      return min + Math.random() * (max - min);
    }

    function palette() {
      return isDark ? PALETTES.dark : PALETTES.light;
    }

    function listen(mediaQuery, handler) {
      if (mediaQuery.addEventListener) {
        mediaQuery.addEventListener("change", handler);
      } else if (mediaQuery.addListener) {
        mediaQuery.addListener(handler);
      }
    }

    function wrap(value, min, max) {
      const range = max - min;
      return ((value - min) % range + range) % range + min;
    }

    // Pétala alongada de cerejeira: fenda mínima e base afunilada.
    function tracePetal(target) {
      target.beginPath();
      target.moveTo(0, -PETAL_HEIGHT * 0.44);
      target.bezierCurveTo(
        PETAL_WIDTH * 0.19,
        -PETAL_HEIGHT * 0.53,
        PETAL_WIDTH * 0.5,
        -PETAL_HEIGHT * 0.36,
        PETAL_WIDTH * 0.48,
        -PETAL_HEIGHT * 0.08
      );
      target.bezierCurveTo(
        PETAL_WIDTH * 0.44,
        PETAL_HEIGHT * 0.24,
        PETAL_WIDTH * 0.21,
        PETAL_HEIGHT * 0.49,
        0,
        PETAL_HEIGHT * 0.52
      );
      target.bezierCurveTo(
        -PETAL_WIDTH * 0.19,
        PETAL_HEIGHT * 0.49,
        -PETAL_WIDTH * 0.42,
        PETAL_HEIGHT * 0.24,
        -PETAL_WIDTH * 0.46,
        -PETAL_HEIGHT * 0.08
      );
      target.bezierCurveTo(
        -PETAL_WIDTH * 0.5,
        -PETAL_HEIGHT * 0.36,
        -PETAL_WIDTH * 0.17,
        -PETAL_HEIGHT * 0.53,
        0,
        -PETAL_HEIGHT * 0.44
      );
      target.closePath();
    }

    function makePetalSprite(color, soft) {
      const sprite = document.createElement("canvas");
      sprite.width = SPRITE_WIDTH;
      sprite.height = SPRITE_HEIGHT;

      const target = sprite.getContext("2d");
      target.translate(SPRITE_WIDTH / 2, SPRITE_HEIGHT / 2);

      if (soft) target.filter = "blur(2.2px)";
      if (isDark) {
        target.shadowColor = color;
        target.shadowBlur = 14;
      } else {
        target.shadowColor = "rgba(120, 84, 66, 0.22)";
        target.shadowBlur = 3;
      }

      target.fillStyle = color;
      tracePetal(target);
      target.fill();
      target.filter = "none";
      target.shadowBlur = 0;

      target.globalCompositeOperation = "source-atop";
      const sheen = target.createLinearGradient(0, -PETAL_HEIGHT / 2, 0, PETAL_HEIGHT / 2);
      sheen.addColorStop(0, "rgba(255, 255, 255, 0.48)");
      sheen.addColorStop(0.5, "rgba(255, 255, 255, 0.1)");
      sheen.addColorStop(1, "rgba(255, 255, 255, 0)");
      target.fillStyle = sheen;
      target.fillRect(-SPRITE_WIDTH / 2, -SPRITE_HEIGHT / 2, SPRITE_WIDTH, SPRITE_HEIGHT);
      target.globalCompositeOperation = "source-over";

      target.strokeStyle = isDark
        ? "rgba(255, 255, 255, 0.3)"
        : "rgba(122, 78, 78, 0.3)";
      target.lineWidth = 0.9;
      target.beginPath();
      target.moveTo(0, -PETAL_HEIGHT * 0.25);
      target.quadraticCurveTo(1.5, 0, 0, PETAL_HEIGHT * 0.38);
      target.stroke();

      return sprite;
    }

    function makePollenSprite(color) {
      const sprite = document.createElement("canvas");
      sprite.width = 32;
      sprite.height = 32;

      const target = sprite.getContext("2d");
      const glow = target.createRadialGradient(16, 16, 0, 16, 16, 16);
      glow.addColorStop(0, "rgba(255, 255, 255, 0.95)");
      glow.addColorStop(0.25, color);
      glow.addColorStop(1, "rgba(255, 255, 255, 0)");
      target.fillStyle = glow;
      target.fillRect(0, 0, 32, 32);

      return sprite;
    }

    function buildAmbient() {
      const total = smallScreen.matches ? 52 : 84;
      const colors = palette().petals.length;

      return Array.from({ length: total }, (_, index) => {
        const foreground = index % 5 < 2;
        const depth = foreground ? random(0.62, 1) : random(0.12, 0.48);

        return {
          baseX: random(-20, width + 20),
          y: random(-height, height),
          depth,
          size: foreground
            ? random(isDark ? 14 : 16, isDark ? 26 : 30)
            : random(isDark ? 8 : 10, isDark ? 14 : 17),
          speed: foreground ? random(24, 48) : random(10, 22),
          amplitude: foreground ? random(20, 50) : random(8, 26),
          phase: random(0, Math.PI * 2),
          frequency: random(0.22, 0.55),
          rotation: random(0, Math.PI * 2),
          spin: random(-0.7, 0.7),
          flip: random(0, Math.PI * 2),
          flipSpeed: random(0.6, 1.6),
          opacity: foreground
            ? random(isDark ? 0.5 : 0.62, isDark ? 0.78 : 0.9)
            : random(isDark ? 0.24 : 0.36, isDark ? 0.46 : 0.6),
          colorIndex: index % colors,
          soft: !foreground,
          extra: index % 3 === 0,
          pushX: 0,
          pushY: 0,
          parallax: 0.015 + depth * 0.045
        };
      });
    }

    function buildPollen() {
      const total = smallScreen.matches ? 6 : 10;

      return Array.from({ length: total }, () => ({
        x: random(0, width),
        y: random(0, height),
        size: random(2, 5),
        speed: random(-16, -6),
        drift: random(4, 14),
        phase: random(0, Math.PI * 2),
        twinkle: random(0.6, 1.4),
        alpha: random(0.25, 0.6)
      }));
    }

    function resize() {
      const bounds = canvas.getBoundingClientRect();
      width = bounds.width || window.innerWidth;
      height = bounds.height || window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);

      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);
      context.setTransform(dpr, 0, 0, dpr, 0, 0);

      ambient = buildAmbient();
      pollen = isDark ? buildPollen() : [];
      bursts = [];

      if (reduceMotion.matches) drawStatic();
    }

    function refresh() {
      isDark = darkMode.matches;
      const current = palette();

      sprites = current.petals.map((color) => makePetalSprite(color, false));
      softSprites = current.petals.map((color) => makePetalSprite(color, true));
      pollenSprite = current.pollen.length
        ? makePollenSprite(current.pollen[0])
        : null;

      ambient.forEach((petal) => {
        petal.colorIndex %= current.petals.length;
      });
      pollen = isDark ? buildPollen() : [];
      bursts = [];

      if (reduceMotion.matches) drawStatic();
    }

    function drawSprite(sprite, x, y, size, rotation, flip, alpha) {
      if (!sprite) return;

      const scale = size / PETAL_WIDTH;
      context.save();
      context.translate(x, y);
      context.rotate(rotation);
      context.scale(Math.cos(flip) || 0.001, 1);
      context.globalAlpha = Math.max(0, Math.min(alpha, 1));
      context.drawImage(
        sprite,
        (-SPRITE_WIDTH * scale) / 2,
        (-SPRITE_HEIGHT * scale) / 2,
        SPRITE_WIDTH * scale,
        SPRITE_HEIGHT * scale
      );
      context.restore();
    }

    function drawAmbient(petal, delta) {
      const breeze = 0.8 + windLevel * 0.95;

      petal.y += petal.speed * breeze * delta;
      petal.phase += petal.frequency * (0.85 + windLevel * 0.45) * delta;
      petal.rotation += petal.spin * breeze * delta;
      petal.flip += petal.flipSpeed * (0.8 + windLevel * 0.6) * delta;

      if (petal.y > height + 70) {
        petal.y = -70;
        petal.baseX = random(-20, width + 20);
      }

      if (pointer.active) {
        const radius = smallScreen.matches ? 110 : 150;
        const currentX = petal.baseX + Math.sin(petal.phase) * petal.amplitude + petal.pushX;
        const dx = currentX - pointer.x;
        const dy = petal.y + petal.pushY - pointer.y;
        const distance = Math.hypot(dx, dy);

        if (distance < radius) {
          const force =
            (1 - distance / radius) * (0.5 + petal.depth) * (0.8 + windLevel * 0.8);
          petal.pushX += (dx / (distance || 1)) * force * 70 * delta;
          petal.pushY += (dy / (distance || 1)) * force * 40 * delta;
        }
      }

      const damping = Math.pow(0.09, delta);
      petal.pushX *= damping;
      petal.pushY *= damping;

      // Duas senoides criam a brisa; a terceira é o reforço gradual do vento.
      const amplitude = petal.amplitude * (0.7 + windLevel * 1.25);
      const sway =
        Math.sin(petal.phase) * amplitude +
        Math.sin(petal.phase * 0.53 + 1.7) * amplitude * 0.35 +
        Math.sin(gustPhase + petal.phase * 0.2) * windLevel * 34;
      const rawX =
        petal.baseX + sway + petal.pushX + window.scrollY * petal.parallax;
      const x = wrap(rawX, -80, width + 80);
      const layer = petal.soft ? softSprites : sprites;
      const extraFade = petal.extra
        ? Math.max(0, (windLevel - 0.1) / 0.9)
        : 1;
      const alpha = petal.opacity * (0.82 + windLevel * 0.18) * extraFade;

      drawSprite(
        layer[petal.colorIndex],
        x,
        petal.y + petal.pushY,
        petal.size,
        petal.rotation,
        petal.flip,
        alpha
      );
    }

    function drawBurst(burst, delta) {
      burst.life += delta;
      if (burst.life >= burst.maxLife) return false;

      burst.vy += 92 * delta;
      burst.vx *= Math.pow(0.38, delta);
      burst.vy *= Math.pow(0.7, delta);
      burst.x += burst.vx * delta;
      burst.y += burst.vy * delta;
      burst.rotation += burst.spin * delta;
      burst.flip += burst.flipSpeed * delta;

      const progress = burst.life / burst.maxLife;
      const alpha = Math.pow(1 - progress, 1.6) * 0.88;
      drawSprite(
        sprites[burst.colorIndex],
        burst.x,
        burst.y,
        burst.size,
        burst.rotation,
        burst.flip,
        alpha
      );

      return true;
    }

    function drawPollen(particle, delta) {
      particle.y += particle.speed * delta;
      particle.phase += particle.twinkle * delta;

      if (particle.y < -12) {
        particle.y = height + 12;
        particle.x = random(0, width);
      }

      const x = particle.x + Math.sin(particle.phase * 0.6) * particle.drift;
      const alpha = particle.alpha * (0.55 + 0.45 * Math.sin(particle.phase));
      const size = particle.size * 6;

      context.globalCompositeOperation = "lighter";
      context.globalAlpha = Math.max(0, alpha);
      context.drawImage(
        pollenSprite,
        x - size / 2,
        particle.y - size / 2,
        size,
        size
      );
      context.globalCompositeOperation = "source-over";
      context.globalAlpha = 1;
    }

    function drawStatic() {
      if (!sprites.length) return;

      context.clearRect(0, 0, width, height);
      ambient.forEach((petal) => {
        const layer = petal.soft ? softSprites : sprites;
        const sway = Math.sin(petal.phase) * petal.amplitude;
        const extraFade = petal.extra ? windLevel : 1;
        drawSprite(
          layer[petal.colorIndex],
          petal.baseX + sway,
          petal.y,
          petal.size,
          petal.rotation,
          petal.flip,
          petal.opacity * 0.8 * extraFade
        );
      });
    }

    function drawFrame(now) {
      const delta = lastTime ? Math.min((now - lastTime) / 1000, 0.05) : 0;
      lastTime = now;

      windLevel += (targetWind - windLevel) * Math.min(1, delta * 2.4);
      gustPhase += delta * (0.3 + windLevel * 0.6);

      context.clearRect(0, 0, width, height);
      ambient.forEach((petal) => drawAmbient(petal, delta));

      if (isDark && pollenSprite) {
        pollen.forEach((particle) => drawPollen(particle, delta));
      }

      bursts = bursts.filter((burst) => drawBurst(burst, delta));
      frameId = window.requestAnimationFrame(drawFrame);
    }

    function start() {
      if (frameId !== null || reduceMotion.matches || document.hidden) return;
      lastTime = 0;
      frameId = window.requestAnimationFrame(drawFrame);
    }

    function stop() {
      if (frameId === null) return;
      window.cancelAnimationFrame(frameId);
      frameId = null;
    }

    function setWind(level) {
      const next = Math.max(0, Math.min(1, level));
      targetWind = next;

      if (reduceMotion.matches) {
        windLevel = next;
        drawStatic();
      }
    }

    // Rajada no instante em que a frase da primavera aparece.
    function peakBreeze() {
      if (reduceMotion.matches || !sprites.length) return;

      windLevel = Math.max(windLevel, 0.85);
      targetWind = 1;
      gustPhase = Math.PI / 2;
      const total = smallScreen.matches ? 20 : 34;

      for (let index = 0; index < total; index += 1) {
        const fromLeft = Math.random() > 0.5;
        bursts.push({
          x: fromLeft ? -30 : width + 30,
          y: random(height * 0.15, height * 0.85),
          vx: (fromLeft ? 1 : -1) * random(60, 140),
          vy: random(-20, 25),
          life: 0,
          maxLife: random(1.8, 2.8),
          size: random(13, 26),
          rotation: random(0, Math.PI * 2),
          spin: random(-1.4, 1.4),
          flip: random(0, Math.PI * 2),
          flipSpeed: random(1, 2.4),
          colorIndex: index % sprites.length
        });
      }
    }

    function burstFrom(element) {
      if (reduceMotion.matches || !sprites.length || !element) return;

      const bounds = element.getBoundingClientRect();
      const originX = bounds.left + bounds.width / 2;
      const originY = bounds.top + bounds.height * 0.52;
      const total = smallScreen.matches ? 18 : 26;

      for (let index = 0; index < total; index += 1) {
        const angle = (Math.PI * 2 * index) / total + random(-0.25, 0.25);
        const speed = random(70, 170);

        bursts.push({
          x: originX,
          y: originY,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 35,
          life: 0,
          maxLife: random(1.1, 1.8),
          size: random(11, 22),
          rotation: random(0, Math.PI * 2),
          spin: random(-2.2, 2.2),
          flip: random(0, Math.PI * 2),
          flipSpeed: random(1.6, 3.2),
          colorIndex: index % sprites.length
        });
      }
    }

    listen(reduceMotion, () => {
      if (reduceMotion.matches) {
        stop();
        drawStatic();
      } else {
        refresh();
        start();
      }
    });

    listen(darkMode, () => {
      refresh();
    });

    window.addEventListener("resize", resize, { passive: true });
    window.addEventListener("orientationchange", resize, { passive: true });

    document.addEventListener("visibilitychange", () => {
      if (document.hidden) stop();
      else start();
    });

    window.addEventListener(
      "pointermove",
      (event) => {
        pointer.x = event.clientX;
        pointer.y = event.clientY;
        pointer.active = true;
      },
      { passive: true }
    );

    window.addEventListener(
      "pointerup",
      (event) => {
        if (event.pointerType !== "mouse") pointer.active = false;
      },
      { passive: true }
    );

    window.addEventListener("pointerleave", () => {
      pointer.active = false;
    });

    window.addEventListener("blur", () => {
      pointer.active = false;
    });

    window.addEventListener(
      "scroll",
      () => {
        if (reduceMotion.matches) drawStatic();
      },
      { passive: true }
    );

    return {
      init() {
        resize();
        refresh();
        start();
      },
      refresh,
      start,
      stop,
      setWind,
      peakBreeze,
      burstFrom
    };
  }

  // Prepara cada verso com uma duração proporcional ao seu comprimento.
  function preparePoem() {
    verses.forEach((verse) => {
      verse.classList.remove("is-written");

      const characters = verse.textContent.trim().length;
      const duration = reduceMotion.matches
        ? 1
        : Math.min(1600, Math.max(650, characters * 28));

      verse.dataset.duration = String(duration);
      verse.style.setProperty("--duration", `${duration}ms`);
      verse.style.setProperty("--delay", "0ms");
      verse.style.setProperty("--underline-delay", "0ms");
    });

    if (finalVerse) finalVerse.classList.remove("is-highlighted");
    closingNote.classList.remove("is-revealed");
    closingNote.style.setProperty("--reveal-delay", "0ms");
    spring.setWind(reduceMotion.matches ? 0 : 0.08);
  }

  function highlightFinalVerse() {
    if (finalVerse) finalVerse.classList.add("is-highlighted");
  }

  // Distribui os atrasos para que os versos surjam como uma escrita contínua.
  function revealPoem() {
    let elapsed = reduceMotion.matches ? 0 : 250;
    let poemEnd = elapsed;
    let finalStart = elapsed;
    let finalDuration = 1000;
    const lastIndex = Math.max(1, verses.length - 1);

    verses.forEach((verse, index) => {
      const duration = Number(verse.dataset.duration || 1200);
      const nextVerse = verses[index + 1];
      const isLastInStanza = !nextVerse || nextVerse.parentElement !== verse.parentElement;

      verse.style.setProperty("--delay", `${elapsed}ms`);

      // A brisa cresce verso a verso, acompanhando a escrita.
      if (!reduceMotion.matches) {
        const progress = index / lastIndex;
        const windTimer = window.setTimeout(
          () => spring.setWind(0.1 + progress * 0.68),
          elapsed
        );
        activeTimers.push(windTimer);
      }

      if (verse.classList.contains("verse--final")) {
        verse.style.setProperty("--underline-delay", `${elapsed + duration * 0.55}ms`);
        finalStart = elapsed;
        finalDuration = duration;
        poemEnd = elapsed + duration;
      }

      if (!reduceMotion.matches) {
        elapsed += Math.max(220, duration * 0.75);
        if (isLastInStanza) elapsed += 220;
        if (verse.classList.contains("verse--final")) elapsed += 380;
      }
    });

    closingNote.style.setProperty(
      "--reveal-delay",
      `${reduceMotion.matches ? 0 : poemEnd + 250}ms`
    );

    // O auge acontece quando a frase da primavera começa a aparecer.
    const highlightTimer = window.setTimeout(
      () => {
        highlightFinalVerse();
        spring.peakBreeze();
      },
      reduceMotion.matches ? 0 : Math.max(0, finalStart + finalDuration * 0.25)
    );
    activeTimers.push(highlightTimer);

    if (!reduceMotion.matches) {
      const settleTimer = window.setTimeout(
        () => spring.setWind(0.32),
        poemEnd + 2600
      );
      activeTimers.push(settleTimer);
    }

    // Força um recálculo de estilo para reiniciar as transições após fechar.
    void poem.offsetWidth;

    window.requestAnimationFrame(() => {
      verses.forEach((verse) => verse.classList.add("is-written"));
      closingNote.classList.add("is-revealed");
    });
  }

  async function openLetter() {
    if (experienceState !== "closed") return;
    experienceState = "opening";

    spring.burstFrom(envelopeButton);
    envelopeButton.setAttribute("aria-expanded", "true");
    envelopeButton.classList.add("is-opening");

    await wait(950);
    envelopeScene.classList.add("is-leaving");

    await wait(520);
    envelopeScene.hidden = true;
    envelopeScene.setAttribute("aria-hidden", "true");

    letterScene.hidden = false;
    letterScene.setAttribute("aria-hidden", "false");
    resetButton.hidden = false;

    preparePoem();

    window.requestAnimationFrame(() => {
      letterScene.classList.add("is-visible");
      resetButton.classList.add("is-visible");
      letterScene.scrollIntoView({
        behavior: reduceMotion.matches ? "auto" : "smooth",
        block: "start"
      });
      letterTitle.focus({ preventScroll: true });
      revealPoem();
    });

    experienceState = "open";
  }

  async function closeLetter() {
    if (experienceState !== "open") return;
    experienceState = "closing";

    clearTimers();
    letterScene.classList.remove("is-visible");
    resetButton.classList.remove("is-visible");

    await wait(520);
    resetButton.hidden = true;
    letterScene.hidden = true;
    letterScene.setAttribute("aria-hidden", "true");
    preparePoem();

    envelopeScene.hidden = false;
    envelopeScene.setAttribute("aria-hidden", "false");
    envelopeScene.classList.remove("is-leaving");
    envelopeButton.classList.remove("is-opening");
    envelopeButton.setAttribute("aria-expanded", "false");

    // Reinicia a animação de entrada do envelope.
    envelopeScene.style.animation = "none";
    void envelopeScene.offsetWidth;
    envelopeScene.style.animation = "";

    envelopeButton.focus({ preventScroll: true });
    experienceState = "closed";
  }

  spring.init();
  preparePoem();

  envelopeButton.addEventListener("click", openLetter);
  resetButton.addEventListener("click", closeLetter);
})();
