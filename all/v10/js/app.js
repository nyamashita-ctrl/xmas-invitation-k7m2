/*
 * 第1回 あきちゃん杯 ― 画面の進行
 * 文言・馬・時間は config.js。ここは画面の組み立てと動きだけを持つ。
 */
(function () {
  "use strict";

  const C = window.CONFIG;
  const T = C.text;
  const doc = document;
  const stage = doc.getElementById("stage");
  const host = doc.getElementById("scene-host");
  const wipeEl = doc.getElementById("wipe");
  const blackout = doc.getElementById("blackout");
  const theater = doc.getElementById("theater");
  const video = doc.getElementById("race-video");
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
  const params = new URLSearchParams(location.search);
  const DEBUG = params.get("debug") === "1";

  const ORDER = ["cover", "intro", "q1", "q2", "q3", "summary", "paper", "ticket", "rotate", "race", "result", "prize"];
  /* 雪の濃さ（0 = 出さない）と、流す音楽 */
  const SNOW = { gate: 2, cover: 2, intro: 1, q1: 1, q2: 1, q3: 1, summary: 1, rotate: 1, result: 1, prize: 2 };
  const BGM = { cover: "bgmLobby", intro: "bgmLobby", q1: "bgmLobby", q2: "bgmLobby", q3: "bgmLobby", summary: "bgmLobby", paper: "bgmLobby", ticket: "bgmLobby", result: "bgmFinale", prize: "bgmFinale" };

  /* ---------- 小道具 ---------- */

  const $ = (sel, root) => (root || doc).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || doc).querySelectorAll(sel));
  const ENT = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  const esc = value => String(value).replace(/[&<>"']/g, ch => ENT[ch]);
  const pad = n => String(n).padStart(2, "0");

  /* 文節ごとに折り返す。"|" は折り返してよい所、"\n" は改行、全角の空白は語の間 */
  function ph(text) {
    return String(text).split("\n").map(line =>
      line.split("|").map(part =>
        part.split("　").map(seg => (seg ? `<span class="ph">${esc(seg)}</span>` : "")).join('<span class="gap"> </span>')
      ).join("<wbr>")
    ).join("<br>");
  }

  /* 「…」で囲んだ値。かっこは最初と最後の語から離さない */
  function quoted(text) {
    const parts = String(text).split("　");
    parts[0] = "「" + parts[0];
    parts[parts.length - 1] += "」";
    return parts.map(seg => `<span class="ph">${esc(seg)}</span>`).join('<span class="gap"> </span>');
  }

  const fill = (text, vars) => String(text).replace(/\{(\w+)\}/g, (m, key) => vars[key]);
  const horse = no => C.horses.find(h => h.no === Number(no));
  const frameStyle = no => { const f = C.frames[no]; return `--frame:${f.bg};--frame-ink:${f.ink}`; };
  const buzz = ms => { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { /* 振動なしで続ける */ } };
  const img = (media, cls) => `<img class="${cls || ""}" src="${media.src}" alt="" style="object-position:${media.pos || "50% 50%"}">`;

  function thud(node) {
    if (!node) return;
    node.classList.remove("thud");
    void node.offsetWidth;
    node.classList.add("thud");
  }

  /* ---------- 進み具合の保存 ---------- */

  function newSession() {
    let sid;
    try {
      sid = Array.from(crypto.getRandomValues(new Uint32Array(4)), part => part.toString(16).padStart(8, "0")).join("");
    } catch (e) {
      sid = Date.now().toString(16) + Math.random().toString(16).slice(2);
    }
    return {
      sid, scene: "cover", opened: false,
      q1: null, q2: null, q3: null,
      stats: { kirai: 0, ayashii: 0, santaNo: 0 },
      pick: null, bet: null, submissions: 0,
      sound: C.sound.defaultOn !== false,
      jobs: []
    };
  }

  function loadSession() {
    try {
      const saved = JSON.parse(sessionStorage.getItem(C.storageKey));
      if (saved && saved.sid && ORDER.includes(saved.scene)) return Object.assign(newSession(), saved);
    } catch (e) { /* 保存が読めないときは最初から */ }
    return newSession();
  }

  function save() {
    try { sessionStorage.setItem(C.storageKey, JSON.stringify(session)); } catch (e) { /* 保存できなくても進める */ }
  }

  function gatePassed() {
    try { return sessionStorage.getItem(C.gateKey) === "1"; } catch (e) { return false; }
  }

  let session = loadSession();

  /* ---------- 音 ---------- */

  const audio = { ctx: null, master: null, raw: new Map(), ready: new Map(), loaded: {}, voices: new Map(), bgm: null, want: null, unlocked: false, hold: false };

  function fetchSound(name) {
    if (!audio.raw.has(name)) {
      audio.raw.set(name, fetch(C.audio[name]).then(r => (r.ok ? r.arrayBuffer() : null)).catch(() => null));
    }
    return audio.raw.get(name);
  }

  function decodeSound(name) {
    if (!audio.ready.has(name)) {
      audio.ready.set(name, fetchSound(name).then(data => {
        if (!data || !audio.ctx) return null;
        return new Promise(resolve => {
          try {
            const p = audio.ctx.decodeAudioData(data.slice(0), buffer => resolve(buffer || null), () => resolve(null));
            if (p && p.catch) p.catch(() => resolve(null));
          } catch (e) { resolve(null); }
        });
      }).then(buffer => { audio.loaded[name] = !!buffer; return buffer; }));
    }
    return audio.ready.get(name);
  }

  /* 最初のタップで、音を出せる状態にする */
  function unlockAudio() {
    /* iPhone は消音スイッチが入っていると、効果音と音楽だけ鳴らない（映像の音は鳴る）。映像と同じ扱いにそろえる */
    try { if (navigator.audioSession) navigator.audioSession.type = "playback"; } catch (e) { /* 対応していない端末はそのまま */ }
    if (!audio.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      try { audio.ctx = new AC(); } catch (e) { return; }
      audio.master = audio.ctx.createGain();
      audio.master.connect(audio.ctx.destination);
    }
    if (audio.ctx.state !== "running") { try { audio.ctx.resume(); } catch (e) { /* 次のタップでもう一度 */ } }
    if (audio.unlocked) return;
    audio.unlocked = true;
    try {
      const blank = audio.ctx.createBufferSource();
      blank.buffer = audio.ctx.createBuffer(1, 1, 22050);
      blank.connect(audio.ctx.destination);
      blank.start(0);
    } catch (e) { /* 無音が鳴らせなくても続ける */ }
    ["stamp", "shutter", "gate", "siren", "roar", "fanfare"].forEach(decodeSound);
    applyBgm();
  }

  function sfx(name, volume) {
    if (!session.sound || !audio.unlocked || !audio.ctx) return;
    decodeSound(name).then(buffer => {
      if (!buffer || !session.sound) return;
      try {
        const source = audio.ctx.createBufferSource();
        const gain = audio.ctx.createGain();
        gain.gain.value = (volume == null ? 1 : volume) * C.sound.sfxVolume;
        source.buffer = buffer;
        source.connect(gain);
        gain.connect(audio.master);
        source.start(0);
        const voice = { source, gain };
        audio.voices.set(name, voice);
        source.onended = () => { if (audio.voices.get(name) === voice) audio.voices.delete(name); };
      } catch (e) { /* 鳴らせなくても画面は進める */ }
    });
  }

  /* 鳴っている効果音を、すっと消す（審議の警報は「確定」で止める） */
  function hush(name) {
    const voice = audio.voices.get(name);
    if (!voice || !audio.ctx) return;
    audio.voices.delete(name);
    try {
      const now = audio.ctx.currentTime;
      voice.gain.gain.setValueAtTime(voice.gain.gain.value, now);
      voice.gain.gain.linearRampToValueAtTime(0, now + 0.22);
      voice.source.stop(now + 0.26);
    } catch (e) { /* 消せなくても続ける */ }
  }

  function wantedBgm() {
    return session.sound && audio.unlocked && !audio.hold ? audio.want : null;
  }

  function setBgm(name) {
    audio.want = name || null;
    applyBgm();
  }

  function applyBgm() {
    const want = wantedBgm();
    const playing = audio.bgm;
    if (playing && playing.name === want) return;
    if (playing) {
      audio.bgm = null;
      try {
        const now = audio.ctx.currentTime;
        playing.gain.gain.cancelScheduledValues(now);
        playing.gain.gain.setValueAtTime(playing.gain.gain.value, now);
        playing.gain.gain.linearRampToValueAtTime(0, now + 0.45);
        playing.source.stop(now + 0.5);
      } catch (e) { /* 止められなくても続ける */ }
    }
    if (!want || !audio.ctx) return;
    decodeSound(want).then(buffer => {
      if (!buffer || wantedBgm() !== want || audio.bgm) return;
      try {
        const source = audio.ctx.createBufferSource();
        const gain = audio.ctx.createGain();
        source.buffer = buffer;
        source.loop = true;
        gain.gain.value = 0;
        source.connect(gain);
        gain.connect(audio.master);
        source.start(0);
        gain.gain.linearRampToValueAtTime(C.sound.bgmVolume, audio.ctx.currentTime + 0.9);
        audio.bgm = { name: want, source, gain };
      } catch (e) { /* 音楽なしで続ける */ }
    });
  }

  function setSound(on) {
    session.sound = !!on;
    save();
    applyBgm();
  }

  ["pointerup", "touchend", "click", "keydown"].forEach(type =>
    doc.addEventListener(type, unlockAudio, { capture: true, passive: true })
  );
  doc.addEventListener("touchstart", function () {}, { passive: true });

  /* ---------- 通知 ---------- */

  const activeJobs = new Set();

  function queueNotification(event, details) {
    if (!C.notifyUrl) return null;
    const job = {
      payload: Object.assign({ event, at: new Date().toISOString(), sid: session.sid }, details || {}),
      attempt: 0,
      nextAt: Date.now(),
      status: "sending"
    };
    session.jobs.push(job);
    return job;
  }

  async function deliver(job) {
    if (!job || activeJobs.has(job) || job.status !== "sending") return;
    activeJobs.add(job);
    const delay = job.nextAt - Date.now();
    if (delay > 0) await new Promise(resolve => setTimeout(resolve, delay));
    const request = new AbortController();
    const timeout = setTimeout(() => request.abort(), 9000);
    let ok = false;
    try {
      const response = await fetch(C.notifyUrl, {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(job.payload),
        keepalive: true,
        signal: request.signal
      });
      ok = (await response.json()).ok === true;
    } catch (e) {
      /* 通信が途切れたときも、同じ内容で送り直す */
    } finally {
      clearTimeout(timeout);
      activeJobs.delete(job);
    }
    if (ok) {
      job.status = "success";
    } else if (job.attempt < C.retryDelays.length) {
      job.nextAt = Date.now() + C.retryDelays[job.attempt];
      job.attempt += 1;
    } else {
      job.status = "failure";
    }
    save();
    if (job.status === "sending") deliver(job);
  }

  /* ---------- あとで届く素材があるかどうか ---------- */

  const has = { logo: false, judgeHeart: false, judgeVideo: false, ending: false };

  function probeImage(src) {
    return new Promise(resolve => {
      const probe = new Image();
      probe.onload = () => resolve(probe.naturalWidth > 0);
      probe.onerror = () => resolve(false);
      probe.src = src;
    });
  }

  function probeFile(src) {
    return fetch(src, { method: "HEAD" }).then(r => r.ok).catch(() => false);
  }

  const probes = Promise.all([
    probeImage(C.media.logo.src).then(ok => { has.logo = ok; }),
    probeImage(C.media.judgeHeart.src).then(ok => { has.judgeHeart = ok; }),
    probeImage(C.media.ending.src).then(ok => { has.ending = ok; }),
    (C.media.judgeVideo.src ? probeFile(C.media.judgeVideo.src) : Promise.resolve(false)).then(ok => { has.judgeVideo = ok; })
  ]);

  /* ---------- 雪 ---------- */

  const snow = (function () {
    const canvas = doc.getElementById("snow");
    const pen = canvas.getContext ? canvas.getContext("2d") : null;
    let flakes = [], width = 0, height = 0, frameId = 0, last = 0, level = 0;

    function flake(anywhere) {
      return {
        x: Math.random() * width,
        y: anywhere ? Math.random() * height : -6,
        r: 0.7 + Math.random() * 2.1,
        v: 16 + Math.random() * 44,
        phase: Math.random() * 6.28,
        sway: 0.4 + Math.random() * 0.9,
        alpha: 0.3 + Math.random() * 0.6
      };
    }

    function resize() {
      if (!pen) return;
      const box = stage.getBoundingClientRect();
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      width = box.width;
      height = box.height;
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      pen.setTransform(ratio, 0, 0, ratio, 0, 0);
      flakes = Array.from({ length: Math.round((width * height) / 7600) }, () => flake(true));
      draw(0);
    }

    function draw(dt) {
      pen.clearRect(0, 0, width, height);
      pen.fillStyle = "#f4f8ff";
      for (const f of flakes) {
        f.y += f.v * dt;
        f.phase += f.sway * dt;
        f.x += Math.sin(f.phase) * 9 * dt;
        if (f.y > height + 6) Object.assign(f, flake(false));
        pen.globalAlpha = f.alpha;
        pen.beginPath();
        pen.arc(f.x, f.y, f.r, 0, 6.2832);
        pen.fill();
      }
      pen.globalAlpha = 1;
    }

    function loop(now) {
      const dt = Math.min(0.05, (now - last) / 1000 || 0);
      last = now;
      draw(dt);
      frameId = requestAnimationFrame(loop);
    }

    function refresh() {
      cancelAnimationFrame(frameId);
      frameId = 0;
      if (!pen || level === 0 || reduced.matches || doc.hidden) return;
      last = performance.now();
      frameId = requestAnimationFrame(loop);
    }

    return {
      set(value) { level = value || 0; stage.dataset.snow = String(level); refresh(); },
      resize, refresh
    };
  })();

  window.addEventListener("resize", snow.resize);

  /* ---------- 画面の切り替え ---------- */

  const scenes = {};
  let current = null;
  let busy = false;

  function Cancelled() {}

  function makeCtx(name, root) {
    const timers = new Set();
    const enters = [];
    const leaves = [];
    let alive = true;
    const ctx = {
      name, root, instant: false,
      get alive() { return alive; },
      wait(ms) {
        if (!alive) return Promise.reject(new Cancelled());
        if (ctx.instant) return Promise.resolve();
        return new Promise(resolve => {
          const id = setTimeout(() => { timers.delete(id); if (alive) resolve(); }, ms);
          timers.add(id);
        });
      },
      run(task) {
        Promise.resolve().then(task).catch(error => {
          if (!(error instanceof Cancelled)) setTimeout(() => { throw error; });
        });
      },
      onEnter(fn) { enters.push(fn); },
      onLeave(fn) { leaves.push(fn); },
      enter() { enters.splice(0).forEach(fn => fn()); },
      kill() {
        alive = false;
        timers.forEach(clearTimeout);
        timers.clear();
        leaves.splice(0).forEach(fn => { try { fn(); } catch (e) { /* 片付けの失敗は無視 */ } });
      },
      show(target, follow) {
        const node = typeof target === "string" ? $(target, root) : target;
        if (!node) return null;
        node.classList.add("on");
        if (follow !== false && !ctx.instant) keepInView(node);
        return node;
      },
      sfx(sound, volume) { if (alive && !ctx.instant) sfx(sound, volume); },
      setInstant() { ctx.instant = true; root.classList.add("instant"); },
      done() { root.dataset.done = "1"; }
    };
    return ctx;
  }

  /* 小さい画面では、出てきたものが見える所まで送る */
  function keepInView(node) {
    const box = node.closest(".scroll");
    if (!box) return;
    requestAnimationFrame(() => {
      const outer = box.getBoundingClientRect();
      const inner = node.getBoundingClientRect();
      if (inner.bottom > outer.bottom - 6) {
        box.scrollBy({ top: inner.bottom - outer.bottom + 18, behavior: reduced.matches ? "auto" : "smooth" });
      }
    });
  }

  function mount(name, opts) {
    if (current) {
      current.ctx.kill();
      current.root.remove();
    }
    const root = doc.createElement("section");
    root.className = "scene s-" + name;
    const ctx = makeCtx(name, root);
    current = { name, root, ctx };
    host.appendChild(root);
    stage.dataset.scene = name;
    scenes[name](root, ctx, opts || {});
    snow.set(SNOW[name] || 0);
    setBgm(BGM[name] || null);
  }

  function startScene() {
    if (!current) return;
    current.root.classList.add("live");
    current.ctx.enter();
  }

  function go(name, opts) {
    if (busy) return false;
    opts = opts || {};
    busy = true;
    stage.classList.add("busy");
    session.scene = name;
    save();
    let kind = opts.kind || "wipe";
    if (reduced.matches && kind === "wipe") kind = "black";
    const finish = () => {
      busy = false;
      stage.classList.remove("busy");
      startScene();
    };
    if (kind === "gate") {
      openGate(name, opts, finish);
    } else if (kind === "black") {
      blackout.classList.add("on");
      setTimeout(() => {
        mount(name, opts);
        requestAnimationFrame(() => requestAnimationFrame(() => {
          blackout.classList.remove("on");
          finish();
        }));
      }, 260);
    } else {
      const length = C.time.wipe;
      wipeEl.classList.remove("run");
      void wipeEl.offsetWidth;
      wipeEl.classList.add("run");
      setTimeout(() => mount(name, opts), length * 0.5);
      setTimeout(finish, length * 0.74);
      setTimeout(() => wipeEl.classList.remove("run"), length + 60);
    }
    return true;
  }

  /* 入場門: いまの画面を左右の扉に写して、開く */
  function openGate(name, opts, finish) {
    const old = current.root;
    const doors = doc.createElement("div");
    doors.className = "doors";
    ["l", "r"].forEach(side => {
      const door = doc.createElement("div");
      door.className = "door " + side;
      const copy = old.cloneNode(true);
      copy.classList.add("live");
      door.appendChild(copy);
      doors.appendChild(door);
    });
    stage.appendChild(doors);
    mount(name, opts);
    sfx("gate");
    const length = reduced.matches ? 200 : C.time.gateOpen;
    requestAnimationFrame(() => requestAnimationFrame(() => doors.classList.add("open")));
    setTimeout(finish, length * 0.55);
    setTimeout(() => doors.remove(), length + 80);
  }

  /* 画面の中の場面（カット）を差し替える */
  function setCut(ctx, cut, html) {
    cut.innerHTML = html;
    cut.scrollTop = 0;
    cut.classList.remove("cut-in");
    if (!ctx.instant) {
      void cut.offsetWidth;
      cut.classList.add("cut-in");
    }
  }

  /* ---------- 部品 ---------- */

  function lampsHTML(lit, color) {
    return `<div class="lamps" data-lit="${lit || "none"}"${color ? ` data-kakutei="${color}"` : ""}>
      <span class="lamp lamp-shingi">${esc(T.q.lampShingi)}</span>
      <span class="lamp lamp-kakutei">${esc(T.q.lampKakutei)}</span>
    </div>`;
  }

  function entryHTML(no, line, opts) {
    const h = horse(no);
    opts = opts || {};
    return `<article class="entry rv${opts.small ? " small" : ""}" style="${frameStyle(no)}">
      <div class="entry-side">
        <div class="entry-face"><img src="${h.img}" alt="" style="object-position:${h.pos}"><b class="waku">${no}</b></div>
        ${opts.stamp ? `<span class="stamp rubber blue rv">${esc(opts.stamp)}</span>` : ""}
      </div>
      <div class="entry-body">
        <h3 class="entry-name"><span class="ph entry-ban">${no}番</span><wbr><span class="ph">${esc(h.name)}</span></h3>
        <p class="entry-line">${ph(line)}</p>
        ${opts.weight ? `<p class="entry-weight"><span class="ph entry-wl">${esc(opts.weight[0])}</span><wbr>${ph(opts.weight[1])}</p>` : ""}
      </div>
    </article>`;
  }

  function ticketHTML(no, mini) {
    const h = horse(no);
    const t = T.ticket;
    return `<article class="ticket${mini ? " mini" : ""}" style="${frameStyle(no)}">
      <header class="tk-head"><b class="tk-title">${esc(t.title)}</b><span class="tk-race">${ph(t.race)}</span></header>
      <div class="tk-main">
        <span class="tk-type">${esc(t.type)}</span>
        <b class="tk-no">${no}</b>
        <span class="tk-name">${esc(h.name)}</span>
      </div>
      <dl class="tk-meta">
        <div><dt>${esc(t.buyerLabel)}</dt><dd>${esc(t.buyer)}</dd></div>
        <div><dt>${esc(t.amountLabel)}</dt><dd>${esc(t.amount)}</dd></div>
      </dl>
      <i class="tk-bars" aria-hidden="true"></i>
    </article>`;
  }

  /* 判子: どんと落ちて、紙が少し揺れる */
  async function stamp(ctx, target, paper, delay) {
    const node = ctx.show(target);
    if (!node || ctx.instant) return;
    await ctx.wait(delay == null ? 150 : delay);
    ctx.sfx("stamp");
    buzz(18);
    thud(paper || node.parentElement);
  }

  const footHTML = (label, act) =>
    `<footer class="foot"><button type="button" class="btn rv keep" data-act="${act || "next"}">${esc(label)}</button></footer>`;

  function onAct(root, handlers) {
    root.addEventListener("click", event => {
      const target = event.target.closest("[data-act]");
      if (!target || !root.contains(target) || busy) return;
      const handler = handlers[target.dataset.act];
      if (handler) handler(target, event);
    });
  }

  /* ---------- 2-0 鍵（入場門） ---------- */

  scenes.gate = function (root) {
    const t = T.gate;
    root.classList.add("night");
    root.innerHTML = `
      <div class="gate-arch">
        <div class="arch-sign">
          <h1 class="arch-title"><span>${esc(t.place)}</span><b>${esc(t.name)}</b></h1>
          <i class="bulbs" aria-hidden="true"></i>
        </div>
        <p class="arch-only"><span>${esc(t.only)}</span></p>
      </div>
      <div class="gate-desk">
        <p class="gate-lead">${ph(t.lead)}</p>
        <div class="gate-slots" role="status" aria-label="入力 0 けた"><i></i><i></i><i></i><i></i></div>
        <p class="gate-note" aria-live="polite"></p>
        <div class="gate-keys">
          ${[1, 2, 3, 4, 5, 6, 7, 8, 9].map(n => `<button type="button" data-key="${n}">${n}</button>`).join("")}
          <span></span>
          <button type="button" data-key="0">0</button>
          <button type="button" class="key-del" data-key="delete">${esc(t.del)}</button>
        </div>
      </div>`;

    const slots = $(".gate-slots", root);
    const note = $(".gate-note", root);
    let code = "";
    let missed = 0;
    let checking = false;

    function paint() {
      $$("i", slots).forEach((dot, index) => dot.classList.toggle("on", index < code.length));
      slots.setAttribute("aria-label", `入力 ${code.length} けた`);
    }

    /* ブラウザの SHA-256 が使えない所（https でない所で開いたとき）のための、同じ計算 */
    function sha256Hex(text) {
      const K = [
        0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
        0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
        0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
        0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
        0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
        0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
        0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
        0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
      ];
      const h = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
      const data = Array.from(new TextEncoder().encode(text));
      const bits = data.length * 8;
      data.push(0x80);
      while (data.length % 64 !== 56) data.push(0);
      data.push(0, 0, 0, 0, (bits >>> 24) & 255, (bits >>> 16) & 255, (bits >>> 8) & 255, bits & 255);
      const rotr = (x, n) => (x >>> n) | (x << (32 - n));
      const w = new Array(64);
      for (let at = 0; at < data.length; at += 64) {
        for (let i = 0; i < 16; i++) {
          w[i] = (data[at + i * 4] << 24) | (data[at + i * 4 + 1] << 16) | (data[at + i * 4 + 2] << 8) | data[at + i * 4 + 3];
        }
        for (let i = 16; i < 64; i++) {
          const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
          const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
          w[i] = (w[i - 16] + s0 + w[i - 7] + s1) | 0;
        }
        let a = h[0], b = h[1], c = h[2], d = h[3], e = h[4], f = h[5], g = h[6], k = h[7];
        for (let i = 0; i < 64; i++) {
          const t1 = (k + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
          const t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
          k = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
        }
        h[0] = (h[0] + a) | 0; h[1] = (h[1] + b) | 0; h[2] = (h[2] + c) | 0; h[3] = (h[3] + d) | 0;
        h[4] = (h[4] + e) | 0; h[5] = (h[5] + f) | 0; h[6] = (h[6] + g) | 0; h[7] = (h[7] + k) | 0;
      }
      return h.map(part => (part >>> 0).toString(16).padStart(8, "0")).join("");
    }

    async function matches(text) {
      const plain = C.gateSalt + text;
      try {
        if (window.crypto && window.crypto.subtle) {
          const bytes = await window.crypto.subtle.digest("SHA-256", new TextEncoder().encode(plain));
          return Array.from(new Uint8Array(bytes), part => part.toString(16).padStart(2, "0")).join("") === C.gateDigest;
        }
      } catch (e) { /* 下の計算で確かめる */ }
      try {
        return sha256Hex(plain) === C.gateDigest;
      } catch (e) {
        return false;
      }
    }

    async function press(key) {
      if (checking || busy) return;
      if (key === "delete") code = code.slice(0, -1);
      else if (code.length < 4) code += key;
      paint();
      if (code.length < 4) return;
      checking = true;
      if (await matches(code)) {
        try { sessionStorage.setItem(C.gateKey, "1"); } catch (e) { /* 保存できなくても開ける */ }
        doc.removeEventListener("keydown", type);
        slots.classList.add("ok");
        note.className = "gate-note ok";
        note.innerHTML = ph(t.ok);
        buzz(13);
        setTimeout(() => go(startName(), { kind: "gate" }), reduced.matches ? 300 : C.time.gateOk);
        return;
      }
      note.className = "gate-note";
      note.innerHTML = ph(t.misses[Math.min(missed, t.misses.length - 1)]);
      missed += 1;
      buzz(27);
      slots.classList.remove("ng");
      void slots.offsetWidth;
      slots.classList.add("ng");
      setTimeout(() => {
        code = "";
        paint();
        slots.classList.remove("ng");
        checking = false;
      }, 520);
    }

    function type(event) {
      if (/^[0-9]$/.test(event.key)) press(event.key);
      else if (event.key === "Backspace") press("delete");
    }

    root.addEventListener("click", event => {
      const key = event.target.closest("[data-key]");
      if (key) press(key.dataset.key);
    });
    doc.addEventListener("keydown", type);
  };

  /* ---------- 2-1 表紙 ---------- */

  scenes.cover = function (root, ctx) {
    const t = T.cover;
    const m = C.media;
    root.innerHTML = `
      ${img(m.kv, "kv")}
      <div class="kv-shade" aria-hidden="true"></div>
      <button type="button" class="sound" data-act="sound" aria-pressed="${session.sound}"><span class="sound-pill"><i aria-hidden="true"></i><b></b></span></button>
      <header class="cv-title">
        <p class="cv-kinen"><span>${esc(t.kinen)}</span></p>
        <div class="cv-logo">
          <h1 class="logo" aria-label="${esc(t.no)} ${esc(t.title)}">
            <span class="logo-line logo-no" aria-hidden="true"><i>${esc(t.no)}</i><b>${esc(t.no)}</b></span>
            <span class="logo-line logo-main" aria-hidden="true"><i>${esc(t.title)}</i><b>${esc(t.title)}</b></span>
          </h1>
          <p class="cv-grade"><b>${esc(t.grade)}</b></p>
        </div>
      </header>
      <footer class="cv-foot">
        <p class="cv-band">${t.band.map(item => `<span class="ph">${esc(item)}</span>`).join("<i>／</i>")}</p>
        <p class="cv-host"><span>${esc(t.hostLabel)}</span><b>${esc(t.host)}</b></p>
        <button type="button" class="btn" data-act="enter">${esc(t.enter)}</button>
      </footer>`;

    const toggle = $(".sound", root);
    const paint = () => {
      toggle.setAttribute("aria-pressed", String(session.sound));
      toggle.classList.toggle("off", !session.sound);
      $("b", toggle).textContent = session.sound ? t.soundOn : t.soundOff;
    };
    paint();

    probes.then(() => {
      if (!has.logo || !ctx.alive) return;
      const logo = $(".logo", root);
      $(".cv-title", root).classList.add("has-img");
      logo.innerHTML = `<img src="${C.media.logo.src}" alt="">`;
    });

    onAct(root, {
      sound() { setSound(!session.sound); paint(); },
      enter() {
        if (!session.opened) {
          session.opened = true;
          const job = queueNotification("opened");
          save();
          deliver(job);
        }
        primeVideo();
        go("intro");
      }
    });
    ctx.onEnter(() => ctx.done());
  };

  /* ---------- 2-2 公正確認の説明 ---------- */

  scenes.intro = function (root, ctx) {
    const t = T.intro;
    root.classList.add("night");
    root.innerHTML = `
      <div class="scroll intro-body">
        <h1 class="intro-title">${ph(t.title)}</h1>
        <div class="clipboard">
          <i class="clip" aria-hidden="true"></i>
          <div class="sheet">
            <p class="sheet-main">${ph(t.lines)}</p>
            <p class="fine">${t.fine.map(line => `<span class="fine-line">${ph(line)}</span>`).join("")}</p>
          </div>
        </div>
      </div>
      <footer class="foot"><button type="button" class="btn" data-act="next">${esc(t.next)}</button></footer>`;
    onAct(root, { next() { go("q1"); } });
    ctx.onEnter(() => ctx.done());
  };

  /* ---------- 設問の共通 ---------- */

  function questionFrame(root, number, label) {
    root.classList.add("night", "s-q");
    root.innerHTML = `
      <header class="q-bar">
        <p class="q-tag"><span>${esc(T.q.tag)}</span><b>${number}</b><i>/</i><b>3</b></p>
        ${number === 1 ? `<p class="watch"><span>${esc(T.q1.watch)}</span><output>0.00</output><small>${esc(T.q.sec)}</small></p>` : ""}
      </header>
      <div class="scroll cut"></div>
      ${footHTML(label)}`;
    return $(".cut", root);
  }

  function ask(ctx, cut, question, choices) {
    setCut(ctx, cut, `
      <div class="ask">
        <div class="q-band"><h1 class="q-text">${ph(question)}</h1></div>
        <div class="markcard" role="group">
          ${choices.map((choice, index) => `<button type="button" class="mark" data-i="${index}"><i class="oval" aria-hidden="true"></i><span>${esc(choice)}</span></button>`).join("")}
        </div>
      </div>`);
    return new Promise(resolve => {
      const card = $(".markcard", cut);
      card.addEventListener("click", event => {
        const mark = event.target.closest(".mark");
        if (!mark || card.dataset.locked || busy) return;
        card.dataset.locked = "1";
        mark.classList.add("picked");
        buzz(10);
        resolve(Number(mark.dataset.i));
      });
    });
  }

  /* ---------- 2-3 第1問 ---------- */

  scenes.q1 = function (root, ctx) {
    const q = T.q1;
    const cut = questionFrame(root, 1, q.next);
    const output = $(".watch output", root);
    onAct(root, { next() { go("q2"); } });

    const entry = kirai => entryHTML(q.entry.no, kirai ? q.entry.lineKirai : q.entry.line, {
      weight: [q.entry.weightLabel, q.entry.weight],
      stamp: q.entry.stamp
    });

    async function finish() {
      await ctx.wait(560);
      ctx.show(".entry");
      await ctx.wait(480);
      await stamp(ctx, $(".entry .stamp", root), $(".entry", root));
      await ctx.wait(380);
      ctx.show(".foot .btn", false);
      ctx.done();
    }

    async function liked(answer) {
      const comment = q.comments.find(item => answer.time < item.under);
      setCut(ctx, cut, `
        <div class="verdict">
          ${lampsHTML("none")}
          <div class="board">
            <p class="b-row rv keep"><span class="b-k">${esc(T.q.answer)}</span><b class="b-v led">${esc(q.choices[0])}</b></p>
            <p class="b-row rv keep"><span class="b-k">${esc(q.watch)}</span><b class="b-v led"><span class="num">${answer.time.toFixed(2)}</span><small>${esc(T.q.sec)}</small></b></p>
          </div>
          <p class="say rv keep">${ph(comment.text)}</p>
          ${entry(false)}
        </div>`);
      await ctx.wait(220);
      $(".lamps", cut).dataset.lit = "kakutei";
      await ctx.wait(280);
      ctx.show($$(".b-row", cut)[0]);
      await ctx.wait(300);
      ctx.show($$(".b-row", cut)[1]);
      await ctx.wait(600);
      ctx.show(".say");
      await finish();
    }

    async function disliked(answer) {
      await probes;
      const m = C.media;
      const second = has.judgeHeart ? m.judgeHeart : m.judgeB;
      if (!ctx.instant) {
        setCut(ctx, cut, `
          <div class="verdict">
            ${lampsHTML("shingi")}
            <p class="announce rv keep">${ph(q.shingi)}</p>
            <figure class="monitor rv keep">
              <div class="mon-screen">
                ${img(m.judgeA, "mon-img")}${img(second, "mon-img mon-b")}
                ${has.judgeVideo ? `<video class="mon-video" muted playsinline webkit-playsinline preload="auto" src="${m.judgeVideo.src}"></video>` : ""}
                <i class="mon-flash" aria-hidden="true"></i><i class="mon-lines" aria-hidden="true"></i>
              </div>
              <figcaption><span>${esc(q.judge[0])}</span><b>${esc(q.judge[1])}</b></figcaption>
            </figure>
          </div>`);
        ctx.sfx("siren", C.sound.sirenVolume);
        await ctx.wait(150);
        ctx.show(".announce");
        await ctx.wait(400);
        const monitor = ctx.show(".monitor");
        const clip = $(".mon-video", cut);
        const played = clip ? await playClip(ctx, clip) : false;
        if (!played) {
          if (clip) clip.remove();
          await ctx.wait(850);
          monitor.classList.add("stamped");
          ctx.sfx("stamp");
          buzz(20);
          thud(monitor);
          await ctx.wait(1000);
        }
      }
      const slow = answer.time >= q.reasonBorder;
      hush("siren");
      setCut(ctx, cut, `
        <div class="verdict">
          ${lampsHTML("kakutei")}
          <div class="ruling">
            <p class="ruling-label rv keep">${esc(q.resultLabel)}</p>
            <h2 class="ruling-big rv keep">${ph(q.result)}</h2>
          </div>
          <p class="say rv keep">${ph(slow ? fill(q.reasonSlow, { t: answer.time.toFixed(2) }) : q.reasonFast)}</p>
          ${entry(true)}
        </div>`);
      await ctx.wait(200);
      ctx.show(".ruling-label");
      await ctx.wait(260);
      thud(ctx.show(".ruling-big"));
      await ctx.wait(650);
      ctx.show(".say");
      await finish();
    }

    function reveal(answer) {
      ctx.run(() => (answer.choice === q.choices[0] ? liked(answer) : disliked(answer)));
    }

    if (session.q1) {
      ctx.setInstant();
      output.textContent = session.q1.time.toFixed(2);
      reveal(session.q1);
      return;
    }

    let startedAt = performance.now();
    let frameId = 0;
    const tick = () => {
      output.textContent = ((performance.now() - startedAt) / 1000).toFixed(2);
      frameId = requestAnimationFrame(tick);
    };
    ctx.onEnter(() => { startedAt = performance.now(); tick(); });
    ctx.onLeave(() => cancelAnimationFrame(frameId));

    ask(ctx, cut, q.q, q.choices).then(index => {
      cancelAnimationFrame(frameId);
      const time = Math.max(0.01, Math.round((performance.now() - startedAt) / 10) / 100);
      output.textContent = time.toFixed(2);
      $(".watch", root).classList.add("stopped");
      session.q1 = { choice: q.choices[index], time };
      if (index === 1) session.stats.kirai += 1;
      save();
      ctx.run(async () => {
        await ctx.wait(C.time.markFill);
        reveal(session.q1);
      });
    });
  };

  /* 裁決室の動画。最後まで流れたら true、流せなかったら false */
  function playClip(ctx, clip) {
    return new Promise(resolve => {
      let settled = false;
      const finish = ok => {
        if (settled) return;
        settled = true;
        clearTimeout(guard);
        clearTimeout(startGuard);
        resolve(ok && ctx.alive);
      };
      const guard = setTimeout(() => finish(!clip.paused && clip.currentTime > 0), 9000);
      const startGuard = setTimeout(() => { if (!(clip.currentTime > 0)) finish(false); }, 1600);
      clip.addEventListener("ended", () => finish(true));
      clip.addEventListener("error", () => finish(false));
      clip.addEventListener("playing", () => clip.classList.add("on"));
      try {
        const p = clip.play();
        if (p && p.catch) p.catch(() => finish(false));
      } catch (e) {
        finish(false);
      }
    });
  }

  /* ---------- 2-4 第2問 ---------- */

  scenes.q2 = function (root, ctx) {
    const q = T.q2;
    const cut = questionFrame(root, 2, q.next);
    onAct(root, { next() { go("q3"); } });

    const item = (entry, mark, color) => `
      <li class="rp-item rv keep">
        <p class="rp-text"><span class="rp-k">${ph(entry.k)}</span><b class="rp-v">${quoted(entry.v)}</b></p>
        <span class="stamp rubber round ${color} rv">${esc(mark)}</span>
      </li>`;

    async function reveal(index) {
      if (!ctx.instant) {
        setCut(ctx, cut, `
          <div class="press">
            <p class="press-first rv keep">${ph(q.first[index])}</p>
            <h2 class="press-head rv keep">${ph(q.set)}</h2>
            <figure class="press-photo rv keep">
              <div class="press-img">
                <img src="${C.media.committee.src}" alt="">
                <i class="fl f1" aria-hidden="true"></i><i class="fl f2" aria-hidden="true"></i><i class="fl f3" aria-hidden="true"></i>
              </div>
              <ul class="plates">${q.plates.map(p => `<li><span>${esc(p[0])}</span><b>${ph(p[1])}</b></li>`).join("")}</ul>
            </figure>
            <div class="term rv keep">
              <p><span>${esc(q.termLabel)}</span><b>${esc(q.term)}</b><small>${esc(T.q.sec)}</small></p>
              <div class="term-bar"><i style="animation-duration:${C.time.committeeTerm}ms"></i></div>
            </div>
          </div>`);
        ctx.show(".press-first");
        await ctx.wait(260);
        ctx.show(".press-head");
        await ctx.wait(420);
        ctx.show(".press-photo");
        [0, 260, 900, 1500, 2300, 3000].forEach(ms => ctx.run(async () => { await ctx.wait(ms); if ($(".press", cut)) ctx.sfx("shutter", 0.7); }));
        await ctx.wait(420);
        ctx.show(".term");
        await ctx.wait(C.time.committeeTerm);
      }

      setCut(ctx, cut, `
        <article class="report">
          <h2 class="rp-title">${esc(q.report)}</h2>
          <ol class="rp-list">${q.evidence.map(entry => item(entry, q.white, "blue")).join("")}</ol>
          <div class="rp-concl rv keep">
            <p>${ph(q.conclusion)}</p>
            <span class="stamp seal round big blue rv">${esc(q.clean)}</span>
          </div>
          <div class="rp-extra rv">
            <p class="rp-but">${ph(q.but)}</p>
            <ul class="rp-list">${item(q.extra, q.black, "red")}</ul>
            <p class="rp-direct rv keep">${ph(q.direct)}</p>
          </div>
        </article>`);
      const paper = $(".report", cut);
      const rows = $$("ol.rp-list .rp-item", cut);
      await ctx.wait(220);
      for (const row of rows) {
        ctx.show(row);
        await ctx.wait(130);
        await stamp(ctx, $(".stamp", row), paper, 120);
        await ctx.wait(200);
      }
      await ctx.wait(160);
      ctx.show(".rp-concl");
      await ctx.wait(240);
      await stamp(ctx, $(".rp-concl .stamp", cut), paper, 140);
      await ctx.wait(820);
      const extra = ctx.show(".rp-extra");
      await ctx.wait(480);
      const last = $(".rp-item", extra);
      ctx.show(last);
      await ctx.wait(140);
      await stamp(ctx, $(".stamp", last), paper, 130);
      await ctx.wait(420);
      ctx.show(".rp-direct");
      await ctx.wait(320);
      ctx.show(".foot .btn", false);
      ctx.done();
    }

    if (session.q2) {
      ctx.setInstant();
      ctx.run(() => reveal(q.choices.indexOf(session.q2.choice)));
      return;
    }

    ask(ctx, cut, q.q, q.choices).then(index => {
      session.q2 = { choice: q.choices[index] };
      save();
      ctx.run(async () => {
        await ctx.wait(C.time.markFill);
        await reveal(index);
      });
    });
  };

  /* ---------- 2-5 第3問 ---------- */

  scenes.q3 = function (root, ctx) {
    const q = T.q3;
    const cut = questionFrame(root, 3, q.next);
    onAct(root, { next() { go("summary"); } });

    async function reveal(answer) {
      const fixed = answer.choice !== q.choices[0];
      if (!ctx.instant) {
        setCut(ctx, cut, `
          <div class="sheetwrap">
            <article class="asheet">
              <p class="as-row">
                <span class="as-k">${esc(T.q.answer)}</span>
                <span class="as-v">
                  <span class="as-ans${fixed ? " is-no" : ""}">${esc(answer.choice)}<i class="as-strike" aria-hidden="true"></i></span>
                  ${fixed
                    ? `<span class="stamp seal round small red rv">${esc(q.fixSeal)}</span><span class="as-hand rv">${esc(q.choices[0])}</span>`
                    : `<span class="stamp seal square red rv">${esc(q.cert.seal)}</span>`}
                </span>
              </p>
            </article>
            <p class="say rv keep">${ph(fixed ? q.fixed : q.yes)}</p>
          </div>`);
        const sheet = $(".asheet", cut);
        if (fixed) {
          await ctx.wait(520);
          $(".as-ans", cut).classList.add("struck");
          await ctx.wait(520);
          await stamp(ctx, $(".asheet .stamp", cut), sheet);
          await ctx.wait(300);
          ctx.show(".as-hand");
          await ctx.wait(520);
          ctx.show(".say");
          await ctx.wait(1100);
        } else {
          await ctx.wait(420);
          await stamp(ctx, $(".asheet .stamp", cut), sheet);
          await ctx.wait(320);
          ctx.show(".say");
          await ctx.wait(1150);
        }
      }

      const at = new Date(answer.at);
      const cert = q.cert;
      setCut(ctx, cut, `
        <div class="certwrap">
          <article class="cert">
            <h2 class="cert-title">${esc(cert.title)}</h2>
            <dl class="cert-rows">
              <div><dt>${esc(cert.answer)}</dt><dd><b class="cert-yes">${esc(cert.value)}</b>${fixed ? `<span class="ph cert-fixed">${esc(cert.fixedNote)}</span>` : ""}</dd></div>
              <div><dt>${esc(cert.dateLabel)}</dt><dd><span class="ph">${at.getFullYear()}年${at.getMonth() + 1}月${at.getDate()}日</span> <span class="ph">${pad(at.getHours())}時${pad(at.getMinutes())}分${pad(at.getSeconds())}秒</span></dd></div>
              <div><dt>${esc(cert.witnessLabel)}</dt><dd>${esc(cert.witness)}</dd></div>
            </dl>
            <p class="cert-note">${ph(cert.note)}</p>
            <span class="stamp seal square big red rv">${esc(cert.seal)}</span>
          </article>
          <div class="entries">${q.entries.map(e => entryHTML(e.no, e.line, { small: true })).join("")}</div>
        </div>`);
      await ctx.wait(480);
      await stamp(ctx, $(".cert .stamp", cut), $(".cert", cut));
      await ctx.wait(420);
      const cards = $$(".entry", cut);
      ctx.show(cards[0]);
      await ctx.wait(420);
      ctx.show(cards[1]);
      await ctx.wait(420);
      ctx.show(".foot .btn", false);
      ctx.done();
    }

    if (session.q3) {
      ctx.setInstant();
      ctx.run(() => reveal(session.q3));
      return;
    }

    ask(ctx, cut, q.q, q.choices).then(index => {
      session.q3 = { choice: q.choices[index], at: new Date().toISOString() };
      if (index === 1) session.stats.santaNo += 1;
      save();
      ctx.run(async () => {
        await ctx.wait(C.time.markFill);
        await reveal(session.q3);
      });
    });
  };

  /* ---------- 2-6 確認結果 ---------- */

  scenes.summary = function (root, ctx) {
    const t = T.summary;
    root.classList.add("night");
    root.innerHTML = `
      <div class="scroll sum-body">
        <h1 class="sum-title"><span>${esc(t.title[0])}</span><b>${esc(t.title[1])}</b></h1>
        <div class="board sum-board">
          ${t.rows.map(row => `<p class="sum-row rv keep"><span class="sum-q">${esc(row[0])}</span><b class="sum-a led">${esc(row[1])}</b><span class="sum-k">${esc(t.fixed)}</span></p>`).join("")}
        </div>
        <p class="sum-line rv keep">${ph(t.line1)}</p>
        <p class="sum-line sum-line2 rv keep">${ph(t.line2)}</p>
      </div>
      ${footHTML(t.next)}`;
    onAct(root, { next() { go("paper"); } });
    ctx.onEnter(() => ctx.run(async () => {
      await ctx.wait(260);
      for (const row of $$(".sum-row", root)) {
        ctx.show(row);
        await ctx.wait(190);
        row.classList.add("lit");
        ctx.sfx("stamp", 0.5);
        await ctx.wait(230);
      }
      await ctx.wait(240);
      ctx.show($$(".sum-line", root)[0]);
      await ctx.wait(700);
      ctx.show($$(".sum-line", root)[1]);
      await ctx.wait(560);
      ctx.show(".foot .btn", false);
      ctx.done();
    }));
  };

  /* ---------- 2-7 出馬表（新聞） ---------- */

  scenes.paper = function (root, ctx) {
    const t = T.paper;
    const today = new Date();
    const date = `${today.getFullYear()}年${today.getMonth() + 1}月${today.getDate()}日（${"日月火水木金土"[today.getDay()]}）`;
    const oddsHTML = h => (/^[\d.]+$/.test(h.odds) ? `<b class="num">${esc(h.odds)}</b>` : `<b class="word">${esc(h.odds)}</b>`);
    root.innerHTML = `
      <div class="scroll np">
        <header class="np-mast">
          <span class="np-extra">${esc(t.extra)}</span>
          <h1 class="np-name">${esc(t.name)}</h1>
          <time class="np-date">${esc(date)}</time>
        </header>
        <h2 class="np-head">${ph(t.head)}</h2>
        <p class="np-sub">${ph(t.sub)}</p>
        <aside class="np-view"><b>${esc(t.viewLabel)}</b><p>${ph(t.view)}</p></aside>
        <p class="np-guide"><span>${ph(t.guide)}</span></p>
        <ol class="np-table">
          ${C.horses.map(h => `
            <li><button type="button" class="np-row" data-act="pick" data-no="${h.no}" style="${frameStyle(h.no)}">
              <span class="waku">${h.no}</span>
              <span class="np-face"><img src="${h.img}" alt="" style="object-position:${h.pos}"></span>
              <span class="np-info">
                ${h.byAnswer ? `<em class="np-by">${esc(t.byAnswer)}</em>` : ""}
                <span class="np-top">
                  <span class="np-mark">${esc(h.mark)}</span>
                  <b class="np-horse">${esc(h.name)}</b>
                  <span class="np-odds"><small>${esc(t.win)}</small>${oddsHTML(h)}</span>
                </span>
                <span class="np-note">${ph(h.note)}</span>
              </span>
            </button></li>`).join("")}
        </ol>
      </div>
      <div class="pick" hidden></div>`;

    const sheet = $(".pick", root);

    function openPick(no) {
      const h = horse(no);
      session.pick = h.no;
      save();
      $$(".np-row", root).forEach(row => row.classList.toggle("sel", Number(row.dataset.no) === h.no));
      sheet.innerHTML = `
        <div class="pick-card" role="dialog" aria-modal="true" style="${frameStyle(h.no)}">
          <button type="button" class="pick-close" data-act="close" aria-label="とじる"><i aria-hidden="true"></i></button>
          <div class="pick-photo"><img src="${h.img}" alt="" style="object-position:${h.pos}"><b class="waku">${h.no}</b></div>
          <div class="pick-info">
            <h3 class="pick-name">${esc(h.name)}</h3>
            <p class="pick-meta">${h.mark ? `<span class="np-mark">${esc(h.mark)}</span>` : ""}<span class="pick-win">${esc(t.win)}</span>${oddsHTML(h)}</p>
            <p class="pick-note">${ph(h.note)}</p>
          </div>
          <button type="button" class="btn ink" data-act="bet">${esc(t.bet)}</button>
        </div>`;
      sheet.hidden = false;
    }

    function closePick() {
      sheet.hidden = true;
      sheet.innerHTML = "";
    }

    sheet.addEventListener("click", event => { if (event.target === sheet) closePick(); });

    onAct(root, {
      pick(target) { openPick(target.dataset.no); },
      close() { closePick(); },
      bet() {
        const h = horse(session.pick);
        if (!h) return;
        const resend = session.submissions > 0;
        session.bet = h.no;
        session.submissions += 1;
        const q1 = session.q1 || {};
        const q2 = session.q2 || {};
        const q3 = session.q3 || {};
        const hint = [
          `${T.q1.watch} ${q1.time != null ? q1.time.toFixed(2) : "-"}${T.q.sec}`,
          `疑い: ${q2.choice || "-"}`,
          `サンタ: ${q3.choice === T.q3.choices[1] ? "いいえ→訂正" : (q3.choice || "-")}`
        ].join(" / ");
        const job = queueNotification("chosen", {
          category: h.name,
          hint,
          resend,
          stats: { kirai: session.stats.kirai, ayashii: 0, santaNo: session.stats.santaNo },
          q1: T.q1.choices[0],
          ua: navigator.userAgent
        });
        save();
        deliver(job);
        go("ticket");
      }
    });

    primeVideo();
    ctx.onEnter(() => {
      if (session.pick && DEBUG && params.get("open") === "1") openPick(session.pick);
      ctx.done();
    });
  };

  /* ---------- 2-8 馬券 ---------- */

  scenes.ticket = function (root, ctx) {
    const t = T.ticket;
    root.innerHTML = `
      <div class="scroll tk-body">
        <div class="printer">
          <div class="printer-top" aria-hidden="true"><i></i><i></i><i></i></div>
          <i class="printer-slot" aria-hidden="true"></i>
          <div class="printer-feed">${ticketHTML(session.bet)}</div>
        </div>
      </div>
      ${footHTML(t.next)}`;
    onAct(root, { next() { go("rotate"); } });
    primeVideo();
    ctx.onEnter(() => ctx.run(async () => {
      await ctx.wait(reduced.matches ? 100 : 1500);
      ctx.sfx("stamp");
      buzz(16);
      thud($(".ticket", root));
      root.classList.add("printed");
      await ctx.wait(450);
      ctx.show(".foot .btn", false);
      ctx.done();
    }));
  };

  /* ---------- 2-9 スマホを横に ---------- */

  scenes.rotate = function (root, ctx) {
    const t = T.rotate;
    const turn = C.race.rotate >= 0 ? -90 : 90;
    root.classList.add("night");
    root.innerHTML = `
      <div class="scroll rot-body">
        <div class="rot-fig" aria-hidden="true" style="--turn:${turn}deg;--back:${-turn}deg">
          <div class="phone"><div class="phone-screen"><img src="${C.media.race.poster}" alt=""></div></div>
        </div>
        <h1 class="rot-title">${ph(t.title)}</h1>
        <p class="rot-sub">${ph(t.sub)}</p>
        <p class="rot-fine">${ph(t.fine)}</p>
      </div>
      <footer class="foot"><button type="button" class="btn go" data-act="start">${esc(t.start)}</button></footer>`;
    onAct(root, {
      start() { go("race", { kind: "black", play: playRace() }); }
    });
    primeVideo();
    ctx.onEnter(() => ctx.done());
  };

  /* ---------- 2-10 レース映像 ---------- */

  const theaterUI = {
    wait: $(".theater-wait", theater),
    pause: $(".theater-pause", theater),
    retry: $('[data-act="retry"]', theater),
    skip: $('[data-act="skip"]', theater),
    line: $(".theater-line i", theater)
  };

  function primeVideo() {
    if (video.getAttribute("src")) return;
    video.poster = C.media.race.poster;
    video.preload = "auto";
    video.src = C.media.race.src;
    try { video.load(); } catch (e) { /* 読み込みは再生のときにもう一度始まる */ }
  }

  /* タップの中で呼ぶ（音つきで再生するため） */
  function playRace() {
    primeVideo();
    audio.hold = true;
    applyBgm();
    if (theater.hidden) {
      theater.classList.add("pre");
      theater.hidden = false;
    }
    try {
      if (video.error) video.load();
      video.muted = false;
      video.volume = 1;
      if (video.readyState > 0) video.currentTime = 0;
    } catch (e) { /* 巻き戻せなくてもそのまま再生する */ }
    try {
      const p = video.play();
      if (!p || !p.then) return Promise.resolve();
      p.catch(() => { /* 失敗は場面の側で受けて「もう一度」を出す */ });
      return p;
    } catch (e) {
      return Promise.reject(e);
    }
  }

  scenes.race = function (root, ctx, opts) {
    const ui = theaterUI;
    let started = false;
    let ended = false;
    theater.style.setProperty("--race-rot", C.race.rotate + "deg");
    theater.hidden = false;
    theater.classList.remove("pre");
    ui.retry.textContent = T.race.retry;
    ui.skip.textContent = T.race.skip;
    ui.retry.hidden = true;
    ui.skip.hidden = true;
    ui.pause.hidden = true;
    ui.wait.hidden = false;
    ui.line.style.transform = "scaleX(0)";

    const on = (target, type, fn) => {
      target.addEventListener(type, fn);
      ctx.onLeave(() => target.removeEventListener(type, fn));
    };
    const fail = () => {
      if (ended || !ctx.alive) return;
      ui.wait.hidden = true;
      ui.retry.hidden = false;
    };
    const begun = () => {
      if (ended || !ctx.alive) return;
      started = true;
      ui.wait.hidden = true;
      ui.retry.hidden = true;
      ui.skip.hidden = true;
      ui.pause.hidden = true;
    };
    const attempt = promise => {
      ui.retry.hidden = true;
      ui.wait.hidden = started;
      (promise || playRace()).then(() => { if (!video.paused) begun(); }, fail);
    };
    const leave = () => go("result", { kind: "black" });

    on(video, "playing", begun);
    on(video, "waiting", () => { if (!ended) ui.wait.hidden = false; });
    on(video, "timeupdate", () => {
      if (!started && !video.paused && video.currentTime > 0) begun();
      if (video.duration) ui.line.style.transform = `scaleX(${Math.min(1, video.currentTime / video.duration)})`;
    });
    on(video, "error", fail);
    on(video, "ended", () => {
      if (ended) return;
      ended = true;
      ui.line.style.transform = "scaleX(1)";
      ctx.run(async () => {
        await ctx.wait(C.race.endDelay);
        leave();
      });
    });
    on(theater, "click", event => {
      const button = event.target.closest("[data-act]");
      if (button) {
        if (button.dataset.act === "retry") attempt();
        else if (button.dataset.act === "skip") leave();
        return;
      }
      if (!started || ended) return;
      if (video.paused) {
        ui.pause.hidden = true;
        video.play().catch(fail);
      } else {
        video.pause();
        ui.pause.hidden = false;
      }
    });
    on(doc, "visibilitychange", () => {
      if (doc.hidden && started && !ended && !video.paused) {
        video.pause();
        ui.pause.hidden = false;
      }
    });
    ctx.onLeave(() => {
      try { video.pause(); } catch (e) { /* 止められなくても続ける */ }
      theater.hidden = true;
      theater.classList.remove("pre");
      audio.hold = false;
      applyBgm();
    });
    ctx.run(async () => {
      await ctx.wait(C.race.skipAfter);
      if (!started && !ended) ui.skip.hidden = false;
    });
    attempt(opts.play);
  };

  /* ---------- 2-11 確定（的中） ---------- */

  scenes.result = function (root, ctx) {
    const t = T.result;
    const bet = horse(session.bet) || horse(8);
    const win = bet.no === t.ranks[0].no;
    const rank = (entry, index) => {
      const h = horse(entry.no);
      return `<p class="tote-row rv keep${index === 0 ? " first" : ""}" style="${frameStyle(h.no)}">
        <span class="tote-rank"><b>${esc(entry.rank)}</b><small>${esc(t.rankUnit)}</small></span>
        <span class="waku">${h.no}</span>
        <b class="tote-name led">${esc(h.name)}</b>
      </p>`;
    };
    root.classList.add("night");
    root.innerHTML = `
      <div class="scroll res-body">
        ${lampsHTML("kakutei", C.resultLamp === "red" ? "red" : "")}
        <div class="board tote">
          ${rank(t.ranks[0], 0)}
          <p class="tote-margin rv keep"><span>${esc(t.marginLabel)}</span><b>${esc(t.margin)}</b></p>
          ${rank(t.ranks[1], 1)}
          ${rank(t.ranks[2], 2)}
        </div>
        <section class="mine rv keep">
          <h2 class="mine-title"><span>${esc(t.mine)}</span></h2>
          <div class="mine-ticket">
            ${ticketHTML(bet.no, true)}
            ${win ? "" : `<span class="stamp rubber grey miss rv">${esc(t.miss)}<i class="miss-strike" aria-hidden="true"></i></span><span class="stamp seal round small red fix rv">${esc(T.q3.fixSeal)}</span>`}
            <span class="stamp rubber red hit rv">${esc(t.hit)}</span>
          </div>
        </section>
        <div class="res-say">
          ${win
            ? `<p class="say rv keep">${ph(t.hitLine)}</p>`
            : `<p class="say rv keep">${ph(t.ruling)}</p><p class="say sub rv keep">${ph(t.ruling2)}</p>`}
          ${bet.after ? `<p class="res-note rv keep">${ph(bet.after)}</p>` : ""}
        </div>
      </div>
      ${footHTML(t.next)}`;
    onAct(root, { next() { go("prize", { kind: "black" }); } });

    ctx.onEnter(() => ctx.run(async () => {
      const lamps = $(".lamps", root);
      const ticket = $(".mine-ticket", root);
      const says = $$(".say", root);
      await ctx.wait(200);
      for (const row of $$(".tote > *", root)) {
        ctx.show(row);
        await ctx.wait(200);
      }
      await ctx.wait(160);
      ctx.show(".mine");
      await ctx.wait(420);
      if (win) {
        await stamp(ctx, $(".hit", root), ticket);
        await ctx.wait(360);
        ctx.show(says[0]);
      } else {
        await stamp(ctx, $(".miss", root), ticket);
        await ctx.wait(1000);
        lamps.dataset.lit = "shingi";
        ctx.sfx("siren", C.sound.sirenVolume);
        await ctx.wait(320);
        ctx.show(says[0]);
        await ctx.wait(680);
        ctx.show(says[1]);
        await ctx.wait(480);
        $(".miss", root).classList.add("struck");
        await ctx.wait(240);
        await stamp(ctx, $(".fix", root), ticket, 120);
        await ctx.wait(240);
        lamps.dataset.lit = "kakutei";
        hush("siren");
        await stamp(ctx, $(".hit", root), ticket);
      }
      await ctx.wait(380);
      ctx.show(".res-note");
      await ctx.wait(300);
      ctx.show(".foot .btn", false);
      ctx.done();
    }));
  };

  /* ---------- 2-12 賞品 ---------- */

  scenes.prize = function (root, ctx) {
    const t = T.prize;
    const m = C.media;
    root.innerHTML = `
      <div class="scroll pz">
        <div class="pz-stage">
          ${img(m.prize, "pz-img")}
          <i class="pz-rays" aria-hidden="true"></i>
          <i class="pz-fade" aria-hidden="true"></i>
        </div>
        <div class="pz-text">
          <h1 class="pz-name rv keep">${esc(t.name)}</h1>
          <p class="pz-kinen rv keep"><span>${ph(t.kinen)}</span></p>
          <p class="pz-exchange rv keep">${ph(t.exchange)}</p>
          <p class="pz-xmas rv keep">${ph(t.xmas)}</p>
          <p class="pz-fine rv keep">${ph(t.fine)}</p>
          <figure class="pz-ending rv" hidden><div class="pz-ending-img"></div><figcaption>${ph(t.ending)}</figcaption></figure>
          ${C.letter ? `<aside class="pz-letter rv"><h2>${esc(t.letterTitle)}</h2><p>${esc(C.letter)}</p></aside>` : ""}
          <div class="pz-actions rv keep">
            <button type="button" class="mini-btn" data-act="again"><span>${esc(t.again)}</span></button>
            <button type="button" class="mini-btn" data-act="restart"><span>${esc(t.restart)}</span></button>
          </div>
        </div>
      </div>
      <div class="curtains" aria-hidden="true"><i class="curtain l"></i><i class="curtain r"></i></div>
      <div class="payout">
        <h2 class="payout-title rv keep">${esc(t.payout)}</h2>
        <p class="payout-line rv keep">${ph(t.inKind)}</p>
      </div>`;

    probes.then(() => {
      if (!has.ending || !ctx.alive) return;
      const figure = $(".pz-ending", root);
      $(".pz-ending-img", figure).innerHTML = img(m.ending);
      figure.hidden = false;
    });

    onAct(root, {
      again() { go("race", { kind: "black", play: playRace() }); },
      restart() {
        session.q1 = session.q2 = session.q3 = null;
        session.pick = session.bet = null;
        save();
        go("cover");
      }
    });

    ctx.onEnter(() => ctx.run(async () => {
      await ctx.wait(200);
      ctx.show(".payout-title");
      await ctx.wait(800);
      ctx.show(".payout-line");
      await ctx.wait(1500);
      root.classList.add("open");
      ctx.sfx(audio.bgm ? "roar" : "fanfare");
      buzz(30);
      await ctx.wait(reduced.matches ? 100 : 900);
      ctx.show(".pz-name", false);
      await ctx.wait(380);
      ctx.show(".pz-kinen", false);
      await ctx.wait(560);
      ctx.show(".pz-exchange", false);
      await ctx.wait(640);
      ctx.show(".pz-xmas", false);
      await ctx.wait(560);
      ctx.show(".pz-fine", false);
      $$(".pz-ending, .pz-letter, .pz-actions", root).forEach(node => ctx.show(node, false));
      ctx.done();
    }));
  };

  /* ---------- 始める ---------- */

  /* 確認用: ?debug=1&s=<画面名> でその画面から。足りない回答は仮で埋める。
     q1=suki|kirai・t=<秒>・q2=0|1|2・q3=yes|no を付けると、その設問は答えたあとの状態で出る。bet=<馬番>、open=1 で選んだ馬の札 */
  function startName() {
    let name = ORDER.includes(session.scene) ? session.scene : "cover";
    if (!DEBUG) return name;
    const wanted = params.get("s");
    if (!wanted || !ORDER.includes(wanted)) return name;
    name = wanted;
    const at = ORDER.indexOf(name);
    const q1 = params.get("q1");
    const q2 = params.get("q2");
    const q3 = params.get("q3");
    if (name === "q1" && !q1) session.q1 = null;
    else if (!session.q1 || q1 || params.get("t")) session.q1 = { choice: T.q1.choices[q1 === "kirai" ? 1 : 0], time: Number(params.get("t")) || 1.24 };
    if (name === "q2" && !q2) session.q2 = null;
    else if (!session.q2 || q2) session.q2 = { choice: T.q2.choices[Number(q2) || 0] };
    if (name === "q3" && !q3) session.q3 = null;
    else if (!session.q3 || q3) session.q3 = { choice: T.q3.choices[q3 === "no" ? 1 : 0], at: new Date().toISOString() };
    if (params.get("bet")) session.bet = session.pick = Number(params.get("bet"));
    if (at > ORDER.indexOf("paper") && !session.bet) session.bet = session.pick = 8;
    if (at <= ORDER.indexOf("paper") && !params.get("bet")) session.bet = null;
    session.scene = name;
    save();
    return name;
  }

  function warmFonts() {
    if (!doc.fonts || !doc.fonts.load) return Promise.resolve();
    const words = [];
    (function collect(value) {
      if (typeof value === "string") words.push(value);
      else if (value && typeof value === "object") Object.keys(value).forEach(key => collect(value[key]));
    })([T, C.horses]);
    const text = Array.from(new Set(words.join("") + "0123456789.年月日時分秒番（）日月火水木金土")).join("");
    const families = ['"Dela Gothic One"', '900 1em "Zen Kaku Gothic New"', '700 1em "Zen Kaku Gothic New"', '800 1em "Shippori Mincho B1"', '"Yuji Syuku"', '500 1em "Oswald"', '700 1em "Oswald"'];
    return Promise.all(families.map(family => doc.fonts.load(/1em/.test(family) ? family : "1em " + family, text).catch(() => null)));
  }

  function boot() {
    if (DEBUG) window.__cup = { audio, has, get session() { return session; } };
    wipeEl.style.setProperty("--wipe", C.time.wipe + "ms");
    stage.style.setProperty("--gate-open", C.time.gateOpen + "ms");
    snow.resize();
    doc.addEventListener("visibilitychange", () => {
      snow.refresh();
      if (!audio.ctx || !audio.unlocked) return;
      try { if (doc.hidden) audio.ctx.suspend(); else audio.ctx.resume(); } catch (e) { /* 音なしで続ける */ }
    });
    reduced.addEventListener && reduced.addEventListener("change", snow.refresh);

    if (gatePassed()) {
      mount(startName());
    } else {
      session = newSession();
      save();
      mount("gate");
    }

    const reveal = () => {
      if (stage.classList.contains("ready")) return;
      stage.classList.add("ready");
      startScene();
    };
    warmFonts().then(reveal);
    setTimeout(reveal, 1800);

    session.jobs.forEach(deliver);
    Object.keys(C.audio).forEach(name => { if (!/^bgm/.test(name)) fetchSound(name); });
  }

  boot();
})();
