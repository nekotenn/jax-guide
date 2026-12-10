"use strict";

const DD = "https://ddragon.leagueoflegends.com/cdn";
const state = {
  role: localStorage.getItem("role") || "top",
  query: "",
  situation: null,
};
let riot, guide, matchups, lessons, videos, byId;

/* ---------- 小さな道具 ---------- */

const $ = (sel) => document.querySelector(sel);

function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else el.setAttribute(k, v);
  }
  for (const kid of kids.flat()) {
    if (kid == null || kid === false) continue;
    el.append(kid instanceof Node ? kid : document.createTextNode(String(kid)));
  }
  return el;
}

const champImg = (id) => `${DD}/${riot.version}/img/champion/${id}.png`;

// ひらがな → カタカナ、全角英数 → 半角、長音などのゆれを吸収
function norm(s) {
  return s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[ぁ-ゖ]/g, (c) => String.fromCharCode(c.charCodeAt(0) + 0x60))
    .replace(/[\s・＝=ー\-'.]/g, "");
}

function stripHtml(s) {
  const d = document.createElement("div");
  d.innerHTML = s.replace(/<br\s*\/?>/gi, "\n");
  return d.textContent;
}

/* ---------- よく当たる相手（スマホ内に保存） ---------- */

function history() {
  try { return JSON.parse(localStorage.getItem("hist-" + state.role)) || {}; }
  catch { return {}; }
}
function remember(id) {
  const hst = history();
  hst[id] = { n: (hst[id]?.n || 0) + 1, t: Date.now() };
  localStorage.setItem("hist-" + state.role, JSON.stringify(hst));
}

/* ---------- 画面：相手を選ぶ ---------- */

// 対面カードに出る項目（README の書き方と同じ並び）。一覧の「5/11」はこの数で数える
const FIELDS = ["plan", "avoid", "windows", "early", "lv6", "runes", "start", "skills", "build", "notes", "video"];

function filled(id) {
  const m = matchups[state.role]?.[id];
  if (!m) return 0;
  return FIELDS.filter((k) => String(m[k] ?? "").trim()).length;
}

// 対策がどれだけ書いてあるかを小さく出す。0 なら何も出さない
function fillMark(id) {
  const n = filled(id);
  if (!n) return null;
  const cls = n >= 8 ? "fill full" : n >= 4 ? "fill mid" : "fill low";
  return h("i", { class: cls, title: `対策 ${n}/${FIELDS.length} 項目` }, `${n}/${FIELDS.length}`);
}

function champButton(c) {
  return h("button", { class: "champ", onclick: () => { location.hash = "#/vs/" + c.id; } },
    h("img", { src: champImg(c.id), alt: "", loading: "lazy", width: 56, height: 56 }),
    h("span", {}, c.name),
    fillMark(c.id),
  );
}

function renderPick() {
  const view = $("#view");
  view.replaceChildren();

  const input = h("input", {
    class: "search", type: "search", placeholder: "相手の名前（ひらがなOK）",
    autocomplete: "off", enterkeyhint: "go", value: state.query,
  });
  const results = h("div");
  view.append(input, results);

  const draw = () => {
    results.replaceChildren();
    const q = norm(state.query);
    if (q) {
      const hits = riot.champions.filter((c) => norm(c.name).includes(q) || norm(c.en).includes(q));
      // 名前の先頭が一致するものを先に
      hits.sort((a, b) => (norm(a.name).startsWith(q) ? 0 : 1) - (norm(b.name).startsWith(q) ? 0 : 1));
      results.append(h("div", { class: "grid" }, hits.slice(0, 30).map((c) => champButton(c))));
      if (!hits.length) results.append(h("p", { class: "note" }, "見つかりません"));
      return;
    }
    const hst = history();
    const recent = Object.entries(hst).sort((a, b) => b[1].n - a[1].n || b[1].t - a[1].t)
      .map(([id]) => byId[id]).filter(Boolean).slice(0, 8);
    if (recent.length) {
      results.append(h("h2", {}, "よく当たる相手"),
        h("div", { class: "grid" }, recent.map((c) => champButton(c))));
    }
    const common = guide.common[state.role].map((id) => byId[id]).filter(Boolean);
    results.append(h("h2", {}, state.role === "top" ? "トップによく来る相手" : "よく見るジャングラー"),
      h("div", { class: "grid" }, common.map((c) => champButton(c))));
  };

  input.addEventListener("input", () => { state.query = input.value; draw(); });
  input.addEventListener("keydown", (e) => {
    if (e.key === "Enter") {
      const first = results.querySelector(".champ");
      if (first) first.click();
    }
  });
  draw();
}

/* ---------- 画面：対面カード ---------- */

function row(label, value) {
  return h("div", { class: "row" },
    h("div", { class: "k" }, label),
    value ? h("div", { class: "tip" }, value) : h("div", { class: "empty" }, "まだ"));
}

// 難しさ（1〜10）を、色と短い言葉にする。入っていなければ「まだ」と薄く出す
function diffLevel(n) {
  const v = Number(n);
  if (!v || v < 1) return { cls: "d-none", word: "まだ", num: "" };
  if (v <= 3) return { cls: "d-easy", word: "楽", num: `${v}/10` };
  if (v <= 6) return { cls: "d-mid", word: "ふつう", num: `${v}/10` };
  if (v <= 8) return { cls: "d-hard", word: "きつい", num: `${v}/10` };
  return { cls: "d-max", word: "かなりきつい", num: `${v}/10` };
}

function diffBadge(n) {
  const d = diffLevel(n);
  return h("div", { class: `diff ${d.cls}` },
    h("div", { class: "word" }, d.word),
    d.num ? h("div", { class: "num" }, d.num) : null);
}

function renderVs(id) {
  const c = byId[id];
  if (!c) { location.hash = "#/pick"; return; }
  remember(id);
  state.query = "";
  const m = matchups[state.role]?.[id];
  const view = $("#view");
  const header = [
    h("button", { class: "back", onclick: () => { location.hash = "#/pick"; } }, "← 相手を選び直す"),
    h("div", { class: "card vs" },
      h("img", { src: champImg(c.id), alt: "" }),
      h("div", {},
        h("div", { class: "name" }, c.name),
        h("div", { class: "tags" }, state.role === "top" ? "トップの対面" : "相手のジャングラー")),
      h("div", { style: "margin-left:auto;text-align:right" },
        h("div", { class: "note" }, "難しさ"),
        diffBadge(m?.difficulty))),
  ];

  // 対策がまだ無い相手：空欄を並べず、タイプ別の目安を先に出す
  if (!m) {
    const tips = c.tags.map((t) => guide.typeTips[t]).filter(Boolean);
    view.replaceChildren(...header,
      h("h2", {}, "この相手の対策はまだ入っていません。タイプ別の目安："),
      h("div", { class: "card" }, h("ul", { class: "choices" }, tips.map((t) => h("li", {}, t)))));
    scrollTo(0, 0);
    return;
  }

  // 入っている項目だけ出す（空欄の「未入力」を並べない）
  const block = (pairs) => {
    const rows = pairs.filter(([, v]) => v).map(([k, v]) => row(k, v));
    return rows.length ? h("div", { class: "card" }, rows) : null;
  };
  view.replaceChildren(...header, ...[
    block([["ひとことで", m.plan], ["避けるスキル", m.avoid], ["戦うチャンス", m.windows],
      ["Lv1〜3", m.early], ["Lv6以降", m.lv6]]),
    block([["ルーン", m.runes], ["最初の買い物", m.start], ["スキル順", m.skills], ["ビルド", m.build]]),
    block([["メモ", m.notes]]),
    m.video ? h("div", { class: "card" }, h("a", { href: m.video, target: "_blank", rel: "noopener" },
      "▶ " + (m.videoLabel || "解説動画を開く"))) : null,
  ].filter(Boolean));
  scrollTo(0, 0);
}

/* ---------- 画面：試合中 ---------- */

function renderGame() {
  const list = guide.situations[state.role];
  const view = $("#view");
  view.replaceChildren();
  if (!list.length) {
    view.append(h("div", { class: "card" }, h("p", { class: "note" }, "ジャングルの試合中の判断は、情報が届いたら追加します。")));
    return;
  }
  const out = h("div");
  const buttons = list.map((s) => h("button", {
    class: state.situation === s.id ? "on" : "",
    onclick: () => { state.situation = s.id; renderGame(); },
  }, s.label));
  view.append(h("h2", {}, "今の状況は？"), h("div", { class: "sit" }, buttons), out);

  const cur = list.find((s) => s.id === state.situation);
  if (cur) {
    out.append(h("h2", {}, "考えること（どれを選ぶかは自分で）"),
      h("div", { class: "card" }, h("ul", { class: "choices" }, cur.choices.map((t) => h("li", {}, t)))));
  }
  if (state.role === "jungle" && guide.jungleNote) {
    out.append(h("p", { class: "note" }, guide.jungleNote));
    return;
  }
  out.append(h("p", { class: "note" }, guide.credit.text, " ",
    ...guide.credit.links.flatMap((l) => [h("a", { href: l.url, target: "_blank", rel: "noopener" }, l.label), " "])));
}

/* ---------- 画面：学ぶ（操作カード／動画） ---------- */

const learn = { mode: "cards", deck: 0, card: 0 };

function renderLearn() {
  const view = $("#view");
  const pick = (mode, deck) => () => { learn.mode = mode; learn.deck = deck; learn.card = 0; renderLearn(); };
  view.replaceChildren(
    h("div", { class: "seg" },
      ...lessons.decks.map((d, i) => h("button", {
        class: learn.mode === "cards" && learn.deck === i ? "on" : "", onclick: pick("cards", i),
      }, d.short || d.title)),
      h("button", { class: learn.mode === "video" ? "on" : "", onclick: pick("video", learn.deck) }, "動画")),
  );
  if (learn.mode === "cards") renderCards(view);
  else renderVideo(view);
}

function doneSet() {
  try { return new Set(JSON.parse(localStorage.getItem("lessons-done")) || []); }
  catch { return new Set(); }
}

function renderCards(view) {
  const deck = lessons.decks[learn.deck];
  const n = deck.cards.length;
  learn.card = Math.max(0, Math.min(n - 1, learn.card));
  const c = deck.cards[learn.card];
  const key = `${deck.id}:${learn.card}`;
  const done = doneSet();
  const go = (d) => { learn.card += d; renderLearn(); };

  const card = h("div", { class: "lesson" },
    h("div", { class: "keys" }, c.keys.map((k) => k === "+" || k === "→" ? h("span", { class: "plus" }, k) : h("kbd", {}, k))),
    h("div", { class: "ltitle" }, c.title),
    h("p", { class: "what" }, c.what),
    h("div", { class: "why" }, h("b", {}, "なぜ？ "), c.why),
    h("div", { class: "try" }, h("b", {}, "やってみる "), c.try),
  );

  // 左右スワイプでめくる
  let x0 = null;
  card.addEventListener("touchstart", (e) => { x0 = e.touches[0].clientX; }, { passive: true });
  card.addEventListener("touchend", (e) => {
    if (x0 == null) return;
    const dx = e.changedTouches[0].clientX - x0;
    x0 = null;
    if (dx < -50 && learn.card < n - 1) go(1);
    if (dx > 50 && learn.card > 0) go(-1);
  });

  view.append(card,
    h("div", { class: "dots" }, deck.cards.map((_, i) => h("i", {
      class: (i === learn.card ? "cur " : "") + (done.has(`${deck.id}:${i}`) ? "done" : ""),
    }))),
    h("div", { class: "pager" },
      h("button", { disabled: learn.card === 0 ? "" : null, onclick: () => go(-1) }, "←"),
      h("button", {
        class: done.has(key) ? "ok on" : "ok",
        onclick: () => {
          done.has(key) ? done.delete(key) : done.add(key);
          localStorage.setItem("lessons-done", JSON.stringify([...done]));
          if (done.has(key) && learn.card < n - 1) go(1); else renderLearn();
        },
      }, done.has(key) ? "できた ✓" : "できた"),
      h("button", { disabled: learn.card === n - 1 ? "" : null, onclick: () => go(1) }, "→")),
  );
}

/* 動画：わからなかった場所を時間つきで貯めて、あとで一緒に見る */

let ytReady = null;
function loadYouTube() {
  if (!ytReady) {
    ytReady = new Promise((res) => {
      window.onYouTubeIframeAPIReady = res;
      document.head.append(h("script", { src: "https://www.youtube.com/iframe_api" }));
    });
  }
  return ytReady;
}

const fmt = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;

function questions() {
  try { return JSON.parse(localStorage.getItem("video-q")) || []; }
  catch { return []; }
}

function renderVideo(view) {
  const v = videos.videos[0];
  const box = h("div", { class: "player" }, h("div", { id: "yt" }));
  const list = h("div");
  let player = null;

  const drawList = () => {
    list.replaceChildren();
    if (v.points.length) {
      list.append(h("h2", {}, "見るところ"),
        h("div", { class: "card" }, h("ul", { class: "choices" }, v.points.map((p) =>
          h("li", { onclick: () => player?.seekTo(p.t, true) }, h("b", {}, fmt(p.t) + " "), p.text, p.why ? h("div", { class: "note" }, "なぜ？ " + p.why) : null)))));
    }
    const qs = questions().filter((q) => q.v === v.id);
    list.append(h("h2", {}, `わからなかった場所（${qs.length}）`));
    if (!qs.length) {
      list.append(h("p", { class: "note" }, "動画を見ていて「なんで？」と思ったら、上のボタンを押す。時間が残るので、あとで兄ちゃんと一緒にそこだけ見られる。"));
    } else {
      list.append(h("div", { class: "card" }, h("ul", { class: "choices" }, qs.map((q) =>
        h("li", { class: "q" },
          h("button", { class: "linkish", onclick: () => player?.seekTo(Math.max(0, q.t - 5), true) }, "▶ " + fmt(q.t)),
          h("button", { class: "linkish del", onclick: () => {
            localStorage.setItem("video-q", JSON.stringify(questions().filter((x) => !(x.v === q.v && x.t === q.t))));
            drawList();
          } }, "消す"))))));
    }
  };

  const ask = h("button", { class: "ask", onclick: () => {
    if (!player?.getCurrentTime) return;
    const t = Math.floor(player.getCurrentTime());
    const qs = questions();
    if (!qs.some((q) => q.v === v.id && q.t === t)) qs.push({ v: v.id, t });
    qs.sort((a, b) => a.t - b.t);
    localStorage.setItem("video-q", JSON.stringify(qs));
    drawList();
  } }, "？ ここがわからない");

  view.append(h("div", { class: "vtitle" }, v.title),
    v.note ? h("p", { class: "note" }, v.note) : null, box, ask, list);
  drawList();
  loadYouTube().then(() => {
    if (!document.getElementById("yt")) return;
    player = new YT.Player("yt", { videoId: v.id, playerVars: { playsinline: 1, rel: 0 } });
  });
}

/* ---------- 画面：ジャックス ---------- */

function icon(name) {
  const it = riot.icons[name];
  if (!it) return h("span", { class: "icon" }, name);
  return h("span", { class: "icon" }, h("img", { src: `${DD}/${it.img}`, alt: "" }), h("span", {}, it.name));
}

function renderJax() {
  const view = $("#view");
  const b = guide.build;
  view.replaceChildren(h("h2", {}, "ルーンとビルド（迷ったらこれ）"));
  for (const s of b.sections) {
    view.append(h("div", { class: "card build" },
      h("div", { class: "btitle" }, s.title),
      s.items ? h("div", { class: "icons" }, s.items.map(icon)) : null,
      s.note ? h("p", { class: "note" }, s.note) : null,
      ...(s.options || []).map((o) => h("div", { class: "opt" },
        h("div", { class: "icons" }, o.items.map(icon)),
        h("div", { class: "when" }, o.when)))));
  }
  view.append(h("p", { class: "note" }, b.credit, " ",
    h("a", { href: b.url, target: "_blank", rel: "noopener" }, "動画")));
  view.append(h("h2", {}, `ジャックスのスキル（パッチ ${riot.version}）`));
  for (const s of riot.jax.spells) {
    const meta = [s.key, s.cooldown && `CD ${s.cooldown}秒`, s.cost && s.cost !== "0" && `マナ ${s.cost}`]
      .filter(Boolean).join("　");
    view.append(h("div", { class: "card spell" },
      h("img", { src: `${DD}/${riot.version}/img/${s.image}`, alt: "" }),
      h("div", {}, h("b", {}, s.name), h("div", { class: "meta" }, meta), h("p", {}, stripHtml(s.text)))));
  }
}

/* ---------- 切り替え ---------- */

function route() {
  const [, page, arg] = location.hash.split("/");
  const tab = page === "vs" ? "pick" : (page || "pick");
  document.querySelectorAll(".tabs a").forEach((a) => a.classList.toggle("on", a.dataset.tab === tab));
  if (page === "vs") renderVs(arg);
  else if (page === "game") renderGame();
  else if (page === "jax") renderJax();
  else if (page === "learn") renderLearn();
  else renderPick();
}

function setRole(role) {
  state.role = role;
  state.situation = null;
  localStorage.setItem("role", role);
  document.querySelectorAll(".role button").forEach((b) => b.classList.toggle("on", b.dataset.role === role));
  route();
}

async function start() {
  const load = (p) => fetch(p).then((r) => r.json());
  [riot, guide, matchups, lessons, videos] = await Promise.all(
    ["riot", "guide", "matchups", "lessons", "videos"].map((n) => load(`data/${n}.json`)));
  byId = Object.fromEntries(riot.champions.map((c) => [c.id, c]));
  document.querySelectorAll(".role button").forEach((b) => b.addEventListener("click", () => setRole(b.dataset.role)));
  addEventListener("hashchange", route);
  setRole(state.role);
  if ("serviceWorker" in navigator) {
    // 新しい版が入ったら一度だけ読み直す
    const had = Boolean(navigator.serviceWorker.controller);
    navigator.serviceWorker.addEventListener("controllerchange", () => { if (had) location.reload(); });
    navigator.serviceWorker.register("sw.js");
  }
}

start();
