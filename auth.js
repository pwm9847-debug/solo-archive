/* 가입·로그인·내 서랍 (Supabase). data.js의 supabaseUrl / supabaseKey가 비어 있으면 아무것도 보이지 않아요. */
(function () {
  var S = window.SITE, doc = document;
  var DB = window.DB = { ready: false, user: null };
  var subs = [];
  DB.onChange = function (f) { subs.push(f); };
  function emit() { subs.forEach(function (f) { try { f(DB.user); } catch (e) {} }); }

  if (!S.supabaseUrl || !S.supabaseKey || !window.supabase || !window.supabase.createClient) return;
  var sb = window.supabase.createClient(S.supabaseUrl, S.supabaseKey);
  DB.ready = true;

  function $(id) { return doc.getElementById(id); }
  function el(tag, cls, text) { var e = doc.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
  function say(m) { if (window.toast) window.toast(m); }
  function setUser(u) {
    DB.user = u ? {
      id: u.id, email: u.email,
      name: (function () {
        var m = u.user_metadata || {};
        return m.name || m.full_name || m.nickname || m.preferred_username || (u.email || "").split("@")[0] || "회원";
      })(),
      since: (u.created_at || "").slice(0, 10).replace(/-/g, ".")
    } : null;
  }
  function friendly(e) {
    var m = ((e && e.message) || "").toLowerCase();
    if (m.indexOf("invalid login") >= 0) return "이메일이나 비밀번호가 맞지 않아요.";
    if (m.indexOf("already registered") >= 0 || m.indexOf("already been registered") >= 0) return "이미 가입된 이메일이에요. 로그인해 주세요.";
    if (m.indexOf("email not confirmed") >= 0) return "메일함에서 확인 메일의 링크를 먼저 눌러 주세요.";
    if (m.indexOf("password") >= 0 && m.indexOf("least") >= 0) return "비밀번호는 8자 이상으로 해 주세요.";
    if (m.indexOf("rate limit") >= 0 || m.indexOf("too many") >= 0) return "요청이 너무 많아요. 잠시 뒤에 다시 해 주세요.";
    if (m.indexOf("valid email") >= 0 || m.indexOf("invalid email") >= 0) return "이메일 형식을 확인해 주세요.";
    return "잠시 문제가 생겼어요. 조금 뒤에 다시 해 주세요.";
  }

  /* --- 데이터 --- */
  DB.signUp = function (name, email, pw, marketing) {
    return sb.auth.signUp({
      email: email, password: pw,
      options: { data: { name: name, consent_at: new Date().toISOString(), marketing: !!marketing }, emailRedirectTo: location.origin + location.pathname }
    }).then(function (r) {
      if (r.error) throw r.error;
      if (r.data.user && r.data.user.identities && r.data.user.identities.length === 0) throw { message: "already registered" };
      return { confirm: !r.data.session };
    });
  };
  DB.signIn = function (email, pw) { return sb.auth.signInWithPassword({ email: email, password: pw }).then(function (r) { if (r.error) throw r.error; }); };
  DB.signOut = function () { return sb.auth.signOut(); };
  DB.oauth = function (provider) {
    return sb.auth.signInWithOAuth({ provider: provider, options: { redirectTo: location.origin + location.pathname } })
      .then(function (r) { if (r.error) throw r.error; });
  };
  DB.forgot = function (email) { return sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname }).then(function (r) { if (r.error) throw r.error; }); };
  DB.newPassword = function (pw) { return sb.auth.updateUser({ password: pw }).then(function (r) { if (r.error) throw r.error; }); };
  DB.myData = function () {
    return Promise.all([
      sb.from("answers").select("material_id,answer"),
      sb.from("saved").select("material_id"),
      sb.from("downloads").select("material_id"),
      sb.from("request_votes").select("request_key")
    ]).then(function (rs) {
      var d = { answers: {}, saved: {}, got: {}, votes: {} };
      (rs[0].data || []).forEach(function (x) { d.answers[x.material_id] = x.answer; });
      (rs[1].data || []).forEach(function (x) { d.saved[x.material_id] = true; });
      (rs[2].data || []).forEach(function (x) { d.got[x.material_id] = true; });
      (rs[3].data || []).forEach(function (x) { d.votes[x.request_key] = true; });
      return d;
    });
  };
  DB.requestCounts = function () {
    return sb.rpc("request_vote_counts").then(function (r) {
      var o = {}; (r.data || []).forEach(function (x) { o[x.request_key] = Number(x.n); }); return o;
    });
  };
  DB.setVote = function (key, on) {
    var q = on
      ? sb.from("request_votes").upsert({ user_id: DB.user.id, request_key: key }, { onConflict: "user_id,request_key", ignoreDuplicates: true })
      : sb.from("request_votes").delete().eq("user_id", DB.user.id).eq("request_key", key);
    return q.then(function (r) { if (r.error) throw r.error; });
  };
  DB.getMarketing = function () {
    return sb.from("profiles").select("marketing").eq("id", DB.user.id).maybeSingle().then(function (r) { return !!(r.data && r.data.marketing); });
  };
  DB.setMarketing = function (on) {
    return sb.from("profiles").update({ marketing: !!on }).eq("id", DB.user.id).select("marketing").then(function (r) {
      if (r.error || !r.data || !r.data.length) throw (r.error || { message: "no row" });
    });
  };
  DB.saveAnswer = function (id, text) {
    return sb.from("answers").upsert({ user_id: DB.user.id, material_id: id, answer: text }, { onConflict: "user_id,material_id" }).then(function (r) { if (r.error) throw r.error; });
  };
  DB.setSaved = function (id, on) {
    var q = on
      ? sb.from("saved").upsert({ user_id: DB.user.id, material_id: id }, { onConflict: "user_id,material_id", ignoreDuplicates: true })
      : sb.from("saved").delete().eq("user_id", DB.user.id).eq("material_id", id);
    return q.then(function (r) { if (r.error) throw r.error; });
  };
  DB.logDownload = function (id) {
    return sb.from("downloads").upsert({ user_id: DB.user.id, material_id: id }, { onConflict: "user_id,material_id", ignoreDuplicates: true });
  };
  DB.counts = function () {
    return sb.rpc("download_counts").then(function (r) {
      var o = {}; (r.data || []).forEach(function (x) { o[x.material_id] = Number(x.n); }); return o;
    });
  };

  /* --- 상단 버튼 --- */
  function renderSlot() {
    var slot = $("authSlot"); if (!slot) return;
    slot.innerHTML = "";
    if (DB.user) {
      var b = el("button", "tbtn solid", DB.user.name + " 님");
      b.type = "button"; b.addEventListener("click", openMy); slot.appendChild(b);
    } else {
      var l = el("button", "tbtn hide-s", "로그인"); l.type = "button"; l.addEventListener("click", function () { openAuth("login"); });
      var j = el("button", "tbtn solid", "가입"); j.type = "button"; j.addEventListener("click", function () { openAuth("join"); });
      slot.appendChild(l); slot.appendChild(j);
    }
  }

  /* --- 가입·로그인 창 --- */
  var auth = el("div", "modal"); auth.id = "auth"; auth.hidden = true;
  auth.innerHTML =
    '<div class="modal-bg" data-aclose></div>' +
    '<div class="modal-box" role="dialog" aria-modal="true" aria-labelledby="aTitle">' +
    '<button class="x" type="button" data-aclose aria-label="닫기">×</button>' +
    '<div class="a-tabs" id="aTabs"><button type="button" data-tab="join">가입하기</button><button type="button" data-tab="login">로그인</button></div>' +
    '<h3 id="aTitle"></h3><p class="a-sub" id="aSub"></p>' +
    '<div class="social" id="aSocial"><button type="button" class="kakao" data-oauth="kakao">카카오로 계속하기</button><button type="button" class="naver" data-oauth="custom:naver">네이버로 계속하기</button></div>' +
    '<p class="social-note" id="aSocialNote">소셜 계정으로 계속하면 <button type="button" class="linkbtn" data-legal="privacy">개인정보 수집·이용</button>에 동의한 것으로 봐요.</p>' +
    '<div class="or" id="aOr">또는 이메일로</div>' +
    '<form id="aForm" novalidate>' +
    '<label class="field" id="fName"><span>이름</span><input id="iName" type="text" autocomplete="name" maxlength="30"></label>' +
    '<label class="field" id="fEmail"><span>이메일</span><input id="iEmail" type="email" autocomplete="email"></label>' +
    '<label class="field" id="fPw"><span id="pwLabel">비밀번호</span><input id="iPw" type="password" autocomplete="current-password" minlength="8"></label>' +
    '<div id="fConsent" class="consent">' +
    '<label><input type="checkbox" id="iConsent"> <span>(필수) 개인정보 수집·이용에 동의해요. 이름과 이메일을 자료 제공과 계정 관리에만 써요. <button type="button" class="linkbtn" data-legal="privacy">자세히</button></span></label>' +
    '<label><input type="checkbox" id="iMkt"> <span>(선택) 새 자료가 올라오면 메일로 받을게요.</span></label>' +
    '</div>' +
    '<p class="ferr" id="aErr" role="alert"></p>' +
    '<button class="btn" type="submit" id="aSubmit"></button>' +
    '</form>' +
    '<p class="a-switch" id="aSwitch"></p>' +
    '</div>';
  doc.body.appendChild(auth);

  var mode = "login";
  function openAuth(m) {
    mode = m;
    var T = {
      login: ["반가워요!", "받아 두신 자료 그대로 있어요.", "로그인"],
      join: ["처음이시죠?", "이름과 이메일만 있으면 돼요. 가입하면 받은 자료를 모아 볼 수 있어요.", "가입하기"],
      forgot: ["비밀번호 찾기", "가입한 이메일을 적으면 새 비밀번호를 정하는 링크를 보내 드려요.", "링크 보내기"],
      newpw: ["새 비밀번호", "앞으로 쓸 비밀번호를 정해 주세요.", "비밀번호 바꾸기"]
    }[m];
    $("aTitle").textContent = T[0]; $("aSub").textContent = T[1]; $("aSubmit").textContent = T[2];
    var tabbed = m === "login" || m === "join";
    // 소셜 버튼은 data.js에서 켠 것만 보여요
    var social = tabbed && !!(S.kakaoLogin || S.naverLogin);
    auth.querySelector('[data-oauth="kakao"]').hidden = !S.kakaoLogin;
    auth.querySelector('[data-oauth="custom:naver"]').hidden = !S.naverLogin;
    $("aTabs").hidden = !tabbed; $("aSocial").hidden = !social; $("aSocialNote").hidden = !social; $("aOr").hidden = !social;
    Array.prototype.forEach.call(auth.querySelectorAll("[data-tab]"), function (b) { b.classList.toggle("on", b.getAttribute("data-tab") === m); });
    $("fName").hidden = m !== "join";
    $("fEmail").hidden = m === "newpw";
    $("fPw").hidden = m === "forgot";
    $("fConsent").hidden = m !== "join";
    $("pwLabel").textContent = m === "join" || m === "newpw" ? "비밀번호 (8자 이상)" : "비밀번호";
    $("iPw").autocomplete = m === "login" ? "current-password" : "new-password";
    $("aErr").textContent = "";
    var sw = $("aSwitch"); sw.innerHTML = "";
    function link(label, to) { var b = el("button", "linkbtn", label); b.type = "button"; b.addEventListener("click", function () { openAuth(to); }); return b; }
    if (m === "login") { sw.appendChild(doc.createTextNode("처음이세요? ")); sw.appendChild(link("가입하기", "join")); sw.appendChild(doc.createTextNode(" · ")); sw.appendChild(link("비밀번호를 잊었어요", "forgot")); }
    else if (m === "join") { sw.appendChild(doc.createTextNode("이미 가입하셨나요? ")); sw.appendChild(link("로그인", "login")); }
    else if (m === "forgot") { sw.appendChild(link("로그인으로 돌아가기", "login")); }
    auth.hidden = false;
    setTimeout(function () { var f = m === "join" ? $("iName") : m === "newpw" ? $("iPw") : $("iEmail"); f.focus(); }, 50);
  }
  DB.openAuth = openAuth;

  $("aForm").addEventListener("submit", function (e) {
    e.preventDefault();
    var name = $("iName").value.trim(), email = $("iEmail").value.trim(), pw = $("iPw").value, err = $("aErr"), btn = $("aSubmit");
    err.textContent = "";
    if (mode === "join" && name.length < 1) { err.textContent = "이름을 적어 주세요."; return; }
    if (mode !== "newpw" && !/^\S+@\S+\.\S+$/.test(email)) { err.textContent = "이메일 형식을 확인해 주세요."; return; }
    if (mode !== "forgot" && pw.length < 8) { err.textContent = "비밀번호는 8자 이상으로 해 주세요."; return; }
    if (mode === "join" && !$("iConsent").checked) { err.textContent = "개인정보 수집·이용에 동의해 주세요."; return; }
    btn.disabled = true;
    var p;
    if (mode === "join") p = DB.signUp(name, email, pw, $("iMkt").checked).then(function (r) {
      auth.hidden = true;
      say(r.confirm ? "확인 메일을 보냈어요. 메일의 링크를 누르면 가입이 끝나요." : "가입했어요. 반가워요, " + name + " 님.");
    });
    else if (mode === "login") p = DB.signIn(email, pw).then(function () { auth.hidden = true; say("로그인했어요."); });
    else if (mode === "forgot") p = DB.forgot(email).then(function () { auth.hidden = true; say("메일을 보냈어요. 메일함을 확인해 주세요."); });
    else p = DB.newPassword(pw).then(function () { auth.hidden = true; say("비밀번호를 바꿨어요."); });
    p.catch(function (x) { err.textContent = friendly(x); }).then(function () { btn.disabled = false; if (!auth.hidden) return; $("iPw").value = ""; });
  });

  /* --- 내 서랍 --- */
  var my = el("div", "modal"); my.id = "my"; my.hidden = true;
  my.innerHTML = '<div class="modal-bg" data-aclose></div><div class="modal-box wide" role="dialog" aria-modal="true" aria-labelledby="myTitle"><button class="x" type="button" data-aclose aria-label="닫기">×</button><div id="myBody"></div></div>';
  doc.body.appendChild(my);

  function titleOf(id) { var m = window.MATERIALS.filter(function (x) { return x.id === id; })[0]; return m ? m.title : id; }
  function list(box, ids, empty) {
    if (!ids.length) { box.appendChild(el("p", "my-empty", empty)); return; }
    var ul = el("ul", "my-list");
    ids.forEach(function (id) {
      var li = el("li"), b = el("button", "linkbtn", titleOf(id)); b.type = "button";
      b.addEventListener("click", function () { my.hidden = true; if (window.APP) window.APP.openDrawer(id); });
      li.appendChild(b); li.appendChild(el("small", "mono", id)); ul.appendChild(li);
    });
    box.appendChild(ul);
  }
  function openMy() {
    if (!DB.user) { openAuth("login"); return; }
    var body = $("myBody"); body.innerHTML = "";
    body.appendChild(el("p", "mono", "Member since " + (DB.user.since || "-")));
    var h = el("h3", "", DB.user.name + " 님의 서랍"); h.id = "myTitle"; body.appendChild(h);
    body.appendChild(el("p", "a-sub", DB.user.email));
    body.appendChild(el("p", "my-empty", "불러오는 중이에요…"));
    my.hidden = false;
    DB.myData().then(function (d) {
      body.innerHTML = "";
      body.appendChild(el("p", "mono", "Member since " + (DB.user.since || "-")));
      var h2 = el("h3", "", DB.user.name + " 님의 서랍"); h2.id = "myTitle"; body.appendChild(h2);
      body.appendChild(el("p", "a-sub", DB.user.email));
      var got = Object.keys(d.got), sv = Object.keys(d.saved), an = Object.keys(d.answers);
      var st = el("div", "stats my-stats");
      [["받은 자료", got.length], ["담은 자료", sv.length], ["남긴 답", an.length]].forEach(function (x) {
        var c = el("div"); c.appendChild(el("b", "", String(x[1]))); c.appendChild(el("span", "", x[0])); st.appendChild(c);
      });
      body.appendChild(st);
      body.appendChild(el("h4", "", "받은 자료")); list(body, got, "아직 받은 자료가 없어요.");
      body.appendChild(el("h4", "", "담은 자료")); list(body, sv, "자료 화면에서 '담기'를 누르면 여기에 모여요.");
      body.appendChild(el("h4", "", "남긴 답"));
      if (!an.length) body.appendChild(el("p", "my-empty", "아직 남긴 답이 없어요."));
      an.forEach(function (id) { var q = el("div", "my-ans"); q.appendChild(el("small", "mono", titleOf(id))); q.appendChild(el("p", "", d.answers[id])); body.appendChild(q); });
      var mk = el("label", "my-mkt"), ck = doc.createElement("input");
      ck.type = "checkbox"; ck.disabled = true;
      mk.appendChild(ck); mk.appendChild(el("span", "", "새 자료가 올라오면 메일로 받을게요 (광고성 정보 수신 동의, 언제든 바꿀 수 있어요)"));
      body.appendChild(mk);
      DB.getMarketing().then(function (v) { ck.checked = v; ck.disabled = false; }).catch(function () {});
      ck.addEventListener("change", function () {
        var want = ck.checked; ck.disabled = true;
        DB.setMarketing(want).then(function () { say(want ? "새 자료 소식을 메일로 보내 드릴게요." : "메일 수신을 껐어요."); })
          .catch(function () { ck.checked = !want; say("저장하지 못했어요. 잠시 뒤 다시 해 주세요."); })
          .then(function () { ck.disabled = false; });
      });
      var out = el("button", "btn ghost", "로그아웃"); out.type = "button";
      out.addEventListener("click", function () { DB.signOut().then(function () { my.hidden = true; say("로그아웃했어요."); }); });
      body.appendChild(out);
      body.appendChild(el("p", "a-sub", "계정을 지우고 싶으시면 " + (S.contact || "운영자") + "로 알려 주세요. 남긴 답과 기록까지 함께 지워 드려요."));
    }).catch(function () { body.appendChild(el("p", "ferr", "불러오지 못했어요. 잠시 뒤 다시 열어 주세요.")); });
  }
  DB.openMy = openMy;

  doc.addEventListener("click", function (e) {
    if (e.target.closest("[data-aclose]")) { auth.hidden = true; my.hidden = true; }
    var a = e.target.closest("[data-auth]"); if (a) openAuth(a.getAttribute("data-auth"));
    var t = e.target.closest("[data-tab]"); if (t) openAuth(t.getAttribute("data-tab"));
    var o = e.target.closest("[data-oauth]");
    if (o) {
      var prov = o.getAttribute("data-oauth");
      var on = prov === "kakao" ? S.kakaoLogin : S.naverLogin;
      if (!on) { say((prov === "kakao" ? "카카오" : "네이버") + " 로그인은 곧 열려요. 이메일로 먼저 시작해 주세요."); return; }
      DB.oauth(prov).catch(function () { say("로그인을 시작하지 못했어요. 잠시 뒤 다시 해 주세요."); });
    }
  });
  doc.addEventListener("keydown", function (e) { if (e.key === "Escape") { auth.hidden = true; my.hidden = true; } });

  /* --- 로그인 상태 변화 --- */
  sb.auth.onAuthStateChange(function (ev, session) {
    setUser(session && session.user);
    setTimeout(function () {
      renderSlot(); emit();
      if (ev === "PASSWORD_RECOVERY") openAuth("newpw");
    }, 0);
  });
})();
