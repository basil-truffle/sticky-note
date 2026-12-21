/* 메모·공지·타임라인을 여러 사람이 같이 보게 해 주는 작은 동기화 도구.
   Firebase Realtime Database 의 REST 주소(sync-config.js)에 값을 올리고, 몇 초마다 새 내용을 가져옴.
   주소가 비어 있으면 아무 일도 하지 않고, 각 페이지는 예전처럼 이 기기(localStorage)에만 저장함. */
(function () {
  var BASE = String(window.SISO_SYNC_URL || "").replace(/\/+$/, "");
  var NS = "siso-sticky";
  var POLL = window.SISO_SYNC_POLL || 5000, DEBOUNCE = 700;
  var statusEls = [];

  function setStatus(ok) {
    statusEls.forEach(function (el) {
      el.hidden = false; el.dataset.ok = ok ? "1" : "0";
      el.textContent = ok ? "● 공유 중" : "○ 연결 안 됨 · 이 기기에만 저장 중";
    });
  }
  var url = function (key) { return BASE + "/" + NS + "/" + key + ".json"; };
  function get(key) {
    return fetch(url(key), { cache: "no-store" }).then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); });
  }
  function put(key, raw) {
    return fetch(url(key), { method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ at: Date.now(), json: raw }) })
      .then(function (r) { if (!r.ok) throw new Error(r.status); });
  }

  /* bind(key, opts) — opts:
       getLocal()   이 기기에 저장된 값(글자) 또는 null
       apply(raw)   서버의 새 값을 화면·저장소에 반영
       hasContent(raw)  처음 연결할 때 서버가 비어 있으면 이 값을 올릴 만한 내용인지
       busy()       지금 입력 중이라 화면을 바꾸면 안 되는지(다음 확인 때 다시 시도)
       readonly     true 면 가져오기만 함(D-day)
     돌려주는 push(raw): 이 기기에서 값이 바뀌었을 때 호출 */
  function bind(key, o) {
    if (!BASE) return { push: function () {} };
    var known = null, pending = null, timer = null, seq = 0;

    function flush() {
      timer = null;
      if (pending === null) return;
      var raw = pending, mine = seq;
      pending = null;
      put(key, raw).then(function () { known = raw; setStatus(true); })
        .catch(function () { setStatus(false); if (pending === null && mine === seq) { pending = raw; timer = setTimeout(flush, POLL); } });
    }
    function push(raw) {
      if (o.readonly) return;
      seq++; pending = raw;
      clearTimeout(timer); timer = setTimeout(flush, DEBOUNCE);
    }
    function tick(first) {
      if (pending !== null) return;                    // 내가 올릴 게 남아 있으면 그게 우선
      var mine = seq;
      get(key).then(function (rec) {
        setStatus(true);
        if (mine !== seq || pending !== null) return;  // 가져오는 사이에 내가 고쳤으면 무시
        if (rec && typeof rec.json === "string") {
          if (rec.json === known) return;
          var local = o.getLocal();
          if (rec.json === local) { known = rec.json; return; }
          if (!first && o.busy && o.busy()) return;    // 입력 중이면 나중에
          known = rec.json; o.apply(rec.json);
        } else if (first && !o.readonly) {             // 서버가 비어 있으면 내용이 있는 쪽이 처음 값을 올림
          var l = o.getLocal();
          if (l !== null && o.hasContent(l)) { known = null; push(l); }
        }
      }).catch(function () { setStatus(false); });
    }
    tick(true);
    setInterval(function () { if (!document.hidden) tick(false); }, POLL);
    document.addEventListener("visibilitychange", function () { if (!document.hidden) tick(false); });
    window.addEventListener("focus", function () { tick(false); });
    return { push: push };
  }

  window.Sync = {
    enabled: !!BASE,
    bind: bind,
    status: function (el) { if (BASE && el) statusEls.push(el); }
  };
})();
