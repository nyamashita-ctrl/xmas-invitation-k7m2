/*
 * 第1回 あきちゃん杯（やり直し） ― 画面の進行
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

  const ORDER = ["cover", "digest", "notice1", "notice2", "plea1", "plea2", "urgent", "paper", "ticket", "race", "beside", "invite"];
  /* 雪の濃さ（0 = 出さない）と、流す音楽。映像と、そのあとの黒い画面は、雪も音楽も無し */
  const SNOW = { gate: 2, cover: 2, notice1: 1, notice2: 1, plea1: 1, plea2: 1, urgent: 1, invite: 1 };
  const BGM = { cover: "bgmLobby", digest: "bgmLobby", notice1: "bgmLobby", notice2: "bgmLobby", plea1: "bgmLobby", plea2: "bgmLobby", urgent: "bgmLobby", paper: "bgmLobby", ticket: "bgmLobby" };
  /* 判子の結果を保存するときの値 */
  const OK = "ok";
  const NO = "no";

  /* ---------- 小道具 ---------- */

  const $ = (sel, root) => (root || doc).querySelector(sel);
  const $$ = (sel, root) => Array.from((root || doc).querySelectorAll(sel));
  const ENT = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };
  const esc = value => String(value).replace(/[&<>"']/g, ch => ENT[ch]);

  /* 文節ごとに折り返す。"|" は折り返してよい所、"\n" は改行、全角の空白は語の間 */
  function ph(text) {
    return String(text).split("\n").map(line =>
      line.split("|").map(part =>
        part.split("　").map(seg => (seg ? `<span class="ph">${esc(seg)}</span>` : "")).join('<span class="gap"> </span>')
      ).join("<wbr>")
    ).join("<br>");
  }

  /* 「見出し　中身」を全角の空白で 2 つに分ける */
  const halves = text => { const at = String(text).indexOf("　"); return at < 0 ? [String(text), ""] : [text.slice(0, at), text.slice(at + 1)]; };
  const horse = no => C.horses.find(h => h.no === Number(no));
  const frameStyle = no => { const f = C.frames[no]; return `--frame:${f.bg};--frame-ink:${f.ink}`; };
  const buzz = ms => { try { if (navigator.vibrate) navigator.vibrate(ms); } catch (e) { /* 振動なしで続ける */ } };
  const img = (media, cls) => `<img class="${cls || ""}" src="${media.src}" alt="" style="object-position:${media.pos || "50% 50%"}">`;

  /* 絵の一部だけを切り抜いて出す。crop は [左, 上, 幅, 高さ]（元の絵の画素） */
  function cropHTML(media, crop, cls) {
    const [x, y, w, h] = crop;
    const pct = value => (Math.round(value * 10000) / 100) + "%";
    return `<span class="crop ${cls || ""}" style="aspect-ratio:${w} / ${h};--ar:${Math.round(w / h * 1000) / 1000}"><img src="${media.src}" alt="" style="width:${pct(media.size[0] / w)};margin-left:${pct(-x / w)};margin-top:${pct(-y / w)}"></span>`;
  }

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
      plea1: null, plea2: null,          // 申立ての結果（OK / NO）
      caught: false, cams: false,        // 小芝居を見たか・監視カメラを増設したか
      pick: null, bet: null, submissions: 0,
      flipped: false,                    // 馬券を裏返して、招待券を出したか
      sound: C.sound.defaultOn !== false,
      jobs: []
    };
  }

  /* 「最初から」: 進み具合・鍵・ダイジェストを見た印・申請した日を全部消して、初めて開いたときと同じ状態（鍵の画面）に戻す */
  function startOver() {
    [C.storageKey, C.gateKey, C.digestKey, C.reserveKey].forEach(key => ["sessionStorage", "localStorage"].forEach(kind => {
      try { window[kind].removeItem(key); } catch (e) { /* 消せなくても進める */ }
    }));
    location.reload();
  }

  /* 進み具合はタブごと（sessionStorage）に置く。券を裏返したあとだけ、端末（localStorage）にも写しを残す */
  function readSaved(kind) {
    try {
      const saved = JSON.parse(window[kind].getItem(C.storageKey));
      if (saved && saved.sid && ORDER.includes(saved.scene)) return Object.assign(newSession(), saved);
    } catch (e) { /* 保存が読めないときは最初から */ }
    return null;
  }

  function save() {
    const data = JSON.stringify(session);
    try { sessionStorage.setItem(C.storageKey, data); } catch (e) { /* 保存できなくても進める */ }
    if (session.flipped) {
      try { localStorage.setItem(C.storageKey, data); } catch (e) { /* 端末に残せなくても進める */ }
    }
  }

  /* 端末に残す小さな印（読めない・残せない端末では、無いものとして進む） */
  function keep(key, value) {
    try { if (value == null) localStorage.removeItem(key); else localStorage.setItem(key, value); } catch (e) { /* 残せなくても進める */ }
  }
  function kept(key) {
    try { return localStorage.getItem(key); } catch (e) { return null; }
  }

  function gatePassed() {
    try { return sessionStorage.getItem(C.gateKey) === "1"; } catch (e) { return false; }
  }

  let session = readSaved("sessionStorage") || newSession();

  /* ---------- 音 ---------- */

  const audio = { ctx: null, master: null, raw: new Map(), ready: new Map(), loaded: {}, bgm: null, want: null, unlocked: false, hold: false };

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
    Object.keys(C.audio).forEach(name => { if (!/^bgm/.test(name)) decodeSound(name); });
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
      } catch (e) { /* 鳴らせなくても画面は進める */ }
    });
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
    if (!C.notifyUrl || !job || activeJobs.has(job) || job.status !== "sending") return;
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

  const has = { logo: false };

  function probeImage(src) {
    return new Promise(resolve => {
      const probe = new Image();
      probe.onload = () => resolve(probe.naturalWidth > 0);
      probe.onerror = () => resolve(false);
      probe.src = src;
    });
  }

  const probes = probeImage(C.media.logo.src).then(ok => { has.logo = ok; });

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
      /* real: 動きを省いているとき（再読み込みで戻ったとき）も、ほんとうに待つ */
      wait(ms, real) {
        if (!alive) return Promise.reject(new Cancelled());
        if (ctx.instant && !real) return Promise.resolve();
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

  /* keepOld: 前の画面を消さずに下へ残す（残した画面を返す。片付けは呼んだ側） */
  function mount(name, opts, keepOld) {
    let stale = null;
    if (current) {
      current.ctx.kill();
      if (keepOld) stale = current.root;
      else current.root.remove();
    }
    const root = doc.createElement("section");
    root.className = "scene s-" + name;
    const ctx = makeCtx(name, root);
    current = { name, root, ctx };
    host.appendChild(root);
    stage.dataset.scene = name;
    scenes[name](root, ctx, opts || {});
    setMood(name);
    return stale;
  }

  /* 雪と音楽を、場面に合わせる。最後の画面は、券を裏返した所から音楽が鳴り、雪が増える */
  function setMood(name) {
    const turned = name === "invite" && session.flipped;
    snow.set(turned ? 2 : SNOW[name] || 0);
    setBgm(turned ? "bgmFinale" : BGM[name] || null);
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
    } else if (kind === "cut") {
      /* 切り替えの動きなし（映像が終わったら、そのまま黒い画面へ） */
      mount(name, opts);
      finish();
    } else if (kind === "over") {
      /* いまの画面を下に残したまま、次の画面を上にかぶせる（緊急申立ての紙が、勝手に滑りこむ） */
      const stale = mount(name, Object.assign({}, opts, { over: true }), true);
      requestAnimationFrame(() => requestAnimationFrame(finish));
      setTimeout(() => { if (stale) stale.remove(); }, C.time.urgentSlide + 440);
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

  /* ---------- 部品 ---------- */

  function ticketHTML(no) {
    const h = horse(no);
    const t = T.ticket;
    return `<article class="ticket" style="${frameStyle(no)}">
      <header class="tk-head"><b class="tk-title">${esc(t.title)}</b><span class="tk-race">${ph(t.race)}</span></header>
      <div class="tk-main">
        <span class="tk-type">${esc(t.type)}</span>
        <b class="tk-no">${no}</b>
        <span class="tk-name">${esc(h.name)}</span>
      </div>
      <dl class="tk-meta">
        <div><dt>${esc(t.buyerLabel)}</dt><dd>${ph(t.buyer)}</dd></div>
        <div><dt>${esc(t.amountLabel)}</dt><dd>${ph(t.amount)}</dd></div>
      </dl>
      <i class="tk-bars" aria-hidden="true"></i>
    </article>`;
  }

  /* 判子: どんと落ちて、紙が少し揺れる */
  async function stamp(ctx, target, paper, delay, volume) {
    const node = ctx.show(target);
    if (!node || ctx.instant) return;
    await ctx.wait(delay == null ? 150 : delay);
    ctx.sfx("stamp", volume);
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

  /* 「申立人　4番 トナカイニサレタ」の 1 行 */
  function byHTML() {
    const [label, name] = halves(T.plea.by);
    return `<p class="plea-by"><span>${esc(label)}</span><b>${esc(name)}</b></p>`;
  }

  /* 申立書の紙。opts: tag（申立て n/2）・body（本文）・crop（土下座の絵の切り抜き）・extra（紙に足すもの） */
  function pleaHTML(opts) {
    return `<article class="plea">
      <header class="plea-head">
        <h1 class="plea-title">${esc(T.plea.title)}</h1>
        <p class="plea-tag">${esc(opts.tag)}</p>
      </header>
      <div class="plea-photo">${cropHTML(C.media.dogeza, opts.crop)}</div>
      <p class="plea-body">${ph(opts.body)}</p>
      <footer class="plea-foot">
        ${byHTML()}
        <i class="plea-box" aria-hidden="true"></i>
      </footer>
      <span class="stamp rubber plea-stamp rv"></span>
      ${opts.extra || ""}
    </article>`;
  }

  /* 判子の形のボタン 2 つ（認める＝赤・却下＝青） */
  function hankoHTML() {
    const face = (verdict, color, label) =>
      `<button type="button" class="hanko ${color}" data-act="judge" data-v="${verdict}"><span class="hanko-face"><b>${esc(label)}</b></span></button>`;
    return `<div class="hankos" role="group">${face(OK, "red", T.plea.ok)}${face(NO, "blue", T.plea.no)}</div>`;
  }

  /* 押した判子を紙に落とす。押さなかったほうは引っこめる */
  async function judge(ctx, root, verdict) {
    const sheet = $(".plea", root);
    const mark = $(".plea-stamp", sheet);
    const ok = verdict === OK;
    mark.classList.add(ok ? "red" : "blue");
    mark.textContent = ok ? T.plea.ok : T.plea.no;
    $$(".hanko", root).forEach(button => {
      button.disabled = true;
      button.classList.add(button.dataset.v === verdict ? "used" : "unused");
    });
    await stamp(ctx, mark, sheet);
    await ctx.wait(C.time.stampHold);
    $(".plea-zone", root).classList.add("judged");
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

  /* ---------- 3-1 表紙 ---------- */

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
          <span class="stamp rubber red cv-redo rv">${esc(t.redo)}</span>
        </div>
      </header>
      <footer class="cv-foot">
        <p class="cv-band">${t.band.map(item => `<span class="ph">${esc(item)}</span>`).join("<i>／</i>")}</p>
        <p class="cv-host">
          <span class="cv-host-k">${esc(t.hostLabel)}</span>
          <span class="cv-host-v">
            <b class="cv-old">${esc(t.host)}<i class="cv-strike" aria-hidden="true"></i><span class="stamp seal round small red cv-fix rv">${esc(t.fixSeal)}</span></b>
            <em class="cv-new">${esc(t.newHost)}</em>
          </span>
        </p>
        <button type="button" class="btn rv keep" data-act="enter">${esc(t.enter)}</button>
      </footer>`;

    loadDigest();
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
        unlockDigest();
        if (!session.opened) {
          session.opened = true;
          const job = queueNotification("opened");
          save();
          deliver(job);
        }
        go("digest");
      }
    });

    /* 題字に「やり直し」の判子 → 主催の名前に二重線・訂正印・書き足し */
    ctx.onEnter(() => ctx.run(async () => {
      await ctx.wait(C.time.coverStamp);
      await stamp(ctx, $(".cv-redo", root), $(".cv-logo", root));
      await ctx.wait(520);
      $(".cv-old", root).classList.add("struck");
      await ctx.wait(380);
      await stamp(ctx, $(".cv-fix", root), $(".cv-host", root), 120, C.sound.softVolume);
      await ctx.wait(280);
      ctx.show(".cv-new", false);
      await ctx.wait(520);
      ctx.show(".cv-foot .btn", false);
      ctx.done();
    }));
  };

  /* ---------- 3-1b 前回の大会のダイジェスト（縦の映像・音つき） ---------- */

  let digestVideo = null;
  let digestLive = false;   // ダイジェストの画面で流しはじめたか

  /* 表紙のうちから読みはじめて、押したらすぐ流れるようにする */
  function loadDigest() {
    if (digestVideo && !digestVideo.error) return digestVideo;
    const v = digestVideo = doc.createElement("video");
    v.muted = v.defaultMuted = true;
    v.playsInline = true;
    ["muted", "playsinline", "webkit-playsinline", "disablepictureinpicture", "disableremoteplayback"].forEach(name => v.setAttribute(name, ""));
    v.preload = "auto";
    v.src = C.media.digest.src;
    try { v.load(); } catch (e) { /* 読み込みは再生のときにもう一度始まる */ }
    [C.media.digest.poster, C.media.digest.last].forEach(src => { new Image().src = src; });
    return v;
  }

  /* 表紙の「入場する」のタップの中で一度だけ再生し、あとから音つきで流せるようにする（iPhone はタップの中でないと音つきで始められない） */
  function unlockDigest() {
    if (!session.sound) return;
    const v = loadDigest();
    digestLive = false;
    try {
      v.muted = false;
      const p = v.play();
      if (p && p.then) p.then(() => { if (!digestLive) { v.pause(); v.currentTime = 0; } }, () => { /* 流せなければ、画面の側で音なしにして流す */ });
    } catch (e) { /* 同上 */ }
  }

  scenes.digest = function (root, ctx) {
    const t = T.digest;
    const v = loadDigest();
    let seen = false;
    try { seen = localStorage.getItem(C.digestKey) === "1"; } catch (e) { /* 読めないときは初回の扱い */ }
    root.innerHTML = `
      <div class="dg-box">
        <img class="dg-poster" src="${C.media.digest.poster}" alt="" hidden>
        <button type="button" class="dg-play" data-act="play" aria-label="再生" hidden><i aria-hidden="true"></i></button>
      </div>
      ${seen ? `<button type="button" class="mini-btn dg-skip" data-act="next"><span>${esc(t.skip)}</span></button>` : ""}
      ${footHTML(t.next)}`;
    const box = $(".dg-box", root);
    const play = $(".dg-play", root);
    /* 題字の札の絵は、始まらないときだけ出す（自動で流れるときに出すと、題字が一度消えて出直すように見える） */
    const poster = $(".dg-poster", root);
    const showPoster = () => { if (v.currentTime < 0.1) poster.hidden = false; };
    const skip = $(".dg-skip", root);
    box.prepend(v);

    let over = false;
    const next = () => {
      if (skip) skip.hidden = true;
      ctx.show(".foot .btn", false);
      root.dataset.ready = "1";
    };
    /* 自動で流れない・途中で止まったとき: 押して再生できるようにし、「次へ」も出す */
    const stuck = () => {
      if (over || !ctx.alive || doc.hidden) return;
      play.hidden = false;
      showPoster();
      next();
    };
    /* 映像が読めないとき: 最後のコマの絵を出して、先へ進めるようにする */
    const broken = () => {
      if (over || !ctx.alive) return;
      over = true;
      hush(false);
      play.hidden = true;
      poster.remove();
      const still = new Image();
      still.alt = "";
      still.src = C.media.digest.last;
      still.addEventListener("error", () => still.remove());
      v.replaceWith(still);
      next();
      ctx.done();
    };
    /* 映像の音が鳴っている間は、待ち時間の音楽を止める */
    const hush = on => { audio.hold = on; applyBgm(); };
    const start = () => {
      play.hidden = true;
      digestLive = true;
      const attempt = muted => {
        v.muted = muted;
        hush(!muted);
        const fail = () => {
          if (over || !ctx.alive) return;
          if (v.error) broken();
          else if (!muted) attempt(true);   // 音つきで流せない端末では、音なしで流す
          else stuck();
        };
        try {
          const p = v.play();
          if (p && p.catch) p.catch(fail);
        } catch (e) { fail(); }
      };
      attempt(!session.sound);
    };
    const on = (target, type, fn) => {
      target.addEventListener(type, fn);
      ctx.onLeave(() => target.removeEventListener(type, fn));
    };
    on(v, "playing", () => { play.hidden = true; poster.hidden = true; });
    on(v, "pause", () => { if (digestLive && !v.ended) stuck(); });
    on(v, "error", broken);
    on(v, "ended", () => {
      if (over) return;
      over = true;
      hush(false);
      try { localStorage.setItem(C.digestKey, "1"); } catch (e) { /* 残せなくても進める */ }
      ctx.run(async () => {
        await ctx.wait(C.time.digestNext);
        next();
        ctx.done();
      });
    });
    /* ほかの画面から戻ってきたら、続きから流す */
    on(doc, "visibilitychange", () => { if (!doc.hidden && !over && v.paused) start(); });
    /* 本編の映像は、こちらが読めてから先読みする（回線を取り合わない） */
    on(v, "canplaythrough", primeVideo);
    ctx.onLeave(() => {
      over = true;
      digestLive = false;
      try { v.pause(); } catch (e) { /* 止められなくても続ける */ }
      hush(false);
      primeVideo();
    });

    onAct(root, { play: start, next() { go("notice1"); } });
    try { if (v.readyState > 0) v.currentTime = 0; } catch (e) { /* 巻き戻せなくても流す */ }
    ctx.onEnter(() => {
      if (v.error) { broken(); return; }
      if (v.readyState >= 4) primeVideo();
      start();
      /* 進みを見張る。しばらく進まなければ「次へ」を出す（流れだせば、そのまま流す） */
      ctx.run(async () => {
        let at = -1, still = 0;
        while (!over && root.dataset.ready !== "1") {
          await ctx.wait(500, true);
          still = v.currentTime > at + 0.01 || doc.hidden ? 0 : still + 500;
          at = v.currentTime;
          if (!over && still >= C.time.digestStall) { showPoster(); next(); }
        }
      });
    });
  };

  /* ---------- 3-2 お知らせ 1（掲示板の貼り紙） ---------- */

  scenes.notice1 = function (root, ctx) {
    const t = T.notice1;
    root.classList.add("night", "s-notice");
    root.innerHTML = `
      <div class="scroll nb-wrap">
        <div class="nb">
          <article class="bill roomy">
            <i class="pin" aria-hidden="true"></i>
            <h1 class="bill-title">${esc(t.title)}</h1>
            <p class="bill-lead">${ph(t.lead)}</p>
            <h2 class="bill-label rv keep"><span>${esc(t.reasonLabel)}</span></h2>
            <ol class="bill-list">${t.reasons.map(line => `<li class="rv keep">${ph(line)}</li>`).join("")}</ol>
            <p class="bill-note rv keep">${ph(t.note)}</p>
          </article>
        </div>
      </div>
      ${footHTML(t.next)}`;
    onAct(root, { next() { go("notice2"); } });
    ctx.onEnter(() => ctx.run(async () => {
      const items = $$(".bill-list li", root);
      await ctx.wait(760);
      ctx.show(".bill-label");
      await ctx.wait(240);
      ctx.show(items[0]);
      await ctx.wait(700);
      ctx.show(items[1]);
      await ctx.wait(700);
      ctx.show(items[2]);
      await ctx.wait(620);
      ctx.show(".bill-note");
      await ctx.wait(900);
      ctx.show(".foot .btn", false);
      ctx.done();
    }));
  };

  /* ---------- 3-3 お知らせ 2 ---------- */

  scenes.notice2 = function (root, ctx) {
    const t = T.notice2;
    root.classList.add("night", "s-notice");
    root.innerHTML = `
      <div class="scroll nb-wrap">
        <div class="nb">
          <article class="bill fired">
            <i class="pin" aria-hidden="true"></i>
            <p class="fired-line">${ph(t.fired)}</p>
            <figure class="fired-photo">${img(C.media.demoted)}</figure>
          </article>
          <article class="bill hired rv keep">
            <i class="pin gold" aria-hidden="true"></i>
            <p class="hired-line">${ph(t.hired)}</p>
          </article>
        </div>
      </div>
      ${footHTML(t.next)}`;
    onAct(root, { next() { go("plea1"); } });
    ctx.onEnter(() => ctx.run(async () => {
      await ctx.wait(1500);
      ctx.show(".hired");
      await ctx.wait(140);
      ctx.sfx("stamp", C.sound.softVolume);
      buzz(14);
      thud($(".nb", root));
      await ctx.wait(760);
      ctx.show(".foot .btn", false);
      ctx.done();
    }));
  };

  /* ---------- 3-4 申立て 1/2 ---------- */

  scenes.plea1 = function (root, ctx) {
    const t = T.plea1;
    root.classList.add("night", "s-plea");
    root.innerHTML = `
      <div class="scroll plea-wrap">
        <p class="plea-lead">${ph(t.lead)}</p>
        ${pleaHTML({ tag: t.tag, body: t.body, crop: C.media.dogeza.crop1 })}
        <div class="plea-zone">
          ${hankoHTML()}
          <div class="plea-result">
            <p class="say rv keep"></p>
            <div class="react rv keep"><span class="react-photo"></span><p class="say sub"></p></div>
          </div>
        </div>
      </div>
      ${footHTML(t.next)}`;

    async function reveal(verdict) {
      const lines = verdict === OK ? t.ok : t.no;
      $(".plea-result > .say", root).innerHTML = ph(lines[0]);
      $(".react .say", root).innerHTML = ph(lines[1]);
      $(".react-photo", root).innerHTML = img(verdict === OK ? C.media.joy : C.media.cry);
      await judge(ctx, root, verdict);
      ctx.show(".plea-result > .say");
      await ctx.wait(520);
      ctx.show(".react");
      await ctx.wait(640);
      ctx.show(".foot .btn", false);
      ctx.done();
    }

    onAct(root, {
      judge(target) {
        if (session.plea1) return;
        session.plea1 = target.dataset.v === NO ? NO : OK;
        save();
        buzz(12);
        ctx.run(() => reveal(session.plea1));
      },
      next() { go("plea2"); }
    });

    if (session.plea1) {
      ctx.setInstant();
      ctx.run(() => reveal(session.plea1));
      return;
    }
    ctx.onEnter(() => { root.dataset.ready = "1"; });
  };

  /* ---------- 3-5 申立て 2/2（手がシールを貼りにくる → 笛 → はがされる） ---------- */

  scenes.plea2 = function (root, ctx) {
    const t = T.plea2;
    const tm = C.time;
    const hand = C.media.hand;
    const [caughtLabel, caughtCount] = halves(t.caught);
    const half = Math.ceil(t.sticker.length / 2);
    const stickerHTML = cls =>
      `<span class="sticker ${cls}" aria-hidden="true"><b>${esc(t.sticker.slice(0, half))}</b><b>${esc(t.sticker.slice(half))}</b></span>`;
    const camHTML = (v, index) => {
      const own = index === t.cams - 1;
      return `<span class="cam rv keep${own ? " own" : ""}"><i class="cam-arm"></i><i class="cam-body"></i>${own ? `<em class="cam-tag">${esc(t.camTag)}</em>` : ""}</span>`;
    };
    root.classList.add("night", "s-plea");
    root.innerHTML = `
      <div class="scroll plea-wrap">
        <div class="cams" aria-hidden="true">${Array.from({ length: t.cams }, camHTML).join("")}</div>
        ${pleaHTML({ tag: t.tag, body: t.body, crop: C.media.dogeza.crop2, extra: `<p class="caught rv"><span>${esc(caughtLabel)}</span><b>${esc(caughtCount)}</b></p>` })}
        <div class="plea-zone">
          ${hankoHTML()}
          <div class="plea-result">
            <p class="say rv keep v1"></p>
            <p class="say sub rv keep v2"></p>
            <p class="plea-also rv keep">${ph(t.also)}</p>
          </div>
          <div class="plea-report">
            <p class="say rv keep">${ph(t.camDone[0])}</p>
            <p class="say sub rv keep">${ph(t.camDone[1])}</p>
          </div>
        </div>
      </div>
      <footer class="foot cam-foot rv keep">
        <p class="cam-label"><span>${esc(t.camLabel)}</span></p>
        <button type="button" class="btn" data-act="cams">${esc(t.camButton)}</button>
      </footer>
      <div class="skit" aria-hidden="true">
        <div class="mitt">${stickerHTML("held")}<img src="${hand.src}" alt=""></div>
        <div class="alert"><p class="alert-main">${esc(t.alert)}</p><p class="alert-sub">${ph(t.alertSub)}</p></div>
      </div>`;

    const zone = $(".plea-zone", root);
    const layer = $(".skit", root);
    const mitt = $(".mitt", root);
    const paw = $("img", mitt);
    const okButton = $(".hanko.red", root);
    okButton.insertAdjacentHTML("beforeend", stickerHTML("stuck"));
    const stuck = $(".sticker.stuck", root);
    paw.addEventListener("error", () => paw.remove());

    /* 摘発の札を出して、判子を押せるようにする */
    async function unlock(live) {
      session.caught = true;
      save();
      ctx.show(".caught", false);
      if (live) {
        ctx.sfx("stamp", C.sound.softVolume);
        await ctx.wait(tm.skitFree);
      }
      root.classList.remove("skit-on");
      delete zone.dataset.locked;
      root.dataset.ready = "1";
    }

    async function skit() {
      await ctx.wait(tm.skitDelay);
      if (reduced.matches) { await unlock(false); return; }

      /* 手の絵が読めていなければ、シールだけが飛んでくる */
      if (!paw.isConnected || !paw.complete || !paw.naturalWidth) {
        paw.remove();
        mitt.classList.add("bare");
      }
      /* シールが貼られる場所（「認める」の角）に、手の指先を合わせる */
      const base = root.getBoundingClientRect();
      const spot = stuck.getBoundingClientRect();
      const size = stuck.offsetWidth;
      const width = size / hand.sticker;
      const height = width * hand.ratio;
      const left = spot.left + spot.width / 2 - base.left - width * hand.tip[0];
      const top = spot.top + spot.height / 2 - base.top - height * hand.tip[1];
      /* 画面の右下の外から、腕の向きにそって入ってくる */
      const slope = Math.hypot(1, hand.ratio);
      const far = Math.min((base.width - left) * slope, (base.height - top) * slope / hand.ratio) + size;
      mitt.style.cssText = `left:${left}px;top:${top}px;width:${width}px;height:${height}px;` +
        `--tip-x:${hand.tip[0] * 100}%;--tip-y:${hand.tip[1] * 100}%;--far-x:${far / slope}px;--far-y:${far * hand.ratio / slope}px;` +
        `--seal:${size}px;--reach:${tm.skitReach}ms`;
      layer.style.setProperty("--peel", tm.skitPeel + "ms");
      stuck.style.setProperty("--peel", tm.skitPeel + "ms");
      root.classList.add("skit-on");
      void mitt.offsetWidth;
      mitt.classList.add("reach");
      await ctx.wait(tm.skitReach * tm.skitStick);

      /* ぺたっ: シールは判子に残り、手だけが引っこむ */
      mitt.classList.add("dropped");
      stuck.classList.add("on");
      thud(okButton);
      buzz(10);
      await ctx.wait(tm.skitReach * (1 - tm.skitStick) + tm.skitBeat);

      /* 笛。赤い帯が画面を横切る */
      ctx.sfx("whistle");
      buzz([40, 70, 40]);
      layer.classList.add("alarm");
      stuck.classList.add("spotted");
      await ctx.wait(tm.skitAlert);

      /* シールがはがれて飛んでいく */
      ctx.sfx("peel");
      stuck.classList.remove("spotted");
      stuck.classList.add("peel");
      await ctx.wait(tm.skitPeel + tm.skitClear);
      layer.classList.add("clear");
      await ctx.wait(tm.skitTag);
      mitt.remove();
      thud($(".plea", root));
      await unlock(true);
    }

    /* 監視カメラが 1 台ずつ点いて、報告のあと、次の紙が勝手に滑りこむ */
    async function install() {
      $(".cam-foot", root).classList.add("used");
      for (const cam of $$(".cam", root)) {
        ctx.show(cam, false);
        ctx.sfx("stamp", C.sound.softVolume);
        buzz(8);
        await ctx.wait(tm.camStep);
      }
      await ctx.wait(260);
      zone.classList.add("reported");
      const says = $$(".plea-report .say", root);
      ctx.show(says[0]);
      await ctx.wait(560);
      ctx.show(says[1]);
      root.classList.add("own-on");
      await ctx.wait(tm.urgentAfter, true);
      go("urgent", { kind: "over" });
    }

    async function reveal(verdict) {
      const lines = verdict === OK ? t.ok : t.no;
      $(".v1", root).innerHTML = ph(lines[0]);
      $(".v2", root).innerHTML = ph(lines[1]);
      ctx.show(".caught", false);
      await judge(ctx, root, verdict);
      ctx.show(".v1");
      await ctx.wait(460);
      ctx.show(".v2");
      await ctx.wait(760);
      ctx.show(".plea-also");
      await ctx.wait(640);
      if (session.cams) {
        await install();
        return;
      }
      ctx.show(".cam-foot", false);
      root.dataset.verdict = "1";
    }

    onAct(root, {
      judge(target) {
        if (session.plea2 || zone.dataset.locked) return;
        session.plea2 = target.dataset.v === NO ? NO : OK;
        save();
        buzz(12);
        ctx.run(() => reveal(session.plea2));
      },
      cams() {
        if (session.cams || !session.plea2) return;
        session.cams = true;
        save();
        buzz(12);
        ctx.run(install);
      }
    });

    if (session.plea2) {
      mitt.remove();
      ctx.setInstant();
      ctx.run(() => reveal(session.plea2));
      return;
    }
    zone.dataset.locked = "1";
    if (session.caught) {
      mitt.remove();
      ctx.onEnter(() => ctx.run(() => unlock(false)));
      return;
    }
    ctx.onEnter(() => ctx.run(skit));
  };

  /* ---------- 3-6 緊急申立て（押す所が無い。勝手に却下される） ---------- */

  scenes.urgent = function (root, ctx, opts) {
    const t = T.urgent;
    const tm = C.time;
    if (opts.over) root.classList.add("over");
    root.style.setProperty("--slide", tm.urgentSlide + "ms");
    root.innerHTML = `
      <i class="ug-bg night" aria-hidden="true"></i>
      <div class="scroll ug-wrap">
        <article class="ug-paper">
          <header class="ug-head"><h1 class="ug-title">${esc(t.title)}</h1><p class="ug-off">${esc(t.off)}</p></header>
          <p class="ug-body">${ph(t.body)}</p>
          ${byHTML()}
          <span class="stamp rubber blue ug-stamp rv">${esc(t.stamp)}</span>
        </article>
        <div class="ug-says">
          <p class="say rv keep">${ph(t.line)}</p>
          <p class="ug-fine rv keep">${ph(t.fine)}</p>
          <p class="say sub rv keep">${ph(t.after)}</p>
        </div>
      </div>
      ${footHTML(t.next)}`;
    onAct(root, { next() { go("paper"); } });
    ctx.onEnter(() => ctx.run(async () => {
      const says = $$(".ug-says .say", root);
      ctx.sfx("paper");
      await ctx.wait(tm.urgentSlide + tm.urgentStamp);
      await stamp(ctx, $(".ug-stamp", root), $(".ug-paper", root));
      await ctx.wait(620);
      ctx.show(says[0]);
      await ctx.wait(760);
      ctx.show(".ug-fine");
      await ctx.wait(620);
      ctx.show(says[1]);
      await ctx.wait(560);
      ctx.show(".foot .btn", false);
      ctx.done();
    }));
  };

  /* ---------- 3-7 号外（出馬表） ---------- */

  scenes.paper = function (root, ctx) {
    const t = T.paper;
    const today = new Date();
    const date = `${today.getFullYear()}年${today.getMonth() + 1}月${today.getDate()}日（${"日月火水木金土"[today.getDay()]}）`;
    const rowHTML = h => {
      const cells = `
        <span class="waku">${h.no}</span>
        <span class="np-face"><img src="${h.img}" alt="" style="object-position:${h.pos}"></span>`;
      /* 出走取消の馬は、押せない行にする */
      if (h.scratched) {
        return `<li><div class="np-row out" style="${frameStyle(h.no)}">${cells}
          <span class="np-info"><b class="np-horse">${esc(h.name)}</b><span class="stamp rubber red np-out">${esc(t.scratched)}</span></span>
        </div></li>`;
      }
      return `<li><button type="button" class="np-row" data-act="pick" data-no="${h.no}" style="${frameStyle(h.no)}">${cells}
        <span class="np-info"><b class="np-horse">${esc(h.name)}</b><span class="np-note">${ph(h.note)}</span></span>
      </button></li>`;
    };
    root.innerHTML = `
      <div class="scroll np">
        <header class="np-mast">
          <span class="np-extra">${esc(t.extra)}</span>
          <h1 class="np-name">${esc(t.name)}</h1>
          <time class="np-date">${esc(date)}</time>
        </header>
        <h2 class="np-head">${ph(t.head)}</h2>
        <p class="np-sub">${ph(t.sub)}</p>
        <aside class="np-box np-rule"><b>${esc(t.ruleLabel)}</b><p>${ph(t.rule)}</p></aside>
        <aside class="np-box np-view"><b>${esc(t.viewLabel)}</b><p>${ph(t.view)}</p></aside>
        <p class="np-guide"><span>${ph(t.guide)}</span></p>
        <ol class="np-table">${C.horses.map(rowHTML).join("")}</ol>
      </div>
      <div class="pick" hidden></div>`;

    const sheet = $(".pick", root);

    function openPick(no) {
      const h = horse(no);
      if (!h || h.scratched) return;
      session.pick = h.no;
      save();
      $$(".np-row", root).forEach(row => row.classList.toggle("sel", Number(row.dataset.no) === h.no));
      sheet.innerHTML = `
        <div class="pick-card" role="dialog" aria-modal="true" style="${frameStyle(h.no)}">
          <button type="button" class="pick-close" data-act="close" aria-label="とじる"><i aria-hidden="true"></i></button>
          <div class="pick-photo"><img src="${h.img}" alt="" style="object-position:${h.pos}"><b class="waku">${h.no}</b></div>
          <div class="pick-info">
            <h3 class="pick-name">${esc(h.name)}</h3>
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
        if (!h || h.scratched) return;
        const resend = session.submissions > 0;
        session.bet = h.no;
        session.submissions += 1;
        const word = verdict => (verdict === NO ? T.plea.no : verdict === OK ? T.plea.ok : "-");
        const job = queueNotification("chosen", {
          category: h.name,
          hint: `${C.notifyLabels[0]}: ${word(session.plea1)} / ${C.notifyLabels[1]}: ${word(session.plea2)}`,
          resend,
          stats: { kirai: session.plea1 === NO ? 1 : 0, ayashii: 0, santaNo: session.plea2 === NO ? 1 : 0 },
          q1: word(session.plea1),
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

  /* ---------- 3-8 馬券＋「スマホを横に」 ---------- */

  scenes.ticket = function (root, ctx) {
    const t = T.ticket;
    const turn = C.race.rotate >= 0 ? -90 : 90;
    const no = horse(session.bet) ? session.bet : C.winner;
    root.innerHTML = `
      <div class="scroll tk-body">
        <div class="printer">
          <div class="printer-top" aria-hidden="true"><i></i><i></i><i></i></div>
          <i class="printer-slot" aria-hidden="true"></i>
          <div class="printer-feed">${ticketHTML(no)}</div>
        </div>
        <section class="turn rv keep">
          <div class="turn-fig" aria-hidden="true" style="--turn:${turn}deg;--back:${-turn}deg">
            <div class="phone"><div class="phone-screen"><img src="${C.media.race.poster}" alt=""></div></div>
          </div>
          <div class="turn-text">
            <h2 class="turn-title">${ph(t.rotate)}</h2>
            <p class="turn-sound">${ph(t.sound)}</p>
            <p class="turn-fine">${ph(t.fine)}</p>
          </div>
        </section>
      </div>
      <footer class="foot"><button type="button" class="btn go rv keep" data-act="start">${esc(t.start)}</button></footer>`;
    onAct(root, {
      start() { go("race", { kind: "black", play: playRace() }); }
    });
    primeVideo();
    ctx.onEnter(() => ctx.run(async () => {
      await ctx.wait(reduced.matches ? 100 : C.time.print);
      ctx.sfx("stamp");
      buzz(16);
      thud($(".ticket", root));
      root.classList.add("printed");
      await ctx.wait(460);
      ctx.show(".turn");
      await ctx.wait(520);
      ctx.show(".foot .btn", false);
      ctx.done();
    }));
  };

  /* ---------- 3-9 レース映像 ---------- */

  const theaterUI = {
    wait: $(".theater-wait", theater),
    pause: $(".theater-pause", theater),
    retry: $('[data-act="retry"]', theater),
    skip: $('[data-act="skip"]', theater),
    line: $(".theater-line i", theater),
    after: $(".theater-after", theater)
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
      theaterUI.after.hidden = true;
      theater.classList.remove("after");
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
    ui.after.hidden = true;
    theater.hidden = false;
    theater.classList.remove("pre", "after");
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
    /* 映像の最後も黒い画面なので、切り替えの動きを入れずに、そのまま次の黒い画面へつなぐ */
    const leave = () => {
      if (!ctx.alive) return;
      if (!go("beside", { kind: "cut", fromRace: true })) setTimeout(leave, 120);
    };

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
      leave();
    });
    on(theater, "click", event => {
      const button = event.target.closest("[data-act]");
      if (button) {
        if (button.dataset.act === "retry") attempt();
        else if (button.dataset.act === "skip") { ended = true; leave(); }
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

  /* ---------- 3-10 「となりを、見てください。」 ---------- */

  /* 映像と同じ入れ物の中に出すので、文字の向きは映像と同じになる（縦向きの画面なら 90 度回る） */
  scenes.beside = function (root, ctx, opts) {
    const t = T.beside;
    const tm = C.time;
    const box = theaterUI.after;
    /* 再読み込みで戻ったときと、2 回目以降（券を裏返したあと）は、待たせない */
    const back = !opts.fromRace;
    const soon = back || session.flipped;

    $(".after-line", box).innerHTML = ph(t.line);
    $(".after-note", box).innerHTML = ph(t.more);
    $(".after-btn span", box).textContent = t.check;
    ["wait", "pause", "retry", "skip"].forEach(key => { theaterUI[key].hidden = true; });
    theater.style.setProperty("--race-rot", C.race.rotate + "deg");
    box.classList.remove("on", "more", "leave");
    theater.classList.remove("pre");
    theater.classList.add("after");
    box.hidden = false;
    theater.hidden = false;

    const tap = event => {
      if (!event.target.closest('[data-act="check"]') || busy) return;
      if (go("invite", { kind: "black" })) box.classList.add("leave");
    };
    theater.addEventListener("click", tap);
    ctx.onLeave(() => {
      theater.removeEventListener("click", tap);
      theater.hidden = true;
      theater.classList.remove("after");
      box.hidden = true;
      box.classList.remove("on", "more", "leave");
    });
    ctx.onEnter(() => ctx.run(async () => {
      await ctx.wait(back ? 160 : tm.besideIn);
      box.classList.add("on");
      root.dataset.ready = "1";
      await ctx.wait(soon ? tm.besideMoreBack : tm.besideMore);
      box.classList.add("more");
      ctx.done();
    }));
  };

  /* ---------- 3-11 馬券の確認 → 裏返すと招待券 ---------- */

  scenes.invite = function (root, ctx) {
    const t = T.invite;
    const tm = C.time;
    const no = horse(session.bet) ? session.bet : C.winner;
    const hit = no === C.winner;
    const lines = hit ? t.hitLines : t.missLines;
    const letter = [].concat(C.letter || []).join("\n").split("\n").map(line => line.trim()).filter(Boolean);
    const rowHTML = row => {
      const [label, value, mark, small] = row;
      const [lead, name] = halves(value);
      /* big: 全角の空白のあと（店の名前）を大きく出す */
      const body = mark === "big" && name
        ? `<span class="pass-lead">${esc(lead)}</span><strong class="pass-name">${esc(name)}</strong>`
        : ph(value);
      return `<div class="pass-row${mark ? " " + esc(mark) : ""}"><dt>${esc(label)}</dt><dd>${body}${small && C.reserveUrl ? `<small class="pass-small">${ph(small)}</small>` : ""}</dd></div>`;
    };
    /* 沿道カメラの記録（配達記録の札の中。config.js の roadside が true の件だけ） */
    const roadHTML = r => {
      const [label, answer] = halves(r.view || "");
      return `<section class="road">
        <h3 class="road-title"><span>${esc(r.title)}</span></h3>
        <figure class="road-photo"><img src="${C.media[r.media].src}" alt=""><figcaption><b><i aria-hidden="true"></i>${esc(t.roadRec)}</b><span>${esc(t.roadCam)}</span></figcaption></figure>
        <p class="road-who">${ph(r.who)}</p>
        <ul class="road-lines">${r.lines.map(([who, words]) => `<li>${who ? `<span class="road-name">${esc(who)}</span>` : ""}<b>${ph(words)}</b></li>`).join("")}</ul>
        <p class="road-fine">${ph(r.fine)}</p>
        ${r.view ? `<p class="road-view"><span>${esc(label)}</span><b>${esc(answer)}</b></p>` : ""}
      </section>`;
    };
    const roads = t.road.filter(r => C.roadside && C.roadside[r.key]);
    root.classList.add("night");
    root.style.setProperty("--flip", tm.flip + "ms");
    root.innerHTML = `
      <div class="scroll iv-wrap">
        <h1 class="iv-title"><span>${esc(t.title)}</span></h1>
        <div class="flip">
          <div class="flip-card">
            <div class="flip-face front">
              ${ticketHTML(no)}
              <span class="stamp rubber ${hit ? "red" : "blue"} iv-stamp rv">${esc(hit ? t.hit : t.miss)}</span>
            </div>
            <div class="flip-face back">
              <article class="pass">
                <figure class="pass-art"><img src="${C.media.kani.src}" alt="" style="object-position:${C.media.kani.pos || "50% 50%"}"></figure>
                <div class="pass-main">
                  <p class="pass-band">${ph(t.passBand)}</p>
                  <h2 class="pass-title">${ph(t.passTitle)}</h2>
                  <dl class="pass-rows">${t.rows.map(rowHTML).join("")}</dl>
                </div>
              </article>
            </div>
          </div>
        </div>
        <div class="iv-says">
          <p class="say rv keep">${ph(lines[0])}</p>
          <p class="say sub rv keep">${ph(lines[1])}</p>
        </div>
        <div class="iv-after">
          ${letter.length ? `<aside class="iv-letter rv keep"><h2>${esc(t.letterTitle)}</h2>${letter.map(line => `<p>${line.includes("|") ? ph(line) : esc(line)}</p>`).join("")}</aside>` : ""}
          <p class="iv-xmas rv keep">${ph(t.xmas)}</p>
          ${C.reserveUrl ? `<section class="apply rv keep"><h2 class="apply-title">${esc(t.apply.title)}</h2><div class="apply-body"></div></section>` : ""}
          <aside class="record rv keep">
            <h2 class="record-title"><span>${esc(t.recordTitle)}</span></h2>
            <div class="record-body">
              <figure class="record-photo">${img(C.media.deliver)}<span class="stamp rubber red record-stamp rv">${esc(t.recordStamp)}</span></figure>
              <dl class="record-rows">${t.record.map(row => `<div><dt>${esc(row[0])}</dt><dd>${ph(row[1])}</dd></div>`).join("")}</dl>
            </div>
            ${roads.map(roadHTML).join("")}
          </aside>
          <div class="iv-actions rv keep">
            <button type="button" class="mini-btn" data-act="again"><span>${esc(t.again)}</span></button>
            <button type="button" class="mini-btn" data-act="restart"><span>${esc(t.restart)}</span></button>
          </div>
        </div>
      </div>
      ${footHTML(t.flip, "flip")}`;

    const scroll = $(".scroll", root);
    if (C.reserveUrl) applyForm(ctx, $(".apply", root));
    /* 挿絵が読めないときは、挿絵の欄ごと外す */
    const art = $(".pass-art img", root);
    const dropArt = () => { const frame = art.closest(".pass-art"); if (frame) frame.remove(); };
    art.addEventListener("error", dropArt);
    if (art.complete && !art.naturalWidth) dropArt();
    $$(".road-photo img", root).forEach(photo => photo.addEventListener("error", () => photo.closest(".road-photo").remove()));

    /* 券の下: 見える所まで来たものから、上から順に出す（勢いよく送って通りすぎたものも、出たことにする） */
    const watchers = new Set();
    ctx.onLeave(() => { watchers.forEach(watcher => watcher.disconnect()); watchers.clear(); });
    const inView = (node, last) => new Promise(resolve => {
      if (ctx.instant || !("IntersectionObserver" in window)) { resolve(); return; }
      const watcher = new IntersectionObserver(entries => {
        if (!entries.some(entry => entry.isIntersecting)) return;
        watcher.disconnect();
        watchers.delete(watcher);
        resolve();
      }, { root: scroll, rootMargin: last ? "100000px 0px 0px 0px" : "100000px 0px -8% 0px" });   // 最後の 1 つは、いちばん下まで送っても下の 8% から出ない
      watchers.add(watcher);
      watcher.observe(node);
    });

    async function below() {
      await ctx.wait(620);
      for (const item of $$(".iv-after > .rv", root)) {
        /* 添えたカードは待たずに出す（券の下にのぞくので、続きがあると分かる） */
        if (!item.classList.contains("iv-letter")) await inView(item, !item.nextElementSibling);
        ctx.show(item, false);
        if (item.classList.contains("record")) {
          await ctx.wait(520);
          await stamp(ctx, $(".record-stamp", item), $(".record-photo", item), 140, C.sound.softVolume);
        }
        await ctx.wait(item.classList.contains("iv-letter") ? 1100 : 760);
      }
      ctx.done();
    }

    /* くるっと裏返す。半分まで回った所（券が真横を向いて見えない所）で、表と裏を差し替える */
    async function turn() {
      openTicket();
      setMood("invite");
      ctx.sfx("paper");
      buzz(12);
      $(".foot .btn", root).disabled = true;
      if (reduced.matches) {
        root.classList.add("flipped");
        scroll.scrollTop = 0;
      } else {
        root.classList.add("flipping");
        await ctx.wait(tm.flip / 2);
        root.classList.add("flipped");
        scroll.scrollTop = 0;
        await ctx.wait(tm.flip / 2);
        root.classList.remove("flipping");
      }
      root.dataset.flipped = "1";
      await below();
    }

    onAct(root, {
      flip() {
        if (session.flipped) return;
        ctx.run(turn);
      },
      again() { go("race", { kind: "black", play: playRace() }); },
      restart: startOver
    });

    /* 一度裏返したあとは、裏面が出た状態から（判子や裏返しの動きはやり直さない） */
    if (session.flipped) {
      ctx.setInstant();
      root.classList.add("flipped");
      root.dataset.flipped = "1";
      ctx.run(below);
      return;
    }
    ctx.onEnter(() => ctx.run(async () => {
      const says = $$(".iv-says .say", root);
      await ctx.wait(tm.checkStamp);
      await stamp(ctx, $(".iv-stamp", root), $(".ticket", root));
      await ctx.wait(tm.stampHold);
      ctx.show(says[0]);
      await ctx.wait(720);
      ctx.show(says[1]);
      await ctx.wait(620);
      ctx.show(".foot .btn", false);
      root.dataset.ready = "1";
    }));
  };

  /* ---------- 3-11b 開催日の申請（招待券の下） ---------- */

  const DAY = /^\d{4}-\d{2}-\d{2}$/;
  const dayOf = date => { const [y, m, d] = date.split("-").map(Number); return new Date(Date.UTC(y, m - 1, d)); };
  const dowOf = date => "日月火水木金土"[dayOf(date).getUTCDay()];
  const shortDay = date => `${Number(date.slice(5, 7))}/${Number(date.slice(8))}（${dowOf(date)}）`;
  const longDay = date => `${Number(date.slice(5, 7))}月${Number(date.slice(8))}日（${dowOf(date)}）`;
  /* 日本の今日から days 日あと */
  const dayFromNow = days => new Date(Date.now() + (9 + days * 24) * 3600000).toISOString().slice(0, 10);
  /* 月曜から始まる週ごとの番号 */
  const weekOf = date => Math.floor((dayOf(date).getTime() / 86400000 + 3) / 7);
  const webLink = url => (/^https:\/\//.test(url || "") ? String(url) : "");

  /* 申請を受け付けない期間 */
  let blocked = C.reserveBlocked || [];
  const takeBlocked = list => { if (Array.isArray(list)) blocked = list.filter(span => span && DAY.test(span.from) && DAY.test(span.to)); };
  const isBlocked = date => blocked.some(span => date >= span.from && date <= span.to);
  /* 日付の入力欄で選べる最初の日（明後日から。受け付けない期間なら、その明け） */
  function firstDay() {
    let days = 2;
    while (days < 90 && isBlocked(dayFromNow(days))) days++;
    return dayFromNow(days);
  }

  async function callReserve(query, body) {
    const request = new AbortController();
    const timeout = setTimeout(() => request.abort(), C.time.reserveWait);
    try {
      const response = await fetch(C.reserveUrl + query, Object.assign({ signal: request.signal }, body && {
        method: "POST",
        headers: { "Content-Type": "text/plain;charset=utf-8" },
        body: JSON.stringify(body)
      }));
      const data = await response.json();
      if (data) takeBlocked(data.blocked);
      if (!data || data.ok !== true) throw new Error(data && data.error === "blocked" ? "blocked" : "reserve");
      return data;
    } finally {
      clearTimeout(timeout);
    }
  }

  /* 候補日。形のおかしい日・過ぎた日・店の無い日は外す */
  async function loadDates() {
    const data = await callReserve("?action=dates");
    if (!Array.isArray(data.dates)) throw new Error("dates");
    const today = dayFromNow(0);
    const dates = data.dates
      .filter(item => item && DAY.test(item.date) && item.date >= today && !isBlocked(item.date))
      .map(item => ({ date: item.date, shops: (item.shops || []).filter(shop => shop && shop.key && shop.name) }))
      .filter(item => item.shops.length)
      .sort((a, b) => (a.date < b.date ? -1 : 1));
    return { dates, sure: data.seats === "live" };
  }

  function readApplied() {
    try {
      const saved = JSON.parse(kept(C.reserveKey));
      if (saved && DAY.test(saved.date) && saved.date >= dayFromNow(0)) return saved;
    } catch (e) { /* 読めないときは、まだ申請していない扱い */ }
    return null;
  }

  function applyForm(ctx, box) {
    const t = T.invite.apply;
    const body = $(".apply-body", box);
    let applied = readApplied();
    let offer = null;            // { dates, sure }
    let failed = false;          // 候補日が読めなかった（日付の入力欄を出す）
    let day = null, shop = null;
    let sending = false, missed = false;
    let refused = null;          // 受け口が、受け付けない期間として断った日

    const say = (text, cls) => `<p class="apply-say ${cls || ""}">${ph(text)}</p>`;
    const nowHTML = () => `<p class="apply-now"><b>${esc(t.applied)}</b><span class="ph">${esc(longDay(applied.date))}</span>${applied.shopName ? `<span class="ph">${esc(applied.shopName)}</span>` : ""}</p>`;
    const state = name => { box.dataset.state = name; };

    function drawDone(fresh) {
      state("done");
      const link = webLink(applied.url);
      body.innerHTML = `
        <div class="apply-done" role="status">
          ${nowHTML()}
          <span class="stamp rubber red apply-stamp${fresh ? " rv on" : ""}">${esc(t.stamp)}</span>
          ${say(t.done[0])}${say(t.done[1])}${link ? say(t.linkNote, "small") : ""}
        </div>
        ${link ? `<a class="apply-link" href="${esc(link)}" target="_blank" rel="noopener noreferrer">${esc(t.link)}</a>` : ""}
        <button type="button" class="apply-change" data-act="applyChange">${esc(t.change)}</button>`;
    }

    const sendHTML = () => `
      <p class="apply-miss" role="alert">${missed ? esc(t.sendFailed) : ""}</p>
      <button type="button" class="btn ink apply-send" data-act="applySend">${esc(missed ? t.retry : t.send)}</button>`;

    function draw() {
      const now = applied ? nowHTML() : "";
      if (failed) {
        state("free");
        body.innerHTML = `${now}${say(t.failed)}${say(t.lead, "lead")}
          <input class="apply-date" type="date" min="${firstDay()}" value="${day || ""}" aria-label="${esc(t.title)}">
          ${sendHTML()}${say(t.none, "small")}`;
        const input = $(".apply-date", body);
        ["input", "change"].forEach(type => input.addEventListener(type, () => {
          const away = DAY.test(input.value) && (isBlocked(input.value) || input.value === refused);
          day = DAY.test(input.value) && input.value >= input.min && !away ? input.value : null;
          $(".apply-miss", body).innerHTML = away ? ph(t.away) : "";
          if (away) keepInView($(".apply-send", body));
          paint();
        }));
      } else if (!offer) {
        state("loading");
        body.innerHTML = `${now}<div class="apply-wait" role="status">${say(t.loading)}<i aria-hidden="true"></i></div>`;
        return;
      } else if (!offer.dates.length) {
        state("none");
        body.innerHTML = now + say(t.none);
        return;
      } else {
        state("pick");
        const weeks = [];
        offer.dates.forEach(item => {
          const week = weekOf(item.date);
          if (!weeks.length || weeks[weeks.length - 1].week !== week) weeks.push({ week, items: [] });
          weeks[weeks.length - 1].items.push(item);
        });
        const sat = date => ({ 土: " sat", 日: " sun" }[dowOf(date)] || "");
        body.innerHTML = `${now}${say(t.lead, "lead")}${offer.sure ? say(t.note, "small") : ""}
          <div class="apply-days${offer.dates.length > 20 ? " long" : ""}">${weeks.map(week => `<div class="apply-week">${week.items.map(item =>
            `<button type="button" class="apply-day${sat(item.date)}" data-act="applyDay" data-date="${item.date}" aria-pressed="false">${esc(shortDay(item.date))}</button>`).join("")}</div>`).join("")}</div>
          <div class="apply-shops" hidden></div>
          ${sendHTML()}${say(t.none, "small")}`;
        drawShops();
      }
      paint();
    }

    function drawShops() {
      const list = $(".apply-shops", body);
      const item = offer && offer.dates.find(entry => entry.date === day);
      if (!list) return;
      list.hidden = !item;
      if (!item) return;
      /* 店が 1 つだけの日は、選ばせずに名前だけ出す */
      if (item.shops.length === 1) shop = item.shops[0];
      else if (shop) shop = item.shops.find(entry => entry.key === shop.key) || null;
      list.innerHTML = `<h3>${esc(t.shop)}</h3>` + (item.shops.length === 1
        ? `<p class="apply-shop only">${esc(item.shops[0].name)}</p>`
        : item.shops.map((entry, i) => `<button type="button" class="apply-shop" data-act="applyShop" data-at="${i}" aria-pressed="false">${esc(entry.name)}</button>`).join(""));
    }

    function paint() {
      $$(".apply-day", body).forEach(node => node.setAttribute("aria-pressed", String(node.dataset.date === day)));
      const item = offer && offer.dates.find(entry => entry.date === day);
      $$("button.apply-shop", body).forEach(node => node.setAttribute("aria-pressed", String(!!item && !!shop && item.shops[node.dataset.at].key === shop.key)));
      const send = $(".apply-send", body);
      if (!send) return;
      send.disabled = sending || !day || day === refused || (!failed && !shop);
      send.classList.toggle("sending", sending);
      $$("button.apply-day, button.apply-shop, .apply-date", body).forEach(node => { node.disabled = sending; });
    }

    /* 遅いときは先に日付の入力欄を出す。そのあと候補日が届いたら、まだ何も入れていないときだけ差し替える */
    let asked = 0;
    async function load() {
      const mine = ++asked;
      failed = false;
      offer = null;
      draw();
      const giveUp = () => {
        if (mine !== asked || !ctx.alive || box.dataset.state !== "loading") return;
        failed = true;
        draw();
      };
      const slow = setTimeout(giveUp, C.time.datesWait);
      try {
        const got = await loadDates();
        if (mine !== asked || !ctx.alive) return;
        const untouched = box.dataset.state === "free" && !day && !sending && doc.activeElement !== $(".apply-date", body);
        if (box.dataset.state !== "loading" && !untouched) return;
        failed = false;
        offer = got;
        draw();
      } catch (e) {
        giveUp();
      } finally {
        clearTimeout(slow);
      }
    }

    async function send() {
      if (sending || !day || day === refused || (!failed && !shop)) return;
      sending = true;
      missed = false;
      $(".apply-miss", body).textContent = "";
      paint();
      const free = failed;
      const next = { date: day, shop: free ? "" : shop.key, shopName: free ? "" : shop.name, url: free ? "" : webLink(shop.url) };
      try {
        await callReserve("", { type: "pick", date: next.date, shop: next.shop, shopName: next.shopName, free });
      } catch (e) {
        missed = true;
        if (e.message === "blocked") refused = next.date;
      }
      sending = false;
      if (!missed) {
        applied = next;
        keep(C.reserveKey, JSON.stringify(next));
      }
      if (!ctx.alive) return;
      if (missed) {
        const away = refused === next.date;
        $(".apply-miss", body).innerHTML = away ? ph(t.away) : esc(t.sendFailed);
        $(".apply-send", body).textContent = away ? t.send : t.retry;
        paint();
        keepInView($(".apply-send", body));
        return;
      }
      day = shop = null;
      drawDone(true);
      sfx("stamp", C.sound.softVolume);
      buzz(18);
      keepInView(box);
    }

    onAct(box, {
      applyDay(node) { if (sending) return; day = node.dataset.date; if (refused) $(".apply-miss", body).textContent = ""; drawShops(); paint(); keepInView($(".apply-send", body)); },
      applyShop(node) { if (sending) return; shop = offer.dates.find(entry => entry.date === day).shops[node.dataset.at]; paint(); },
      applySend: send,
      applyChange() { missed = false; day = shop = null; if (offer && offer.dates.length) draw(); else load(); keepInView(box); }
    });

    if (applied) drawDone(false);
    else load();
  }

  /* ---------- 始める ---------- */

  /* 招待券（裏面）が出ている状態にする。save が端末にも写しを残す */
  function openTicket() {
    session.flipped = true;
    session.scene = "invite";
    save();
  }

  /* URL の末尾が #ticket なら、招待券へ。印は使ったら外す（「最初から」のあとの再読み込みで、招待券に戻らないように） */
  function takeTicketHash() {
    if (location.hash !== C.ticketHash) return false;
    try { history.replaceState(null, "", location.pathname + location.search); } catch (e) { /* 外せなくても進める */ }
    openTicket();
    return true;
  }

  function startName() {
    if (takeTicketHash()) return "invite";
    let name = ORDER.includes(session.scene) ? session.scene : "cover";
    if (!DEBUG) return name;
    /* 確認用: ?debug=1&s=<画面名>。p1・p2 = ok / no（申立ての結果）、caught=1（小芝居のあと）、cams=1（増設のあと）、bet=<馬番>、flip=1（招待券） */
    const wanted = params.get("s");
    if (!wanted || !ORDER.includes(wanted)) return name;
    name = wanted;
    const at = ORDER.indexOf(name);
    const given = key => (params.get(key) === NO ? NO : params.get(key) === OK ? OK : null);
    session.plea1 = given("p1") || (at > ORDER.indexOf("plea1") ? session.plea1 || OK : null);
    session.plea2 = given("p2") || (at > ORDER.indexOf("plea2") ? session.plea2 || OK : null);
    session.caught = !!session.plea2 || params.get("caught") === "1";
    session.cams = at > ORDER.indexOf("plea2") || (!!session.plea2 && params.get("cams") === "1");
    const wantedHorse = horse(params.get("bet"));
    if (wantedHorse && !wantedHorse.scratched) session.bet = session.pick = wantedHorse.no;
    else if (at <= ORDER.indexOf("paper")) session.bet = null;
    else if (!horse(session.bet)) session.bet = session.pick = C.winner;
    session.flipped = name === "invite" && params.get("flip") === "1";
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
    })([T, C.horses, C.letter]);
    const text = Array.from(new Set(words.join("") + "0123456789.年月日時分秒番（）日月火水木金土")).join("");
    const families = ['"Dela Gothic One"', '900 1em "Zen Kaku Gothic New"', '700 1em "Zen Kaku Gothic New"', '800 1em "Shippori Mincho B1"', '"Yuji Syuku"', '"Zen Kurenaido"', '500 1em "Oswald"', '700 1em "Oswald"'];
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
      /* 開き直したとき。券を裏返したあとなら、鍵を開けると招待券（裏面）に戻る。それ以外は最初から */
      const old = readSaved("localStorage");
      session = old && old.flipped ? Object.assign(old, { scene: "invite" }) : newSession();
      save();
      mount("gate");
    }

    /* 開いたままの画面に #ticket の URL が届いたとき。鍵の前なら、鍵を開けたあとに startName が見る */
    window.addEventListener("hashchange", function move() {
      if (location.hash !== C.ticketHash || !gatePassed() || current.name === "gate") return;
      if (busy) { setTimeout(move, 300); return; }
      const there = current.name === "invite" && session.flipped;
      takeTicketHash();
      if (!there) go("invite", { kind: "black" });
    });

    const reveal = () => {
      if (stage.classList.contains("ready")) return;
      stage.classList.add("ready");
      startScene();
    };
    warmFonts().then(reveal);
    setTimeout(reveal, 1800);

    session.jobs.forEach(deliver);
    Object.keys(C.audio).forEach(name => { if (!/^bgm/.test(name)) fetchSound(name); });
    /* このあとの画面の絵を、先に読んでおく（無い絵があっても、そのまま進む） */
    setTimeout(() => {
      const list = Object.keys(C.media).map(key => C.media[key].src).concat(C.horses.map(h => h.img));
      list.forEach(src => { if (src && !/\.mp4$/.test(src)) probeImage(src); });
    }, 1200);
  }

  boot();
})();
