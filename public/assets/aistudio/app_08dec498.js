/* JEE Recall OS: app logic (state, 1-3-7-21 scheduler, views, Gemini quiz) */
const K = "jeeos2",
  $ = (x) => document.getElementById(x),
  E = (s) =>
    String(s == null ? "" : s).replace(
      /[&<>"]/g,
      (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c],
    );
const pd = (n) => String(n).padStart(2, "0"),
  iso = (d) =>
    d.getFullYear() + "-" + pd(d.getMonth() + 1) + "-" + pd(d.getDate()),
  T = () => iso(new Date());
const P = (s) => {
    const a = s.split("-");
    return Date.UTC(a[0], a[1] - 1, a[2]);
  },
  add = (s, n) => {
    const a = s.split("-");
    return iso(new Date(a[0], a[1] - 1, +a[2] + n));
  },
  df = (a, b) => Math.round((P(a) - P(b)) / 864e5),
  uid = () => Math.random().toString(36).slice(2, 9);
const SUB = [
    "Physics",
    "Physical Chem",
    "Organic Chem",
    "Inorganic Chem",
    "Maths",
  ],
  CH = [
    "Thermodynamics",
    "Electrostatics",
    "Kinematics",
    "Laws of Motion",
    "Rotational Motion",
    "SHM",
    "Waves",
    "Current Electricity",
    "EMI",
    "Ray Optics",
    "Modern Physics",
    "Mole Concept",
    "Chemical Equilibrium",
    "Electrochemistry",
    "Kinetics",
    "GOC",
    "Hydrocarbons",
    "Carbonyl Compounds",
    "Chemical Bonding",
    "Coordination Compounds",
    "p-Block",
    "Quadratics",
    "Complex Numbers",
    "Sequences & Series",
    "P&C",
    "Binomial",
    "Matrices",
    "Straight Lines",
    "Circles",
    "Conics",
    "Limits & Derivatives",
    "Definite Integration",
    "Differential Equations",
    "Vectors & 3D",
    "Probability",
  ];
const MC = [
    "Formula forgotten",
    "Sign / unit trap",
    "Calculation slip",
    "Misread question",
    "No derivation clarity",
  ],
  STN = ["Day 1", "Day 3", "Day 7", "Day 21", "Mastered"];
let S,
  V = "home",
  R = null,
  DK = null,
  Q = null,
  dm = "fc",
  TI;
function seed() {
  const t = T();
  return {
    sample: 1,
    key: "",
    c: [
      {
        id: uid(),
        sub: "Physics",
        ch: "Thermodynamics",
        t: "First Law & polytropic heat capacity",
        f: "ΔQ = ΔU + ΔW ; ΔU = nCvΔT\nC = Cv + R/(1−x)  for PV^x = const",
        h: "nC dT = nCv dT + P dV, and P dV = −nR dT/(x−1) from PV^x = K and PV = nRT.",
        k: 0,
        lr: add(t, -1),
        due: t,
        rc: 0,
      },
      {
        id: uid(),
        sub: "Physics",
        ch: "Electrostatics",
        t: "Field of a uniformly charged solid sphere",
        f: "E_in = kQr/R³  (r<R)\nE_out = kQ/r²  (r≥R)",
        h: "Gauss with q_enc = Q(r/R)³.",
        k: 1,
        lr: add(t, -2),
        due: t,
        rc: 0,
      },
    ],
    m: [
      {
        id: uid(),
        sub: "Physics",
        ch: "Thermodynamics",
        cn: "Carnot efficiency",
        cat: MC[1],
        what: "Used °C in η = 1 − T2/T1; mixed Physics ΔW=+PΔV with Chemistry ΔW=−PΔV.",
        rule: "Convert °C → K first. Physics: work BY gas is +ve. Chemistry: work ON gas is +ve.",
        sev: "HIGH",
      },
    ],
    log: {},
    st: { streak: 0, last: "", lm: "" },
  };
}
try {
  S = JSON.parse(localStorage.getItem(K));
} catch (e) {}
if (!S || !S.c) S = seed();
S.rt = S.rt || "20:00";
const sv = () => {
  try {
    localStorage.setItem(K, JSON.stringify(S));
  } catch (e) {}
};
const toast = (t) => {
  const e = $("ts");
  e.textContent = t;
  e.style.display = "block";
  clearTimeout(toast.h);
  toast.h = setTimeout(() => (e.style.display = "none"), 2200);
};
const om = (h) => {
    $("mb").innerHTML = h;
    $("mo").classList.add("on");
  },
  cm = () => {
    clearInterval(TI);
    $("mo").classList.remove("on");
  };
const col = (p) => (p >= 70 ? "#8ee0a3" : p >= 40 ? "#f5c97a" : "#f07f90");
const ret = (c) =>
  Math.round(
    100 * Math.exp(-Math.max(0, df(T(), c.lr)) / [1.2, 3.5, 8, 20, 60][c.k]),
  );
const brain = () =>
  S.c.length ? Math.round(S.c.reduce((a, c) => a + ret(c), 0) / S.c.length) : 0;
const due = () =>
  S.c
    .filter((c) => c.k < 4 && c.due <= T())
    .sort((a, b) => a.due.localeCompare(b.due) || a.k - b.k);
function ring(p, z, w) {
  const r = (z - w) / 2,
    c = 2 * Math.PI * r,
    h = z / 2;
  return `<svg width="${z}" height="${z}" viewBox="0 0 ${z} ${z}"><circle cx="${h}" cy="${h}" r="${r}" fill="none" stroke="rgba(255,255,255,.08)" stroke-width="${w}"/><circle cx="${h}" cy="${h}" r="${r}" fill="none" stroke="${col(p)}" stroke-width="${w}" stroke-linecap="round" stroke-dasharray="${(c * p) / 100} ${c}" transform="rotate(-90 ${h} ${h})"/><text x="${h}" y="${h + z / 14}" text-anchor="middle" fill="#EAF0FF" font-size="${z / 4.2}" font-weight="800" font-family="Plus Jakarta Sans,sans-serif">${p}%</text></svg>`;
}
const tl = (c) =>
  `<div class="tl">${[0, 1, 2, 3].map((i) => `<i class="${c.k > i ? "d" : c.k === i ? "c" : ""}"></i>`).join("")}</div>`;
function bump() {
  const t = T(),
    s = S.st;
  if (s.last !== t) {
    s.streak = s.last === add(t, -1) ? s.streak + 1 : 1;
    s.last = t;
  }
  S.log[t] = (S.log[t] || 0) + 1;
}
function go(v) {
  V = v;
  R = null;
  DK = null;
  render();
}
const NAV = [
  ["home", "home-outline", "Home"],
  ["vault", "library-outline", "Vault"],
  ["mist", "warning-outline", "Trap Diary"],
  ["drill", "flash-outline", "Drill"],
  ["play", "book-outline", "Playbook"],
];
function side(o) {
  $("side").classList.toggle("open", !!o);
  $("ov").classList.toggle("active", !!o);
}
function render() {
  $("sn").innerHTML = NAV.map(
    (x) =>
      `<div class="nav-item ${V === x[0] ? "active" : ""}" onclick="go('${x[0]}');side(0)"><ion-icon name="${x[1]}"></ion-icon>${x[2]}</div>`,
  ).join("");
  $("m").innerHTML = R
    ? rRev()
    : { home: rHome, vault: rVault, mist: rMist, drill: rDrill, play: rPlay }[
        V
      ]();
  sv();
  $("cnt").scrollTo(0, 0);
}
function rHome() {
  const d = due(),
    b = brain(),
    t = T(),
    s = S.st,
    risk = S.c
      .filter((c) => c.k < 4)
      .sort((a, b) => ret(a) - ret(b))
      .slice(0, 4),
    sun = new Date().getDay() === 0;
  const msg = !S.c.length
    ? "Log your first concept right after a lecture, within minutes. That’s when memory is made."
    : b >= 70
      ? "Your memory is strong. Stay ahead of the curve."
      : b >= 40
        ? "Memory is fading in places. A short review now is cheap; later it’s expensive."
        : "Much of what you logged is slipping. Review now and you’ll rebuild it in minutes.";
  let h = `${S.sample ? '<div class="pl">Sample data · clear in ⚙</div>' : ""}<div class="g hero">${ring(b, 112, 11)}<div><div class="sm mu">BRAIN RETENTION · estimated</div><div style="margin:4px 0 8px">${msg}</div><div class="sm mu">🔥 ${s.last === t || s.last === add(t, -1) ? s.streak : 0}-day streak · ${S.c.length} concepts</div></div></div>`;
  h += d.length
    ? `<div class="g"><h3>${d.length} review${d.length > 1 ? "s" : ""} due</h3><p class="mu sm">About ${Math.max(2, d.length * 2)} minutes. Recall first, then check.</p><div class="r"><button class="pri" onclick="stR()">Begin review →</button></div></div>`
    : `<div class="g"><h3>All caught up ✓</h3><p class="mu sm">Learned something new today? Capture it now with +.</p></div>`;
  if (S.c.length)
    h += `<div class="g"><h3>📅 Phone reminders</h3><p class="mu sm" style="margin:6px 0">Add every upcoming 1-3-7-21 review to your calendar so your phone reminds you, even when this app is closed.</p><label>Remind me at</label><input type="time" id="rtm" value="${S.rt}"><div class="r"><button class="vi" onclick="cal(S.c.map(c=>c.id),'rtm')">Add all to calendar</button></div></div>`;
  if (s.lm !== t)
    h += `<div class="g" style="border-color:rgba(251,191,36,.45)"><h3 style="color:var(--am)">Any trap today?</h3><p class="mu sm">Each wrong answer logged now is a mark saved later.</p><div class="r"><button class="am" onclick="fM()">+ Log a mistake</button></div></div>`;
  if (sun)
    h += `<div class="g" style="border-color:rgba(139,92,246,.5)"><h3>Sunday trap review</h3><div class="r"><button class="vi" onclick="stD('m')">Start flashcards</button></div></div>`;
  if (risk.length)
    h +=
      `<h3 style="margin:16px 0 8px">Fading fastest</h3>` +
      risk
        .map((c) => {
          const p = ret(c);
          return `<div class="g" style="padding:12px"><div style="display:flex;justify-content:space-between;gap:8px"><b>${E(c.t)}</b><b style="color:${col(p)}">${p}%</b></div><div class="mu sm">${E(c.ch)} · ${STN[c.k]} · next ${c.due <= t ? "today" : c.due.slice(5)}</div><div class="bar"><i style="width:${p}%;background:${col(p)}"></i></div></div>`;
        })
        .join("");
  h += `<h3 style="margin:16px 0 0">Last 28 days</h3><div class="hm">${Array.from(
    { length: 28 },
    (_, i) => {
      const n = S.log[add(t, i - 27)] || 0;
      return `<i style="${n ? "background:rgba(142,224,163," + Math.min(1, 0.3 + n * 0.2) + ")" : ""}"></i>`;
    },
  ).join("")}</div>`;
  return h;
}
function stR() {
  R = { q: due().map((c) => c.id), i: 0, ph: 0, n: 0 };
  render();
}
function rRev() {
  if (R.i >= R.q.length)
    return `<div class="g" style="text-align:center"><div style="font-size:48px">✨</div><div class="big">${R.n} reviewed</div><p class="mu">Each recall just flattened your forgetting curve.</p><div class="r"><button class="pri" onclick="go('home')">Done</button></div></div>`;
  const c = S.c.find((x) => x.id === R.q[R.i]),
    gap = [2, 4, 14][c.k];
  let h = `<div class="bar" style="margin-bottom:14px"><i style="width:${(R.i / R.q.length) * 100}%;background:var(--em)"></i></div><div class="g"><span class="pl">${E(c.sub)}</span><span class="pl">${E(c.ch)}</span><span class="pl" style="color:var(--am)">${STN[c.k]} review</span><div class="big">${E(c.t)}</div>`;
  if (!R.ph)
    h += `<p class="mu sm">Close your eyes for 10 seconds. Then write everything you remember. Effort now is what builds the memory.</p><textarea placeholder="Formula, derivation, sign conventions…"></textarea><div class="r"><button class="pri" onclick="R.ph=1;render()">Reveal &amp; check</button></div>`;
  else
    h += `<label>Formula / notes</label><div class="f">${E(c.f) || "—"}</div><label>Why it works</label><div class="f">${E(c.h) || "—"}</div><p class="mu sm" style="margin-top:12px">How did your recall compare?</p><div class="r"><button class="ro" onclick="gr(0)">Forgot<br><span class="sm">restart · tomorrow</span></button><button class="am" onclick="gr(1)">Shaky<br><span class="sm">again tomorrow</span></button><button class="ok" onclick="gr(2)">Nailed it<br><span class="sm">${c.k >= 3 ? "mastered 🏆" : "in " + gap + " days"}</span></button></div>`;
  return h + "</div>";
}
function gr(g) {
  const c = S.c.find((x) => x.id === R.q[R.i]),
    t = T();
  c.lr = t;
  if (g === 0) {
    c.k = 0;
    c.due = add(t, 1);
    c.rc++;
    R.n++;
    bump();
    R.i++;
    R.ph = 0;
    render();
    om(
      `<h3>Log what you forgot?</h3><p class="mu sm" style="margin:6px 0">A one-line trap note makes it far less likely to repeat.</p><div class="r"><button class="am" onclick="fM({sub:'${c.sub}',ch:'${E(c.ch).replace(/'/g, "")}',cn:'${E(c.t).replace(/'/g, "")}',cat:0})">Log it</button><button onclick="cm()">Skip</button></div>`,
    );
    return;
  }
  if (g === 1) c.due = add(t, 1);
  else {
    c.k++;
    c.due = c.k >= 4 ? "" : add(t, [0, 2, 4, 14][c.k]);
  }
  R.n++;
  bump();
  R.i++;
  R.ph = 0;
  render();
}
function rVault() {
  const q = (rVault.q || "").toLowerCase(),
    l = S.c.filter((c) => !q || (c.t + c.ch + c.f).toLowerCase().includes(q));
  return `<h2>Vault</h2><input placeholder="Search concepts…" value="${E(rVault.q || "")}" oninput="rVault.q=this.value;rVl()"><div id="vl" style="margin-top:12px">${vl(l)}</div>`;
}
const vl = (l) =>
  l.length
    ? l
        .map((c) => {
          const p = ret(c);
          return `<details class="g"><summary><span style="color:${col(p)}">● ${p}%</span> &nbsp;${E(c.t)}</summary><div class="mu sm" style="margin-top:6px">${E(c.sub)} · ${E(c.ch)} · ${STN[c.k]}${c.rc ? " · forgot ×" + c.rc : ""}</div>${tl(c)}<div class="f">${E(c.f)}</div><div class="f">${E(c.h)}</div><div class="r"><button class="vi" onclick="cal(['${c.id}'])">📅 Calendar</button><button class="ro" onclick="if(confirm('Delete?')){S.c=S.c.filter(x=>x.id!=='${c.id}');render()}">Delete</button></div></details>`;
        })
        .join("")
    : '<div class="g mu">Nothing here yet. Tap + to capture a concept.</div>';
function rVl() {
  const q = rVault.q.toLowerCase();
  $("vl").innerHTML = vl(
    S.c.filter((c) => (c.t + c.ch + c.f).toLowerCase().includes(q)),
  );
}
function fC() {
  om(
    `<h3>Capture while it’s fresh</h3><p class="mu sm">Under 30 seconds. Your own words beat copied notes.</p><label>Subject</label><select id="a1">${SUB.map((x) => `<option>${x}</option>`).join("")}</select><label>Chapter</label><input id="a2" list="dl"><datalist id="dl">${CH.map((x) => `<option value="${E(x)}">`).join("")}</datalist><label>Concept</label><input id="a3" placeholder="e.g. Work done in adiabatic process"><label>Core formula</label><textarea id="a4"></textarea><label>The “why” in one line</label><textarea id="a5" style="min-height:56px" placeholder="How would you derive it in 10 seconds?"></textarea><div class="r"><button class="pri" onclick="sC()">Save · start schedule</button><button onclick="cm()">Cancel</button></div>`,
  );
}
function sC() {
  const t = $("a3").value.trim();
  if (!t) {
    toast("Name the concept");
    return;
  }
  S.sample = 0;
  const c = {
    id: uid(),
    sub: $("a1").value,
    ch: $("a2").value.trim() || "General",
    t,
    f: $("a4").value,
    h: $("a5").value,
    k: 0,
    lr: T(),
    due: add(T(), 1),
    rc: 0,
  };
  S.c.push(c);
  bump();
  sv();
  om(
    `<h3>Now lock it in</h3><p class="mu sm">Close your eyes and replay the concept in your mind, slowly. Breathe with the circle.</p><div class="br"></div><div class="tm" id="rt">2:00</div><label>Remind me at</label><input type="time" id="rtm2" value="${S.rt}"><button class="vi" style="width:100%;margin-top:10px" onclick="cal(['${c.id}'],'rtm2')">📅 Add 1-3-7-21 reminders to calendar</button><div class="r"><button class="pri" onclick="tm('rt',120)">Start 2-minute replay</button><button onclick="cm();render()">Skip</button></div>`,
  );
}
function tm(id, s, cb) {
  clearInterval(TI);
  let r = s;
  const e = $(id),
    p = () => (e.textContent = Math.floor(r / 60) + ":" + pd(r % 60));
  p();
  TI = setInterval(() => {
    r--;
    p();
    if (r <= 0) {
      clearInterval(TI);
      chime();
      if (cb) cb();
      else toast("Done ✓");
    }
  }, 1000);
}
function chime() {
  try {
    const a = new (window.AudioContext || window.webkitAudioContext)(),
      o = a.createOscillator(),
      g = a.createGain();
    o.connect(g);
    g.connect(a.destination);
    o.frequency.value = 880;
    g.gain.setValueAtTime(0.3, a.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + 1.2);
    o.start();
    o.stop(a.currentTime + 1.2);
  } catch (e) {}
}
function rMist() {
  const hi = S.m.filter((x) => x.sev === "HIGH").length;
  return (
    `<h2>Trap Diary</h2><p class="mu sm">${S.m.length} logged · ${hi} high risk</p><div class="r" style="margin-bottom:14px"><button class="am" onclick="fM()">+ Log trap</button><button class="vi" onclick="stD('m')">Flashcard review</button></div>` +
    (S.m.length
      ? S.m
          .map(
            (x) =>
              `<div class="g"><span class="pl">${E(x.sub)}</span><span class="pl">${E(x.ch)}</span><span class="pl">${E(x.cat)}</span><span class="pl" style="color:${x.sev === "HIGH" ? "var(--ro)" : x.sev === "MED" ? "var(--am)" : "var(--em)"}">${x.sev}</span><p style="margin-top:6px">${E(x.what)}</p><p style="color:var(--em);font-weight:600;margin-top:6px">→ ${E(x.rule)}</p><div class="r"><button onclick="cy('${x.id}')">Change risk</button><button onclick="S.m=S.m.filter(m=>m.id!=='${x.id}');render()">Delete</button></div></div>`,
          )
          .join("")
      : '<div class="g mu">No traps yet. Every wrong answer is gold.</div>')
  );
}
function cy(i) {
  const x = S.m.find((m) => m.id === i);
  x.sev = { HIGH: "MED", MED: "FIXED", FIXED: "HIGH" }[x.sev];
  render();
}
function fM(p) {
  p = p || {};
  om(
    `<h3>Log a trap</h3><label>Subject</label><select id="b1">${SUB.map((x) => `<option ${p.sub === x ? "selected" : ""}>${x}</option>`).join("")}</select><label>Chapter</label><input id="b2" value="${p.ch || ""}" list="dl"><datalist id="dl">${CH.map((x) => `<option value="${E(x)}">`).join("")}</datalist><label>Concept</label><input id="b3" value="${p.cn || ""}"><label>Type</label><select id="b4">${MC.map((x, i) => `<option ${p.cat === i ? "selected" : ""}>${x}</option>`).join("")}</select><label>What went wrong</label><textarea id="b5"></textarea><label>Golden rule</label><textarea id="b6" style="min-height:56px"></textarea><div class="r"><button class="pri" onclick="sM()">Save</button><button onclick="cm()">Cancel</button></div>`,
  );
}
function sM(x) {
  const w = $("b5").value.trim();
  if (!w) {
    toast("Say what went wrong");
    return;
  }
  S.sample = 0;
  S.m.push({
    id: uid(),
    sub: $("b1").value,
    ch: $("b2").value || "General",
    cn: $("b3").value,
    cat: $("b4").value,
    what: w,
    rule: $("b6").value,
    sev: "HIGH",
  });
  S.st.lm = T();
  cm();
  toast("Trap saved ✓");
  render();
}
function shuf(a) {
  a = a.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = (Math.random() * (i + 1)) | 0;
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
function stD(m) {
  let it = S.m.filter((x) => x.sev !== "FIXED").map((x) => ({ k: "m", x }));
  if (m !== "m") {
    const g = {};
    shuf([...S.c.map((x) => ({ k: "c", x })), ...it]).forEach((o) =>
      (g[o.x.ch] = g[o.x.ch] || []).push(o),
    );
    const ks = shuf(Object.keys(g));
    it = [];
    for (let go = 1; go; ) {
      go = 0;
      ks.forEach((k) => {
        if (g[k].length) {
          it.push(g[k].shift());
          go = 1;
        }
      });
    }
    it = it.slice(0, 5);
  }
  if (!it.length) {
    toast("Add something first");
    return;
  }
  DK = { it, i: 0, s: 0, ok: 0 };
  V = m === "m" ? "mist" : "drill";
  dm = "fc";
  render();
}
function rDrill() {
  const sg = `<div class="sg"><button class="${dm === "fc" ? "on" : ""}" onclick="dm='fc';render()">Mixed cards</button><button class="${dm === "ai" ? "on" : ""}" onclick="dm='ai';render()">✨ AI quiz</button></div>`;
  if (dm === "ai")
    return '<h2 style="margin-bottom:10px">Drill</h2>' + sg + rAI();
  if (!DK)
    return `<h2 style="margin-bottom:10px">Drill</h2>${sg}<div class="g"><h3>Interleaved recall</h3><p class="mu sm" style="margin:6px 0">5 cards from your own concepts and traps, shuffled across chapters so each one forces you to identify the topic. That’s how the exam feels.</p><div class="r"><button class="pri" onclick="stD()">Start</button></div></div>`;
  return (
    (V === "drill" ? '<h2 style="margin-bottom:10px">Drill</h2>' : "") + rDk()
  );
}
function rDk() {
  const d = DK;
  if (d.i >= d.it.length)
    return `<div class="g" style="text-align:center"><div class="big">${d.ok} / ${d.it.length} remembered</div><p class="mu">Misses are your next targets.</p><div class="r"><button class="pri" onclick="DK=null;go('home')">Done</button></div></div>`;
  const o = d.it[d.i],
    x = o.x,
    m = o.k === "m";
  let h = `<div class="mu sm" style="margin-bottom:8px">Card ${d.i + 1}/${d.it.length}</div><div class="g"><span class="pl">${E(x.sub)}</span><span class="pl">${E(x.ch)}</span><div class="big">${m ? "Trap in " + E(x.cn || x.ch) : E(x.t)}</div><p class="mu sm">${m ? "What was the trap, and what’s your rule?" : "Write the formula and derivation from memory."}</p>`;
  if (!d.s)
    h += `<div class="r"><button class="pri" onclick="DK.s=1;render()">Reveal</button></div>`;
  else
    ((h += m
      ? `<div class="f">${E(x.what)}</div><div class="f" style="color:var(--em)">${E(x.rule)}</div>`
      : `<div class="f">${E(x.f)}</div><div class="f">${E(x.h)}</div>`),
      (h += `<div class="r"><button class="ro" onclick="dr(0)">${m ? "Still tricky" : "Missed"}</button><button class="ok" onclick="dr(1)">${m ? "Fixed ✓" : "Got it ✓"}</button></div>`));
  return h + "</div>";
}
function dr(k) {
  const o = DK.it[DK.i];
  if (k) {
    DK.ok++;
    if (o.k === "m") o.x.sev = "FIXED";
  } else if (o.k === "m") o.x.sev = "HIGH";
  DK.i++;
  DK.s = 0;
  render();
}
function rAI() {
  if (!Q)
    return `<div class="g"><h3>Gemini mixed quiz</h3><p class="mu sm" style="margin:6px 0">5 JEE-style MCQs built from your chapters and traps. Needs a free key from Google AI Studio and an online browser. Works when this file is opened directly.</p><label>Gemini API key</label><input type="password" placeholder="Paste key…" value="${E(S.key)}" onchange="S.key=this.value.trim();sv()"><div class="r"><button class="vi" onclick="gQ()">Generate quiz</button></div></div>`;
  if (Q.load)
    return '<div class="g" style="text-align:center"><div class="br"></div><p class="mu">Writing questions from your weak spots…</p></div>';
  if (Q.err)
    return `<div class="g"><p>Couldn’t generate (check key, connection or rate limit).</p><div class="r"><button class="vi" onclick="gQ()">Retry</button><button onclick="Q=null;render()">Back</button></div></div>`;
  if (Q.i >= Q.qs.length)
    return `<div class="g" style="text-align:center"><div class="big">${Q.sc} / ${Q.qs.length * 4}</div><p class="mu">+4 correct, −1 wrong.</p><div class="r"><button class="pri" onclick="Q=null;render()">Done</button></div></div>`;
  const q = Q.qs[Q.i];
  return (
    `<div class="g"><span class="pl">${E(q.chapter)}</span><div class="big" style="font-size:17px">${E(q.q)}</div>` +
    q.opts
      .map(
        (o, i) =>
          `<button class="op ${Q.a != null ? (i === q.ans ? "ok" : i === Q.a ? "ro" : "") : ""}" ${Q.a != null ? "disabled" : ""} onclick="qa(${i})">${"ABCD"[i]}. ${E(o)}</button>`,
      )
      .join("") +
    (Q.a != null
      ? `<div class="f">${E(q.sol)}</div><div class="f" style="color:var(--am)">⚠ ${E(q.trap)}</div><div class="r"><button class="am" onclick="qt()">Log this trap</button><button class="pri" onclick="Q.i++;Q.a=null;render()">Next →</button></div>`
      : "") +
    "</div>"
  );
}
function qa(i) {
  Q.a = i;
  Q.sc += i === Q.qs[Q.i].ans ? 4 : -1;
  render();
}
function qt() {
  const q = Q.qs[Q.i];
  S.m.push({
    id: uid(),
    sub: q.subject || "Physics",
    ch: q.chapter,
    cn: "",
    cat: MC[1],
    what: q.trap,
    rule: q.sol,
    sev: "HIGH",
  });
  S.st.lm = T();
  toast("Saved to Trap Diary ✓");
}
async function gQ() {
  if (!S.key) {
    toast("Add your Gemini key first");
    return;
  }
  Q = { load: 1 };
  render();
  const ctx = JSON.stringify(
      S.c.slice(0, 10).map((c) => ({ s: c.sub, ch: c.ch, t: c.t })),
    ),
    ms = JSON.stringify(
      S.m
        .filter((x) => x.sev !== "FIXED")
        .slice(0, 6)
        .map((x) => ({ ch: x.ch, trap: x.what })),
    );
  const pr = `You are an elite JEE Main & Advanced professor. Write exactly 5 MCQs mixing different chapters so consecutive questions differ (interleaving). Concepts: ${ctx}. Past traps to exploit: ${ms}. Distractors must be realistic student errors. Use plain Unicode for maths (no LaTeX, no dollar signs). Return ONLY a JSON array of 5 objects: {"subject":"","chapter":"","q":"","opts":["","","",""],"ans":0,"sol":"step-by-step from the root equation","trap":"common trap"}`;
  try {
    const r = await fetch(
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=" +
        encodeURIComponent(S.key),
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          contents: [{ parts: [{ text: pr }] }],
          generationConfig: {
            responseMimeType: "application/json",
            temperature: 0.7,
          },
        }),
      },
    );
    const j = await r.json();
    const qs = JSON.parse(
      j.candidates[0].content.parts[0].text.replace(/```json|```/g, ""),
    ).slice(0, 5);
    if (!qs.length) throw 0;
    Q = { qs, i: 0, a: null, sc: 0 };
  } catch (e) {
    Q = { err: 1 };
  }
  render();
}
function rPlay() {
  const L = [
    "Derive, don’t memorise: one root equation beats twelve formulas.",
    "Interleave 3 chapters in one set to train topic recognition.",
    "Closed-book first: blank paper, then fill gaps with a red pen.",
    "Pair every equation with a sketch (two memory routes).",
    "Replay for 2 minutes after studying, and protect 7 hours of sleep.",
    "Log every wrong answer. “Silly mistakes” repeat until written down.",
  ];
  return `<h2>Playbook</h2><div class="g"><h3>Why you forget</h3><svg viewBox="0 0 320 160" width="100%"><path d="M30 10V135H310" stroke="rgba(255,255,255,.15)" fill="none"/><path d="M30 12C45 60 65 80 86 86S160 108 190 114 260 124 300 128" fill="none" stroke="#f07f90" stroke-width="2" stroke-dasharray="5 4"/><path d="M30 12 86 86 90 18 140 62 144 18 215 52 219 17 300 30" fill="none" stroke="#8ee0a3" stroke-width="2.5"/><g fill="#8B97B5" font-size="9"><text x="30" y="150">D0</text><text x="82" y="150">D1</text><text x="140" y="150">D3</text><text x="212" y="150">D7</text><text x="290" y="150">D21</text></g></svg><p class="mu sm">Red: passive lectures, ~10% left by day 21. Green: recall at 1-3-7-21 resets memory each time, and it flattens.</p></div><div class="g">${L.map((x) => `<p style="margin-bottom:8px">✦ ${x}</p>`).join("")}</div><div class="g"><h3>10-minute closed-book test</h3><div class="tm" id="ct">10:00</div><div class="r"><button class="pri" onclick="tm('ct',600,()=>toast('Time! Check with a red pen'))">Start</button><button onclick="clearInterval(TI);$('ct').textContent='10:00'">Reset</button></div><textarea style="min-height:110px;margin-top:12px" placeholder="Write what you recall…"></textarea></div>`;
}

function cal(ids, el) {
  const tm = (el && $(el) ? $(el).value : S.rt) || "20:00";
  S.rt = tm;
  sv();
  const hm = tm.replace(":", "") + "00",
    z = (x) => x.replace(/-/g, ""),
    q = (x) =>
      String(x || "")
        .replace(/[\\;,]/g, "\\$&")
        .replace(/\n/g, "\\n"),
    TIPS = [
      "Close your notes. Write the formula and derivation from memory, then check.",
      "Solve 10-15 fresh questions on this topic.",
      "Mix it with 2 other chapters in a timed set.",
      "Teach it aloud for 2 minutes, then do 5 PYQs.",
    ],
    ev = [];
  ids.forEach((id) => {
    const c = S.c.find((x) => x.id === id);
    if (!c || c.k >= 4 || !c.due) return;
    let d = c.due;
    for (let i = c.k; i < 4; i++) {
      ev.push(
        "BEGIN:VEVENT",
        "UID:" + c.id + "-" + i + "@jee-recall",
        "DTSTAMP:" + new Date().toISOString().replace(/[-:]|\.\d+/g, ""),
        "DTSTART:" + z(d) + "T" + hm,
        "DURATION:PT15M",
        "SUMMARY:" + q("Recall (" + STN[i] + "): " + c.t),
        "DESCRIPTION:" + q(c.ch + ". " + TIPS[i]),
        "BEGIN:VALARM",
        "ACTION:DISPLAY",
        "DESCRIPTION:Recall time",
        "TRIGGER:PT0M",
        "END:VALARM",
        "END:VEVENT",
      );
      if (i < 3) d = add(d, [2, 4, 14][i]);
    }
  });
  if (!ev.length) {
    toast("Nothing to schedule");
    return;
  }
  const txt = [
      "BEGIN:VCALENDAR",
      "VERSION:2.0",
      "PRODID:-//JEE Recall OS//EN",
      "CALSCALE:GREGORIAN",
      ...ev,
      "END:VCALENDAR",
    ].join("\r\n"),
    a = document.createElement("a");
  a.href = URL.createObjectURL(new Blob([txt], { type: "text/calendar" }));
  a.download = "jee-recall-reminders.ics";
  a.click();
  toast("Open the downloaded file to add reminders");
}
function fD() {
  om(
    `<h3>Data</h3><p class="mu sm" style="margin:6px 0">Stored only in this browser.</p><div class="r"><button class="pri" onclick="ex()">Export</button><button onclick="$('im').click()">Import</button><button class="ro" onclick="if(confirm('Erase all data?')){S=seed();S.sample=0;S.c=[];S.m=[];cm();render()}">Clear all</button></div><input type="file" id="im" accept=".json" style="display:none" onchange="im(this.files[0])">`,
  );
}
function ex() {
  const a = document.createElement("a");
  a.href = "data:application/json," + encodeURIComponent(JSON.stringify(S));
  a.download = "jee-recall-" + T() + ".json";
  a.click();
}
function im(f) {
  if (!f) return;
  const r = new FileReader();
  r.onload = () => {
    try {
      const d = JSON.parse(r.result);
      if (!d.c || !d.m) throw 0;
      S = d;
      cm();
      render();
      toast("Restored ✓");
    } catch (e) {
      toast("Invalid file");
    }
  };
  r.readAsText(f);
}
render();
