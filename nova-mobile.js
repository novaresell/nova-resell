/*! Nova Resell — mode téléphone (s'ouvre par-dessus vinted.fr via le favori « Nova »). © 2026 Nova Resell */
(() => {
  "use strict";
  if (!/(^|\.)vinted\.fr$/.test(location.hostname)) {
    alert("Ouvre d'abord vinted.fr (connecté à ton compte), puis touche le favori Nova.");
    return;
  }
  if (window.__novaM) return window.__novaM.toggle();

  const VER = "m1.1";
  const SB = { url: "https://btbohxtqruyudzxbgwvt.supabase.co", key: "sb_publishable_VHJLxRBOdQoLWDkRK-ecIg_8RsPcusj" };
  const LS = "novaMobile";
  const st = (() => { try { return JSON.parse(localStorage.getItem(LS) || "{}"); } catch { return {}; } })();
  const save = () => { try { localStorage.setItem(LS, JSON.stringify(st)); } catch {} };
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
  const $ = (s, r = root) => r.querySelector(s);
  const h = (tag, p = {}, ...kids) => {
    const e = Object.assign(document.createElement(tag), p);
    for (const k of kids.flat()) if (k != null && k !== false) e.append(k.nodeType ? k : String(k));
    return e;
  };
  const eur = (n) => (Math.round(Number(n) * 100) / 100).toLocaleString("fr-FR", { maximumFractionDigits: 2 }) + " €";
  const norm = (s) => String(s || "").toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, " ").trim();

  /* ---------- Vinted (même rythme prudent que l'extension) ---------- */
  const CSRF_RE = /CSRF_TOKEN\\*"?\s*[:=]\s*\\*"([0-9a-f-]{20,})/;
  let csrf = (document.documentElement.innerHTML.match(CSRF_RE) || [])[1] || "";
  const anon = () => (document.cookie.match(/anon_id=([^;]+)/) || [])[1] || "";
  async function getCsrf(force) {
    if (csrf && !force) return csrf;
    for (const p of ["/items/new", "/"]) {
      try {
        const m = (await (await fetch(p, { credentials: "include" })).text()).match(CSRF_RE);
        if (m) return (csrf = m[1]);
      } catch {}
    }
    return csrf;
  }
  let lastCall = 0;
  async function pace(write) {
    const gap = write ? 3500 + Math.random() * 1500 : 1200 + Math.random() * 900;
    const wait = lastCall + gap - Date.now();
    if (wait > 0) await sleep(wait);
    lastCall = Date.now();
  }
  // Protection anti-robot (aussi stricte que sur le PC) :
  // - au 1er captcha ou « trop de demandes », plus AUCUNE demande pendant 30 min (mémorisé même si la page est rechargée)
  // - 150 actions par jour maximum depuis le téléphone
  const LSm = { get: (k) => { try { return localStorage.getItem(k); } catch { return null; } }, set: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
  const HALT = (why, min = 30) => { LSm.set("nova_m_halt", String(Date.now() + min * 6e4)); return new Error("NOVA_HALT " + why); };
  const dayKey = () => "nova_m_w_" + new Date().toDateString();
  const MSGN = "https://api.vinted.fr/messaging/main"; // nouvelle messagerie Vinted (15/12/2026)
  async function V(path, { method = "GET", json, form, headers = {} } = {}, retried) {
    const haltUntil = Number(LSm.get("nova_m_halt") || 0);
    if (Date.now() < haltUntil) throw new Error(`NOVA_HALT Vinted a demandé une pause : reprise vers ${new Date(haltUntil).toLocaleTimeString("fr-FR", { hour: "2-digit", minute: "2-digit" })}`);
    if (method !== "GET") {
      const n = Number(LSm.get(dayKey()) || 0);
      if (n >= 150) throw new Error("NOVA_HALT Plafond du jour atteint (150 actions depuis le téléphone) : reprise demain, pour rester discret.");
      LSm.set(dayKey(), String(n + 1));
    }
    await pace(method !== "GET");
    const url = path.startsWith("http") ? path : "/api/v2" + path;
    const hd = { accept: "application/json", "x-anon-id": anon(), ...headers };
    if (method !== "GET") hd["x-csrf-token"] = await getCsrf();
    let body;
    if (json !== undefined) { hd["content-type"] = "application/json"; body = JSON.stringify(json); }
    if (form) { body = new FormData(); for (const [k, v, n] of form) v instanceof Blob ? body.append(k, v, n || "photo.jpg") : body.append(k, v); }
    const r = await fetch(url, { method, headers: hd, body, credentials: "include" });
    const txt = await r.text();
    let data = null; try { data = JSON.parse(txt); } catch {}
    if (r.status === 401 && !retried) {
      await fetch("/web/api/auth/refresh", { method: "POST", credentials: "include", headers: { "x-csrf-token": await getCsrf(true), "x-anon-id": anon() } }).catch(() => {});
      return V(path, { method, json, form, headers }, 1);
    }
    if (r.status === 403 && /captcha-delivery|datadome/i.test(txt)) throw HALT("Vinted demande une vérification anti-robot : fais-la sur la page, Nova reprend dans 30 min.");
    if (r.status === 429 || /trop de (demandes|messages)|too many|rate.?limit|réessa(ie|yez) plus tard/i.test((data?.message || "") + " " + txt.slice(0, 300)))
      throw HALT("Vinted limite les envois : Nova fait une pause de 30 min.");
    if (!r.ok) {
      const msg = data?.message || data?.errors?.map?.((e) => e.value || e.full_message).join(" ; ") || "";
      throw new Error(`Vinted [${r.status}] ${msg}`.trim());
    }
    return data || {};
  }
  let meCache = null;
  const me = async () => meCache || (meCache = (await V("/users/current")).user);

  /* ---------- Nova (compte, réglages, stock) ---------- */
  async function sb(path, opt = {}) {
    await novaToken();
    const r = await fetch(SB.url + path, { ...opt, headers: { apikey: SB.key, authorization: "Bearer " + st.sess.access_token, ...(opt.headers || {}) } });
    if (!r.ok) throw new Error("Nova [" + r.status + "]");
    return r;
  }
  async function novaToken() {
    if (!st.sess) throw new Error("Connecte-toi à ton compte Nova (onglet Réglages).");
    if (st.sess.expires_at * 1000 > Date.now() + 6e4) return;
    const r = await fetch(SB.url + "/auth/v1/token?grant_type=refresh_token", { method: "POST", headers: { apikey: SB.key, "content-type": "application/json" }, body: JSON.stringify({ refresh_token: st.sess.refresh_token }) });
    const j = await r.json();
    if (!j.access_token) { st.sess = null; save(); throw new Error("Session Nova expirée : reconnecte-toi (Réglages)."); }
    st.sess = { access_token: j.access_token, refresh_token: j.refresh_token, expires_at: j.expires_at, uid: j.user?.id || st.sess.uid, email: j.user?.email || st.sess.email };
    save();
  }
  async function novaLogin(email, password) {
    const r = await fetch(SB.url + "/auth/v1/token?grant_type=password", { method: "POST", headers: { apikey: SB.key, "content-type": "application/json" }, body: JSON.stringify({ email, password }) });
    const j = await r.json();
    if (!j.access_token) throw new Error(j.error_description || j.msg || "Identifiants incorrects");
    st.sess = { access_token: j.access_token, refresh_token: j.refresh_token, expires_at: j.expires_at, uid: j.user.id, email: j.user.email };
    save();
  }
  const objUrl = (f) => `/storage/v1/object/authenticated/photos/${st.sess.uid}/${f}?t=${Date.now()}`;
  async function backup() {
    try { return await (await sb(objUrl("_backup/nova-settings.json"), { cache: "no-store" })).json(); } catch { return {}; }
  }
  async function settings() {
    const b = await backup();
    return b.settings || b.data?.settings || {};
  }
  async function stockRows() {
    try { return (await (await sb(objUrl("_stock/stock.json"), { cache: "no-store" })).json()).rows || {}; } catch { return {}; }
  }
  async function addContacted(keys) {
    // ajoute aux « déjà contactés » de la sauvegarde Nova (le PC fusionne cette liste avec la sienne)
    try {
      const b = await backup();
      const list = new Set(b.favContacted || []);
      keys.forEach((k) => list.add(k));
      b.favContacted = [...list].slice(-2000);
      await sb(`/storage/v1/object/photos/${st.sess.uid}/_backup/nova-settings.json`, { method: "POST", headers: { "content-type": "application/json", "x-upsert": "true" }, body: JSON.stringify(b) });
    } catch {}
  }

  async function access(force) {
    if (!force && st.acc && Date.now() - st.acc.at < 6 * 36e5) return st.acc;
    const r = await sb("/rest/v1/rpc/nova_access", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
    const a = await r.json();
    const ok = !!a?.active && !(a.plan === "trial" && a.trial_ends && Date.parse(a.trial_ends) < Date.now());
    st.acc = { ok, plan: a?.plan || "", at: Date.now() }; save();
    return st.acc;
  }
  // ce qui est fait sur le téléphone est envoyé au PC : journal, tableau (« en ligne »), favoris contactés
  async function pcLog(payload) {
    try {
      await sb("/rest/v1/actions", { method: "POST", headers: { "content-type": "application/json", prefer: "return=minimal" },
        body: JSON.stringify({ key: "phone-" + Date.now().toString(36) + Math.random().toString(36).slice(2, 6), type: "phoneLog", payload, status: "new" }) });
    } catch {}
  }

  /* ---------- Claude ---------- */
  async function claude(content, max = 1500) {
    if (!st.apiKey) throw new Error("Colle ta clé API Claude dans Réglages.");
    const r = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: { "content-type": "application/json", "x-api-key": st.apiKey, "anthropic-version": "2023-06-01", "anthropic-dangerous-direct-browser-access": "true" },
      body: JSON.stringify({ model: st.model || "claude-sonnet-5-5", max_tokens: max, messages: [{ role: "user", content }] }),
    });
    const j = await r.json();
    if (!r.ok) throw new Error("Claude : " + (j.error?.message || r.status));
    const t = (j.content || []).map((c) => c.text || "").join("");
    const m = t.match(/\{[\s\S]*\}/);
    if (!m) throw new Error("Claude n'a pas renvoyé de réponse lisible");
    return JSON.parse(m[0]);
  }

  /* ---------- photos ---------- */
  const fileToImg = (f) => new Promise((ok, ko) => { const i = new Image(); i.onload = () => ok(i); i.onerror = ko; i.src = URL.createObjectURL(f); });
  async function shrink(f, max, q = 0.85) {
    const i = await fileToImg(f);
    const k = Math.min(1, max / Math.max(i.width, i.height));
    const c = document.createElement("canvas");
    c.width = Math.round(i.width * k); c.height = Math.round(i.height * k);
    c.getContext("2d").drawImage(i, 0, 0, c.width, c.height);
    return new Promise((ok) => c.toBlob(ok, "image/jpeg", q));
  }
  const b64 = (blob) => new Promise((ok) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",")[1]); r.readAsDataURL(blob); });
  async function uploadPhoto(blob, uuid, n) {
    const r = await V("/photos", { method: "POST", form: [["photo[type]", "item"], ["photo[file]", blob, `photo${n}.jpg`], ["photo[temp_uuid]", uuid]] });
    const id = r.id ?? r.photo?.id;
    if (!id) throw new Error("Échec de l'envoi d'une photo");
    return id;
  }

  /* ---------- référentiels Vinted ---------- */
  let refs = null;
  async function getRefs() {
    if (refs) return refs;
    try { const c = JSON.parse(sessionStorage.getItem("novaMRefs") || "null"); if (c && Date.now() - c.at < 864e5) return (refs = c); } catch {}
    const t = await V("/item_upload/catalogs"), leaves = [];
    const walk = (n, path) => { const p = [...path, n.title]; n.catalogs?.length ? n.catalogs.forEach((c) => walk(c, p)) : leaves.push({ id: n.id, path: p.join(" > ") }); };
    (t.catalogs || []).forEach((c) => walk(c, []));
    const colors = ((await V("/item_upload/colors")).colors || []).map((c) => ({ id: c.id, t: c.title }));
    refs = { at: Date.now(), leaves, colors };
    try { sessionStorage.setItem("novaMRefs", JSON.stringify(refs)); } catch {}
    return refs;
  }
  async function attrs(catalogId) {
    const e = await V("/item_upload/attributes", { method: "POST", json: { attributes: [{ code: "category", value: [catalogId] }] } });
    const flat = (o, g) => (o || []).flatMap((x) => (x.options?.length ? flat(x.options, x.title) : [{ id: x.id, t: x.title, g: g || "" }]));
    const out = {};
    for (const a of e.attributes || []) a.configuration?.options && (out[a.code] = flat(a.configuration.options));
    try { out.packages = ((await V(`https://api.vinted.fr/shipping-estimation/external/catalogs/${catalogId}/package_sizes`)).package_sizes || []).filter((p) => p.standard).map((p) => ({ id: p.id, code: p.code })); } catch { out.packages = []; }
    return out;
  }
  async function brand(keyword) {
    if (!keyword) return null;
    const list = (await V("/item_upload/brands?keyword=" + encodeURIComponent(keyword))).brands || [];
    const k = norm(keyword).replace(/ /g, "");
    return list.find((b) => norm(b.title).replace(/ /g, "") === k) || list[0] || null;
  }
  const best = (opts, label) => {
    if (!opts?.length || !label) return null;
    const n = norm(label);
    return opts.find((o) => norm(o.t) === n) || opts.find((o) => norm(o.t).split(" ").includes(n)) || opts.find((o) => n && norm(o.t).includes(n)) || opts.find((o) => n.includes(norm(o.t)) && norm(o.t).length > 1) || null;
  };
  const t100 = (t) => {
    t = String(t || "").replace(/\s+/g, " ").trim();
    if (t.length <= 100) return t;
    const m = t.match(/\s*\(#[A-Z]{0,4}\d+\)\s*$/i), suf = m ? " " + m[0].trim() : "";
    return ((m ? t.slice(0, m.index) : t).slice(0, 100 - suf.length).replace(/\s+\S*$/, "").trim() + suf).slice(0, 100);
  };

  /* ---------- interface ---------- */
  const root = h("div", { id: "novaM" });
  const css = `
#novaM{position:fixed;inset:0;z-index:2147483600;background:#14151a;color:#eceef3;font:15px/1.4 -apple-system,system-ui,Inter,sans-serif;display:flex;flex-direction:column;padding-top:env(safe-area-inset-top)}
#novaM *{box-sizing:border-box}
#novaM header{display:flex;align-items:center;gap:8px;padding:10px 14px;border-bottom:1px solid #2a2c35}
#novaM header b{font-size:17px}#novaM header b i{color:#7c7cff;font-style:normal}
#novaM header button{margin-left:auto}
#novaM nav{display:flex;gap:4px;padding:8px 10px;overflow-x:auto;border-bottom:1px solid #2a2c35}
#novaM nav button{flex:1 0 auto;background:#1d1f27;border:1px solid #2a2c35;color:#aeb2c0;border-radius:10px;padding:8px 10px;font-weight:600}
#novaM nav button.on{background:#6d6cff;color:#fff;border-color:#6d6cff}
#novaM main{flex:1;overflow:auto;padding:14px;padding-bottom:calc(20px + env(safe-area-inset-bottom))}
#novaM button{font:inherit;cursor:pointer}
#novaM .btn{background:#6d6cff;color:#fff;border:0;border-radius:12px;padding:12px 14px;font-weight:700;width:100%}
#novaM .btn.ghost{background:#1d1f27;color:#eceef3;border:1px solid #2a2c35}
#novaM .btn:disabled{opacity:.5}
#novaM .x{background:none;border:0;color:#aeb2c0;font-size:22px;padding:4px 8px}
#novaM input,#novaM textarea,#novaM select{width:100%;background:#1d1f27;color:#eceef3;border:1px solid #2a2c35;border-radius:10px;padding:10px;font:inherit}
#novaM textarea{min-height:120px}
#novaM label{display:block;margin:10px 0 4px;color:#aeb2c0;font-size:13px}
#novaM .card{background:#1b1c23;border:1px solid #2a2c35;border-radius:14px;padding:12px;margin-bottom:10px}
#novaM .row{display:flex;gap:10px;align-items:center}
#novaM .row img{width:54px;height:54px;object-fit:cover;border-radius:8px;flex:none}
#novaM .grow{flex:1;min-width:0}
#novaM .muted{color:#8f93a3;font-size:13px}
#novaM .ok{color:#4ade80}#novaM .err{color:#f87171}
#novaM .thumbs{display:flex;gap:6px;overflow-x:auto;margin:8px 0}
#novaM .thumbs img{width:70px;height:70px;object-fit:cover;border-radius:8px}
#novaM .log{white-space:pre-wrap;font-size:13px;color:#aeb2c0;margin-top:10px}
#novaM .bar{position:sticky;bottom:0;background:#14151a;padding-top:10px}
#novaM input[type=checkbox]{width:22px;height:22px;flex:none}`;
  root.append(h("style", { textContent: css }));
  const head = h("header", {}, h("b", { innerHTML: "Nova <i>Resell</i>" }), h("span", { className: "muted", textContent: "téléphone · " + VER }), h("button", { className: "x", textContent: "✕", onclick: () => toggle() }));
  const tabs = [["ia", "📸 Annonce IA"], ["rep", "🔁 Republier"], ["fav", "❤️ Favoris"], ["set", "⚙️ Réglages"]];
  const nav = h("nav");
  const main = h("main");
  root.append(head, nav, main);
  let cur = st.sess && st.apiKey ? "ia" : "set";
  const draw = () => {
    nav.replaceChildren(...tabs.map(([k, t]) => h("button", { className: cur === k ? "on" : "", textContent: t, onclick: () => { cur = k; draw(); } })));
    main.replaceChildren();
    if (cur !== "set") {
      if (!st.sess) return gate("Connecte d'abord ton compte Nova", "Le mode téléphone est réservé aux membres Nova : connecte-toi dans Réglages.");
      if (st.acc && !st.acc.ok) return gate("Accès Nova inactif", "Ton accès Nova n'est pas actif. Active-le depuis l'extension sur ton PC (code d'accès ou abonnement), puis reviens.", true);
      if (!st.acc) { main.append(h("div", { className: "muted", textContent: "Vérification de ton accès Nova…" })); return access().then(draw).catch((e) => gate("Accès Nova", "❌ " + e.message)); }
    }
    ({ ia: viewIA, rep: viewRep, fav: viewFav, set: viewSet })[cur]();
  };
  const logBox = () => h("div", { className: "log" });
  function gate(t, txt, recheck) {
    main.append(h("div", { className: "card" }, h("b", { textContent: t }), h("div", { className: "muted", textContent: txt }), h("div", { style: "height:10px" }),
      recheck ? h("button", { className: "btn", textContent: "🔄 Revérifier mon accès", onclick: async () => { try { await access(true); } catch {} draw(); } })
              : h("button", { className: "btn", textContent: "⚙️ Aller aux réglages", onclick: () => { cur = "set"; draw(); } })));
  }
  const say = (box, t, cls) => { box.append(h("div", { className: cls || "", textContent: String(t).replace(/NOVA_HALT /g, "⏸ ") })); box.scrollIntoView?.({ block: "end" }); };
  let busy = false;
  window.addEventListener("beforeunload", (e) => { if (busy) { e.preventDefault(); e.returnValue = ""; } });

  /* ----- Réglages ----- */
  function viewSet() {
    const em = h("input", { type: "email", placeholder: "ton e-mail Nova", value: st.sess?.email || "" });
    const pw = h("input", { type: "password", placeholder: "mot de passe Nova" });
    const key = h("input", { type: "password", placeholder: "sk-ant-…", value: st.apiKey ? "••••••••" + st.apiKey.slice(-4) : "" });
    const out = logBox();
    main.append(
      h("div", { className: "card" },
        h("b", { textContent: "Compte Nova" }),
        st.sess ? h("div", { className: "ok", textContent: "✅ Connecté : " + st.sess.email }) : h("div", { className: "muted", textContent: "Pour utiliser tes réglages Nova (message aux favoris, remise) et ton stock (SKU)." }),
        h("label", { textContent: "E-mail" }), em, h("label", { textContent: "Mot de passe" }), pw,
        h("div", { style: "height:10px" }),
        h("button", { className: "btn", textContent: st.sess ? "Changer de compte" : "Se connecter", onclick: async () => {
          try { await novaLogin(em.value.trim(), pw.value); const a = await access(true).catch(() => ({ ok: false })); say(out, a.ok ? "✅ Connecté · accès Nova actif" : "✅ Connecté, mais ton accès Nova n'est pas actif", a.ok ? "ok" : "err"); setTimeout(() => cur === "set" && draw(), 900); } catch (e) { say(out, "❌ " + e.message, "err"); }
        } }),
        st.sess && h("button", { className: "btn ghost", style: "margin-top:8px", textContent: "Se déconnecter", onclick: () => { st.sess = null; st.acc = null; save(); draw(); } })),
      h("div", { className: "card" },
        h("b", { textContent: "Clé API Claude (pour l'annonce IA)" }),
        h("div", { className: "muted", textContent: "La même que dans Nova sur ton PC (console.anthropic.com → API Keys). Elle reste uniquement sur ce téléphone." }),
        h("label", { textContent: "Clé" }), key,
        h("div", { style: "height:10px" }),
        h("button", { className: "btn", textContent: "Enregistrer la clé", onclick: () => {
          const v = key.value.trim();
          if (!/^sk-ant-/.test(v)) return say(out, "❌ La clé doit commencer par sk-ant-", "err");
          st.apiKey = v; save(); say(out, "✅ Clé enregistrée", "ok"); key.value = "••••••••" + v.slice(-4);
        } })),
      out);
  }

  /* ----- Annonce IA ----- */
  function viewIA() {
    let files = [], ai = null, ctx = null;
    const pick = h("input", { type: "file", accept: "image/*", multiple: true, style: "display:none" });
    const thumbs = h("div", { className: "thumbs" });
    const form = h("div");
    const out = logBox();
    const go = h("button", { className: "btn", textContent: "✨ Rédiger l'annonce avec l'IA", disabled: true });
    pick.onchange = () => {
      files = [...pick.files].slice(0, 20);
      thumbs.replaceChildren(...files.map((f) => h("img", { src: URL.createObjectURL(f) })));
      go.disabled = !files.length;
    };
    main.append(
      h("div", { className: "card" },
        h("b", { textContent: "1. Photos de l'article" }),
        h("div", { className: "muted", textContent: "La 1re photo sera la photo principale. Mets une photo de l'étiquette (marque/taille)." }),
        thumbs,
        h("button", { className: "btn ghost", textContent: "📷 Prendre / choisir des photos", onclick: () => pick.click() }), pick),
      go, form, out);
    go.onclick = async () => {
      if (busy) return;
      busy = true; go.disabled = true; out.replaceChildren(); form.replaceChildren();
      try {
        const s = st.sess ? await settings().catch(() => ({})) : {};
        say(out, "Préparation des photos…");
        const small = [];
        for (const f of files.slice(0, 6)) small.push(await b64(await shrink(f, 900, 0.8)));
        say(out, "Claude regarde les photos…");
        ai = await claude([
          ...small.map((d) => ({ type: "image", source: { type: "base64", media_type: "image/jpeg", data: d } })),
          { type: "text", text: `Tu es un vendeur Vinted expert en France. À partir des photos, rédige l'annonce.
Réponds UNIQUEMENT en JSON :
{"title":"titre accrocheur 60-90 caractères : type, marque, détail, couleur, taille","description":"3-6 lignes simples, honnêtes, défauts mentionnés, taille et mesures si visibles, sans emoji excessif","brand":"marque exacte ou vide","size":"taille telle qu'affichée sur l'étiquette (ex: M, 38, W29 L32, 10 ans) ou vide","condition":"neuf avec étiquette|neuf sans étiquette|très bon état|bon état|satisfaisant","colors":["couleur principale en français","2e couleur éventuelle"],"material":"matière principale ou vide","gender":"femme|homme|enfant|unisexe","category":"chemin de catégorie Vinted probable, ex: Femmes > Vêtements > Pulls et sweats > Pulls","price":nombre en euros (prix de vente réaliste Vinted pour vendre en moins de 2 semaines)}
${s.aiDescStyle ? "Style demandé par le vendeur : " + s.aiDescStyle : ""}` },
        ], 1200);
        say(out, "Recherche de la catégorie Vinted…");
        const R = await getRefs();
        const want = new Set(norm(ai.category + " " + ai.gender + " " + ai.title).split(" ").filter((w) => w.length > 2));
        const scored = R.leaves.map((l) => ({ ...l, s: norm(l.path).split(" ").filter((w) => want.has(w)).length })).sort((a, b) => b.s - a.s).slice(0, 30);
        const pickCat = await claude([{ type: "text", text: `Article : ${ai.title} (${ai.gender}). Catégorie supposée : ${ai.category}.
Choisis la catégorie Vinted la plus juste parmi cette liste. Réponds UNIQUEMENT en JSON {"id": numéro}.
${scored.map((l) => l.id + " = " + l.path).join("\n")}` }], 100);
        const leaf = R.leaves.find((l) => l.id === Number(pickCat.id)) || scored[0];
        say(out, "Taille, état, matière…");
        const A = await attrs(leaf.id);
        const br = await brand(ai.brand).catch(() => null);
        ctx = { leaf, A, br, colors: R.colors };
        // SKU : lots de ton stock Nova
        let lots = [];
        if (st.sess) {
          const rows = await stockRows();
          const byLot = {};
          for (const [k, r] of Object.entries(rows)) {
            if (!/^[A-Z]{1,4}\d+$/.test(k) || r.sold != null || r.listed) continue;
            (byLot[r.lot || "Autre"] ||= []).push(k);
          }
          lots = Object.entries(byLot).map(([l, ks]) => ({ l, ks: ks.sort((a, b) => a.replace(/\D/g, "") - b.replace(/\D/g, "")) }));
        }
        drawForm(lots);
        say(out, "✅ Annonce prête : vérifie puis publie.", "ok");
      } catch (e) {
        say(out, "❌ " + e.message, "err");
      } finally { busy = false; go.disabled = !files.length; }
    };
    function drawForm(lots) {
      const { leaf, A, br } = ctx;
      const title = h("input", { value: ai.title || "" });
      const desc = h("textarea", { value: ai.description || "" });
      const price = h("input", { type: "number", step: "0.5", value: ai.price || "" });
      const sel = (opts, chosen) => h("select", {}, h("option", { value: "", textContent: "—" }), ...(opts || []).map((o) => h("option", { value: o.id, textContent: (o.g ? o.g + " · " : "") + o.t, selected: chosen && o.id === chosen.id })));
      const size = sel(A.size, best(A.size, ai.size));
      const cond = sel(A.condition, best(A.condition, ai.condition));
      const mat = A.material ? sel(A.material, best(A.material, ai.material)) : null;
      const sku = h("select", {}, h("option", { value: "", textContent: "Sans SKU" }), ...lots.flatMap(({ l, ks }) => ks.slice(0, 15).map((k) => h("option", { value: k, textContent: `${k} · ${l}` }))));
      const out2 = logBox();
      const send = (mode) => async () => {
        if (busy) return;
        busy = true;
        try {
          const uuid = crypto.randomUUID();
          const photoIds = [];
          for (const [i, f] of files.entries()) { say(out2, `Envoi photo ${i + 1}/${files.length}…`); photoIds.push(await uploadPhoto(await shrink(f, 1600, 0.86), uuid, i + 1)); }
          const colorIds = (ai.colors || []).map((c) => best(ctx.colors, c)?.id).filter(Boolean).slice(0, 2);
          const at = [];
          cond.value && at.push({ code: "condition", ids: [Number(cond.value)] });
          size.value && at.push({ code: "size", ids: [Number(size.value)] });
          mat?.value && at.push({ code: "material", ids: [Number(mat.value)] });
          const t = t100(title.value.trim() + (sku.value ? ` (#${sku.value})` : ""));
          const item = {
            id: null, currency: "EUR", temp_uuid: uuid, title: t, description: desc.value.trim(),
            brand_id: br?.id || null, brand: br?.title || ai.brand || "", catalog_id: leaf.id, isbn: null, is_unisex: false, ai_photo: false,
            price: Number(price.value), package_size_id: A.packages?.[0]?.id || null, shipment_prices: { domestic: null, international: null },
            color_ids: colorIds, assigned_photos: photoIds.map((id) => ({ id, orientation: 0 })), measurement_length: null, measurement_width: null,
            item_attributes: at, manufacturer: null, manufacturer_labelling: null,
          };
          say(out2, mode === "draft" ? "Création du brouillon…" : "Publication…");
          const r = mode === "draft"
            ? await V("/item_upload/drafts", { method: "POST", json: { draft: item, parcel: null, upload_session_id: uuid } })
            : await V("/item_upload/items", { method: "POST", json: { item, push_up: false, parcel: null, upload_session_id: uuid }, headers: { "X-Upload-Form": "true" } });
          const id = r.item?.id ?? r.draft?.id ?? r.id;
          if (!id) throw new Error("Vinted n'a pas confirmé l'annonce");
          say(out2, mode === "draft" ? `✅ Brouillon créé (${t})` : `✅ Annonce en ligne : ${t}`, "ok");
          pcLog({ kind: mode === "draft" ? "draft" : "publish", title: (mode === "draft" ? "Brouillon créé depuis le téléphone" : "Annonce publiée depuis le téléphone"), detail: `${t} · ${eur(item.price)}`, sku: mode === "draft" ? "" : sku.value, itemTitle: t });
          files = []; thumbs.replaceChildren();
        } catch (e) { say(out2, "❌ " + e.message + (/400/.test(e.message) ? " — choisis taille/état puis réessaie, ou crée un brouillon." : ""), "err"); }
        finally { busy = false; }
      };
      form.replaceChildren(h("div", { className: "card" },
        h("b", { textContent: "2. Vérifie l'annonce" }),
        h("div", { className: "muted", textContent: "Catégorie : " + leaf.path }),
        h("label", { textContent: "Titre" }), title,
        h("label", { textContent: "Description" }), desc,
        h("label", { textContent: "Prix (€)" }), price,
        h("label", { textContent: "Marque" }), h("input", { value: br?.title || ai.brand || "", disabled: true }),
        h("label", { textContent: "Taille" }), size,
        h("label", { textContent: "État" }), cond,
        mat && h("label", { textContent: "Matière" }), mat,
        h("label", { textContent: "SKU (article d'un lot de ton stock)" }), sku,
        h("div", { style: "height:12px" }),
        h("button", { className: "btn", textContent: "🚀 Publier sur Vinted", onclick: send("publish") }),
        h("div", { style: "height:8px" }),
        h("button", { className: "btn ghost", textContent: "📝 Créer en brouillon", onclick: send("draft") }),
        out2));
    }
  }

  /* ----- Republier ----- */
  async function wardrobe() {
    const u = await me(), all = [];
    for (let p = 1; p <= 6; p++) {
      const r = await V(`/wardrobe/${u.id}/items?page=${p}&per_page=96&order=newest_first`);
      all.push(...(r.items || []));
      if (!r.pagination || p >= r.pagination.total_pages) break;
    }
    return all.filter((i) => !(i.is_draft || i.is_closed || i.is_reserved || i.is_hidden));
  }
  const ageDays = (i) => {
    const ts = Math.min(...(i.photos || []).map((p) => Number(p?.high_resolution?.timestamp) || Infinity));
    return isFinite(ts) ? Math.floor((Date.now() / 1000 - ts) / 86400) : null;
  };
  function viewRep() {
    const list = h("div"), out = logBox();
    const sel = new Set();
    const goBtn = h("button", { className: "btn", textContent: "Republier la sélection", disabled: true });
    const pct = h("select", {}, ...[0, 5, 10, 15].map((v) => h("option", { value: v, textContent: v ? `Baisser le prix de ${v} %` : "Garder le même prix" })));
    main.append(h("div", { className: "muted", textContent: "Nova recrée l'annonce (mêmes photos, même texte) puis supprime l'ancienne : elle remonte en tête. Une à la fois, au rythme prudent." }), h("div", { style: "height:8px" }), pct, h("div", { style: "height:8px" }), list, h("div", { className: "bar" }, goBtn), out);
    list.append(h("div", { className: "muted", textContent: "Chargement de tes annonces…" }));
    let items = [];
    wardrobe().then((w) => {
      items = w.map((i) => ({ i, age: ageDays(i) })).sort((a, b) => (b.age ?? 0) - (a.age ?? 0));
      list.replaceChildren(...items.map(({ i, age }) => {
        const cb = h("input", { type: "checkbox", onchange: () => { cb.checked ? sel.add(i.id) : sel.delete(i.id); goBtn.disabled = !sel.size; goBtn.textContent = `Republier la sélection (${sel.size})`; } });
        return h("label", { className: "card row" }, cb, h("img", { src: i.photos?.[0]?.thumbnails?.[0]?.url || i.photos?.[0]?.url || "" }),
          h("div", { className: "grow" }, h("div", { textContent: i.title }), h("div", { className: "muted", textContent: `${eur(i.price?.amount ?? i.price)} · ${age != null ? age + " j" : "?"} · ❤️ ${i.favourite_count || 0} · 👁 ${i.view_count || 0}` })));
      }));
    }).catch((e) => list.replaceChildren(h("div", { className: "err", textContent: "❌ " + e.message })));
    goBtn.onclick = async () => {
      if (busy || !sel.size) return;
      busy = true; goBtn.disabled = true;
      const k = Number(pct.value) || 0;
      let nDone = 0;
      for (const id of [...sel]) {
        try {
          const it = (await V(`/item_upload/items/${id}`)).item;
          if (!it) throw new Error("annonce introuvable");
          say(out, `🔁 ${it.title}…`);
          const uuid = crypto.randomUUID(), photos = [...(it.photos || [])].sort((a, b) => (a.image_no || 0) - (b.image_no || 0)), ids = [];
          for (const p of photos) ids.push(await uploadPhoto(await (await fetch(p.full_size_url || p.url)).blob(), uuid, ids.length + 1));
          const old = Number(it.price?.amount ?? it.price);
          const price = k ? Math.max(1, Math.round(old * (1 - k / 100) * 2) / 2) : old;
          const item = {
            id: null, currency: it.currency || "EUR", temp_uuid: uuid, title: t100(it.title), description: it.description, brand_id: it.brand_id, brand: it.brand_dto?.title || "",
            catalog_id: it.catalog_id, isbn: it.isbn || null, is_unisex: !!it.is_unisex, ai_photo: !!it.ai_photo, price, package_size_id: it.package_size_id,
            shipment_prices: { domestic: null, international: null }, color_ids: [it.color1_id, it.color2_id].filter(Boolean),
            assigned_photos: ids.map((x) => ({ id: x, orientation: 0 })), measurement_length: it.measurement_length ?? null, measurement_width: it.measurement_width ?? null,
            item_attributes: it.item_attributes || [], manufacturer: it.manufacturer ?? null, manufacturer_labelling: it.manufacturer_labelling ?? null,
          };
          const r = await V("/item_upload/items", { method: "POST", json: { item, push_up: false, parcel: null, upload_session_id: uuid }, headers: { "X-Upload-Form": "true" } });
          if (!(r.item?.id ?? r.id)) throw new Error("nouvelle annonce non confirmée : l'ancienne est conservée");
          let gone = false;
          for (const w of [2000, 4000, 8000]) {
            await sleep(w);
            try { await V(`/items/${id}/delete`, { method: "POST" }); } catch (e) { if (!/404/.test(e.message)) continue; }
            try { const x = (await V(`/item_upload/items/${id}`)).item; gone = !x || x.is_closed || x.is_hidden; } catch (e) { gone = /404/.test(e.message); }
            if (gone) break;
          }
          say(out, gone ? `✅ Republiée${k ? " à " + eur(price) : ""}` : "⚠️ Nouvelle annonce en ligne, mais l'ancienne n'a pas pu être supprimée : supprime-la à la main.", gone ? "ok" : "err");
          pcLog({ kind: "repost", title: "Annonce republiée depuis le téléphone", detail: `${it.title} · ${eur(price)}${gone ? "" : " (ancienne à supprimer)"}` });
          sel.delete(id);
        } catch (e) { if (/^NOVA_HALT/.test(e.message)) { say(out, "⏸ " + e.message.slice(10), "err"); break; } say(out, "❌ " + e.message, "err"); }
        if (++nDone % 5 === 0 && sel.size) { say(out, "☕ Petite pause pour rester discret…"); await sleep(2e4 + Math.random() * 2e4); }
      }
      busy = false; say(out, "Terminé.");
    };
  }

  /* ----- Favoris ----- */
  const DEF_TPL = "Bonjour {pseudo},\nMerci d'avoir mis en favori mon article {article} !\nJe te le propose à {prix_remise} € au lieu de {prix} € ({remise} de remise).\nEnvoi rapide et soigné, n'hésite pas si tu as une question !";
  function favMsg(s, f, it) {
    const d = Number(s.favDiscount ?? 10) || 0, n = Number(it.price) || 0, eurMode = s.favDiscountType === "eur";
    const step = n < 15 ? 0.1 : n <= 25 ? 0.5 : 1;
    let c = Math.round(Math.max(eurMode ? n - d : n * (1 - d / 100), n / 2) / step) * step;
    c = Math.round(100 * Math.min(c, n - step)) / 100; if (c < 1 || c >= n) c = null;
    const pr = (x) => (Number.isInteger(x) ? String(x) : x.toFixed(2).replace(".", ","));
    return {
      body: (s.favTemplate || DEF_TPL).replaceAll("{pseudo}", f.pseudo).replaceAll("{article}", it.title.replace(/\s*\(#[A-Z]{1,4}\d+\)\s*$/i, "")).replaceAll("{prix}", pr(n))
        .replaceAll("{prix_remise}", c == null ? pr(n) : pr(c)).replaceAll("{remise}", eurMode ? `${d} €` : `${d} %`),
      offer: s.favOffer === false ? null : c,
    };
  }
  async function favorites(pages = 3) {
    const out = [];
    for (let p = 1; p <= pages; p++) {
      const r = await V(`https://api.vinted.fr/inbox-notifications/v1/notifications?page=${p}&per_page=20`);
      for (const a of r.notifications || []) {
        if (a.entry_type !== 20) continue;
        const q = new URL(String(a.link || "").replace(/^[a-z]+:\/\//, "https://x/")).searchParams;
        out.push({ itemId: Number(q.get("item_id") || a.subject_id), userId: Number(q.get("user_id")), pseudo: String(a.body || "").split(" ")[0], date: a.updated_at });
      }
      if (!r.pagination || p >= r.pagination.total_pages) break;
    }
    return out.filter((f) => f.itemId && f.userId);
  }
  function viewFav() {
    const list = h("div"), out = logBox(), sel = new Map();
    const goBtn = h("button", { className: "btn", textContent: "Envoyer à la sélection", disabled: true });
    main.append(h("div", { className: "muted", textContent: "Les personnes qui ont mis un de tes articles en favori et que Nova n'a pas encore contactées. Message + offre selon tes réglages Nova." }), h("div", { style: "height:8px" }), list, h("div", { className: "bar" }, goBtn), out);
    list.append(h("div", { className: "muted", textContent: "Chargement des favoris…" }));
    (async () => {
      const s = st.sess ? await settings().catch(() => ({})) : {};
      const done = new Set(st.sess ? (await backup().catch(() => ({}))).favContacted || [] : []);
      const items = new Map((await wardrobe()).map((i) => [i.id, { id: i.id, title: i.title, price: Number(i.price?.amount ?? i.price), photo: i.photos?.[0]?.thumbnails?.[0]?.url || i.photos?.[0]?.url || "" }]));
      const seen = new Set();
      const favs = (await favorites()).filter((f) => items.has(f.itemId) && !done.has(`${f.itemId}-${f.userId}`) && !seen.has(`${f.itemId}-${f.userId}`) && seen.add(`${f.itemId}-${f.userId}`));
      if (!favs.length) return list.replaceChildren(h("div", { className: "card", textContent: "🎉 Personne à contacter pour l'instant." }));
      list.replaceChildren(...favs.map((f) => {
        const it = items.get(f.itemId), m = favMsg(s, f, it);
        const cb = h("input", { type: "checkbox", onchange: () => { cb.checked ? sel.set(f, { it, m }) : sel.delete(f); goBtn.disabled = !sel.size; goBtn.textContent = `Envoyer à la sélection (${sel.size})`; } });
        return h("label", { className: "card row" }, cb, h("img", { src: it.photo }),
          h("div", { className: "grow" }, h("div", { textContent: `@${f.pseudo} · ${it.title}` }), h("div", { className: "muted", textContent: m.offer ? `Offre ${eur(m.offer)} au lieu de ${eur(it.price)}` : "Message sans offre" })));
      }));
    })().catch((e) => list.replaceChildren(h("div", { className: "err", textContent: "❌ " + e.message })));
    goBtn.onclick = async () => {
      if (busy || !sel.size) return;
      busy = true; goBtn.disabled = true;
      const u = await me(), sent = [];
      let nDone = 0;
      for (const [f, { it, m }] of [...sel]) {
        try {
          // 1.30.15 : nouvelle messagerie Vinted (15/12/2026) ; l'ancienne seulement si la nouvelle n'existe pas (404)
          let c, conv, nouv = true;
          try {
            const r = await V(MSGN + "/inquiries", { method: "POST", json: { item_ids: [String(f.itemId)], receiver_id: String(f.userId) } });
            c = { id: r.conversation_id, transaction: r.transaction_id ? { id: r.transaction_id } : null };
            if (!c.id) throw new Error("conversation non créée");
            const cv = await V(MSGN + "/conversations/" + c.id);
            conv = { messages: (cv.messages || []).map((x) => x.data || {}) };
            if (!c.transaction && cv.data?.transaction_id) c.transaction = { id: cv.data.transaction_id };
          } catch (e) {
            if (!/\[404\]/.test(e.message)) throw e;
            nouv = false;
            c = (await V("/conversations", { method: "POST", json: { initiator: "seller_enters_notification", item_id: f.itemId, opposite_user_id: f.userId } })).conversation;
            if (!c?.id) throw new Error("conversation non créée");
            conv = c.messages ? c : (await V("/conversations/" + c.id)).conversation || {};
          }
          if ((conv.messages || []).some((x) => ["message", "offer_message"].includes(x.entity_type) && x.entity?.user_id === u.id)) { say(out, `⏭ @${f.pseudo} : déjà contacté`); sent.push(`${f.itemId}-${f.userId}`); sel.delete(f); continue; }
          if (nouv) await V(`${MSGN}/conversations/${c.id}/replies`, { method: "POST", json: { content: m.body, photo_temp_uuids: [], is_personal_data_sharing_check_skipped: false } });
          else await V(`/conversations/${c.id}/replies`, { method: "POST", json: { reply: { body: m.body, photo_temp_uuids: [], is_personal_data_sharing_check_skipped: false } } });
          let off = false;
          if (m.offer && c.transaction?.id) { try { await V(`/transactions/${c.transaction.id}/offers`, { method: "POST", json: { offer: { price: Number(m.offer).toFixed(2), currency: "EUR" } } }); off = true; } catch {} }
          say(out, `✅ @${f.pseudo} : message${off ? " + offre " + eur(m.offer) : ""}`, "ok");
          sent.push(`${f.itemId}-${f.userId}`); sel.delete(f);
        } catch (e) { if (/^NOVA_HALT/.test(e.message)) { say(out, "⏸ " + e.message.slice(10), "err"); break; } say(out, `❌ @${f.pseudo} : ${e.message}`, "err"); }
        if (++nDone % 5 === 0 && sel.size) { say(out, "☕ Petite pause pour rester discret…"); await sleep(2e4 + Math.random() * 2e4); }
      }
      if (sent.length && st.sess) {
        await addContacted(sent);
        pcLog({ kind: "fav", title: `${sent.length} message${sent.length > 1 ? "s" : ""} aux favoris depuis le téléphone`, detail: "", contacted: sent });
      }
      busy = false; say(out, "Terminé.");
    };
  }

  /* ---------- ouverture / fermeture ---------- */
  let shown = false;
  function toggle() {
    shown = !shown;
    if (shown) { document.body.append(root); draw(); } else if (!busy || confirm("Nova travaille encore : fermer quand même ?")) root.remove(); else shown = true;
  }
  window.__novaM = { toggle, _V: V }; // _V : utilisé par les tests (protection anti-robot)
  toggle();
})();
