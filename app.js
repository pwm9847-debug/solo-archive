(function () {
  var S = window.SITE, M = window.MATERIALS, STAGES = window.STAGES;
  // 자료가 하나도 없는 분류는 숨겨요
  var CATS = window.CATS.filter(function (c) { return M.some(function (m) { return m.cat === c.key; }); });
  var $ = function (id) { return document.getElementById(id); };
  var state = { cat: "전체", stage: "전체", q: "" };
  var current = null;
  var DBX = window.DB || { ready: false, user: null };
  var mine = { answers: {}, saved: {}, got: {}, votes: {} };
  var counts = {};

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  function store(key, val) {
    try { if (val === undefined) return JSON.parse(localStorage.getItem(key)); localStorage.setItem(key, JSON.stringify(val)); } catch (e) { return null; }
  }
  function byId(id) { return M.filter(function (m) { return m.id === id; })[0]; }
  function sorted() { return M.slice().sort(function (a, b) { return a.date < b.date ? 1 : -1; }); }

  /* --- 기본 문구 --- */
  document.title = S.name + " (" + S.author + ")";
  $("logo").textContent = S.name;
  $("footName").textContent = "© " + S.name + " · " + S.author;
  $("heroEyebrow").textContent = "ARCHIVE NO. " + String(M.length).padStart(3, "0") + " · 마지막 등재 " + sorted()[0].date;
  $("statCount").textContent = M.length;
  $("statCats").textContent = CATS.length;
  $("statLast").textContent = sorted()[0].date.slice(5);
  $("newsBtn").href = S.newsletterUrl || "#";
  $("reqBtn").href = S.requestFormUrl || "#";
  function say(m) { if (window.toast) window.toast(m); }
  if (!S.newsletterUrl) $("newsBtn").addEventListener("click", function (e) { e.preventDefault(); say("구독 페이지는 곧 열려요. 조금만 기다려 주세요."); });
  if (!S.requestFormUrl) $("reqBtn").addEventListener("click", function (e) { e.preventDefault(); say("요청 폼은 곧 열려요. 조금만 기다려 주세요."); });

  /* --- 칩 만들기 --- */
  function chips(box, items, active, onPick) {
    box.innerHTML = "";
    items.forEach(function (label) {
      var b = el("button", "chip" + (label === active ? " on" : ""), label);
      b.type = "button";
      b.addEventListener("click", function () { onPick(label); });
      box.appendChild(b);
    });
  }

  /* --- 전체 자료 --- */
  function renderGrid() {
    chips($("catChips"), ["전체"].concat(CATS.map(function (c) { return c.key; })), state.cat, function (v) { state.cat = v; renderGrid(); });
    var list = sorted().filter(function (m) {
      if (state.cat !== "전체" && m.cat !== state.cat) return false;
      if (state.stage !== "전체" && m.stages.indexOf(state.stage) < 0) return false;
      if (state.q) {
        var hay = (m.title + m.desc + m.cat + m.format).toLowerCase();
        if (hay.indexOf(state.q.toLowerCase()) < 0) return false;
      }
      return true;
    });
    var g = $("grid");
    g.innerHTML = "";
    list.forEach(function (m, i) { var c = card(m); c.style.setProperty("--d", (i * 0.05) + "s"); g.appendChild(c); });
    $("empty").hidden = list.length > 0;
  }
  function card(m) {
    var c = el("button", "card");
    c.type = "button";
    var top = el("div", "card-top");
    top.appendChild(el("span", "tag", m.cat));
    top.appendChild(el("span", "badge" + (m.access === "gate" ? " gate" : ""), m.access === "gate" ? "답변 후 받기" : "바로 받기"));
    c.appendChild(top);
    var h = el("h3"); h.appendChild(el("span", "", m.title));
    c.appendChild(h);
    c.appendChild(el("p", "", m.desc));
    var f = el("div", "card-foot");
    f.appendChild(el("span", "mono", m.id + " · " + m.date));
    f.appendChild(el("span", "", m.format + " " + m.pages + (counts[m.id] ? " · 받아감 " + counts[m.id] : "") + " · 개정 " + m.rev));
    c.appendChild(f);
    c.addEventListener("click", function () { openDrawer(m.id); });
    return c;
  }

  $("stageSel").innerHTML = "";
  ["전체"].concat(STAGES).forEach(function (s) {
    var o = el("option", "", s === "전체" ? "단계 전체" : s); o.value = s; $("stageSel").appendChild(o);
  });
  $("stageSel").addEventListener("change", function (e) { state.stage = e.target.value; renderGrid(); });
  $("q").addEventListener("input", function (e) {
    state.q = e.target.value.trim();
    renderGrid();
    if (state.q) $("materials").scrollIntoView({ behavior: "smooth", block: "start" });
  });

  /* --- 처음이라면 --- */
  var pl = $("picks-list");
  M.filter(function (m) { return m.pick; }).forEach(function (m) {
    var li = el("li");
    li.appendChild(el("b", "", m.title));
    li.appendChild(el("small", "", m.cat));
    li.addEventListener("click", function () { openDrawer(m.id); });
    pl.appendChild(li);
  });
  var N = window.NOTE;
  if (N) {
    $("noteMeta").textContent = "운영자 한마디 · " + N.date;
    $("noteTitle").textContent = N.title;
    N.body.forEach(function (t) { $("noteBody").appendChild(el("p", "", t)); });
    $("noteSign").textContent = S.author;
  } else {
    document.querySelector(".op-note").hidden = true;
  }

  /* --- 자료 찾기 --- */
  var f = { stage: null, scene: null };
  function renderFinder() {
    chips($("fStage"), STAGES, f.stage, function (v) { f.stage = v; renderFinder(); });
    chips($("fScene"), CATS.map(function (c) { return c.scene; }), f.scene, function (v) { f.scene = v; renderFinder(); });
    var out = $("fOut");
    if (!f.stage || !f.scene) { out.className = "finder-out"; out.textContent = "단계랑 장면을 고르면 여기에 자료가 떠요."; return; }
    var cat = CATS.filter(function (c) { return c.scene === f.scene; })[0].key;
    var hits = sorted().filter(function (m) { return m.cat === cat && m.stages.indexOf(f.stage) >= 0; });
    out.className = "finder-out has";
    out.innerHTML = "";
    if (!hits.length) { out.textContent = "딱 맞는 자료가 아직 없어요. 요청함에 남겨 주세요."; return; }
    hits.forEach(function (m) {
      var a = el("a");
      a.appendChild(el("span", "", m.title));
      a.appendChild(el("small", "", m.format + " " + m.pages));
      a.addEventListener("click", function () { openDrawer(m.id); });
      out.appendChild(a);
    });
  }

  /* --- 요청함 --- */
  var voted = store("voted") || {};   // 로그인 기능이 꺼져 있을 때만 브라우저에 저장해요
  var reqCounts = {};                 // 로그인한 방문자들이 실제로 누른 공감 수
  function myVote(k) { return DBX.ready ? !!mine.votes[k] : !!voted[k]; }
  function renderReq() {
    var ul = $("reqList"); ul.innerHTML = "";
    window.REQUESTS.map(function (r, i) { return { r: r, i: i, n: reqCounts[r.key] || 0 }; })
      .sort(function (a, b) { return b.n - a.n || a.i - b.i; })
      .forEach(function (x) {
        var r = x.r, li = el("li");
        li.appendChild(el("span", "t", r.title));
        var on = myVote(r.key);
        var n = x.n + (!DBX.ready && on ? 1 : 0);
        var b = el("button", "vote" + (on ? " on" : ""), n ? "공감 " + n : "공감");
        b.type = "button";
        b.addEventListener("click", function () {
          if (!DBX.ready) { voted[r.key] = !voted[r.key]; store("voted", voted); renderReq(); return; }
          if (!DBX.user) { DBX.openAuth("login"); say("공감은 로그인하면 누를 수 있어요."); return; }
          var now = !mine.votes[r.key];
          if (now) mine.votes[r.key] = true; else delete mine.votes[r.key];
          reqCounts[r.key] = Math.max(0, (reqCounts[r.key] || 0) + (now ? 1 : -1));
          renderReq();
          DBX.setVote(r.key, now).catch(function () { say("공감을 저장하지 못했어요. 다시 눌러 주세요."); });
        });
        li.appendChild(b);
        ul.appendChild(li);
      });
    var nx = window.NEXT;
    $("next").hidden = !nx;
    $("next").innerHTML = "";
    if (nx) {
      $("next").appendChild(el("span", "mono", "다음에 올라올 자료" + (nx.tag ? " · " + nx.tag : "")));
      $("next").appendChild(el("h3", "", nx.title));
      if (nx.desc) $("next").appendChild(el("p", "", nx.desc));
      if (nx.when) $("next").appendChild(el("p", "mono", nx.when));
    }
  }

  /* --- 상세 드로어 --- */
  function openDrawer(id) {
    var m = byId(id); if (!m) return;
    current = m;
    $("dMeta").textContent = m.id + " · " + m.date + " · " + m.cat;
    $("dTitle").textContent = m.title;
    $("dDesc").textContent = m.desc;
    var info = $("dInfo"); info.innerHTML = "";
    [["형식", m.format + " " + m.pages], ["대상", m.stages.join(" · ")], ["개정", m.rev + "회"]].forEach(function (r) {
      info.appendChild(el("dt", "", r[0])); info.appendChild(el("dd", "", r[1]));
    });
    var answered = (store("answers") || {})[m.id] || (DBX.user && mine.answers[m.id]);
    var needLogin = !!(S.requireLogin && DBX.ready && m.access === "gate" && !DBX.user);
    $("needLogin").hidden = !needLogin;
    $("gate").hidden = !(m.access === "gate" && !answered && !needLogin);
    $("getBox").hidden = !((m.access === "free" || answered) && !needLogin);
    if (!$("getBox").hidden) setGet(m);
    var sb = $("saveBtn");
    sb.hidden = !DBX.ready;
    sb.textContent = DBX.user && mine.saved[m.id] ? "담음 ✓" : "담기";
    sb.classList.toggle("on", !!(DBX.user && mine.saved[m.id]));
    $("ans").value = "";
    $("drawer").hidden = false;
    document.body.style.overflow = "hidden";
  }
  function setGet(m) {
    var btn = $("getBtn");
    if (m.file) { btn.href = m.file; btn.setAttribute("download", S.name + " - " + m.title + ".pdf"); btn.removeAttribute("aria-disabled"); $("getNote").textContent = "가정이나 내 사업에서 쓰는 용도로 마음껏 쓰세요. 재배포만 말아 주세요."; }
    else { btn.href = "#"; btn.setAttribute("aria-disabled", "true"); $("getNote").textContent = "파일이 아직 연결되지 않았어요. data.js의 file 칸에 경로를 넣어 주세요."; }
  }
  $("getBtn").addEventListener("click", function (e) { if (this.getAttribute("aria-disabled") === "true") e.preventDefault(); });
  function closeDrawer() { $("drawer").hidden = true; document.body.style.overflow = ""; }
  document.querySelectorAll("[data-close]").forEach(function (n) { n.addEventListener("click", closeDrawer); });
  document.addEventListener("keydown", function (e) {
    if (e.key === "Escape") closeDrawer();
    if (e.key === "/" && document.activeElement.tagName !== "INPUT" && document.activeElement.tagName !== "TEXTAREA") { e.preventDefault(); $("q").focus(); }
  });

  $("gate").addEventListener("submit", function (e) {
    e.preventDefault();
    var text = $("ans").value.trim();
    if (text.length < 2) { $("ans").focus(); return; }
    var all = store("answers") || {};
    all[current.id] = text;
    store("answers", all);
    if (S.answerEndpoint) {
      try { fetch(S.answerEndpoint, { method: "POST", mode: "no-cors", body: new URLSearchParams({ material: current.id, answer: text }) }); } catch (err) {}
    }
    if (DBX.user) {
      mine.answers[current.id] = text;
      DBX.saveAnswer(current.id, text).catch(function () { say("답은 받았는데 저장하지 못했어요. 다시 시도해 주세요."); });
    }
    $("gate").hidden = true;
    $("getBox").hidden = false;
    setGet(current);
    say("남겨 주셔서 고마워요. 이제 받으실 수 있어요.");
  });
  $("getBtn").addEventListener("click", function () {
    if (this.getAttribute("aria-disabled") === "true") return;
    say("다운로드를 시작했어요.");
    if (DBX.user && current) { mine.got[current.id] = true; DBX.logDownload(current.id); }
  });
  $("saveBtn").addEventListener("click", function () {
    if (!DBX.user) { DBX.openAuth("join"); return; }
    var id = current.id, on = !mine.saved[id];
    if (on) mine.saved[id] = true; else delete mine.saved[id];
    this.textContent = on ? "담음 ✓" : "담기"; this.classList.toggle("on", on);
    DBX.setSaved(id, on).catch(function () { say("저장하지 못했어요. 다시 시도해 주세요."); });
  });

  renderGrid(); renderFinder(); renderReq();

  window.APP = { openDrawer: openDrawer };
  if (DBX.ready) {
    DBX.counts().then(function (c) { counts = c; renderGrid(); }).catch(function () {});
    DBX.requestCounts().then(function (c) { reqCounts = c; renderReq(); }).catch(function () {});
    DBX.onChange(function () {
      var keep = $("ans").value;
      var load = DBX.user ? DBX.myData() : Promise.resolve({ answers: {}, saved: {}, got: {}, votes: {} });
      load.then(function (d) {
        mine = d;
        renderReq();
        if (!$("drawer").hidden && current) { openDrawer(current.id); $("ans").value = keep; }
      }).catch(function () {});
    });
  }
})();
