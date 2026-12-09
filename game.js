(function (root) {
  const CD = typeof require !== "undefined" ? require("./clubs.js") : root.ClubData;
  const { COUNTRIES, LEAGUES, STATES, CONT } = CD;
  const FORMATIONS = {}; // todos os desenhos de 10 jogadores de linha (3 a 5 defensores, 2 a 6 meias, 1 a 4 atacantes)
  [[4,4,2],[4,3,3],[3,5,2],[4,5,1],[5,3,2],[5,4,1],[3,4,3],[4,2,4],[5,2,3],[3,6,1],[3,3,4],[4,6,0]].filter((x) => x[2] > 0).forEach((x) => (FORMATIONS[x.join("-")] = x));
  const TACTICS = ["Defensiva", "Equilibrada", "Ofensiva"];
  const FIRST = ["João","Pedro","Lucas","Gabriel","Matheus","Rafael","Bruno","Diego","Felipe","Thiago","Carlos","André","Vitor","Marcos","Leandro","Rodrigo","Gustavo","Everton","Wesley","Caio","Renan","Igor","Danilo","Paulo","Fábio","Mateo","Hugo","Luca","Jonas","Declan","Marco","Jules"];
  const LAST = ["Silva","Santos","Oliveira","Souza","Lima","Pereira","Costa","Ribeiro","Alves","Martins","Rocha","Carvalho","Gomes","Barbosa","Moreira","Araújo","Nunes","Teixeira","Cardoso","Freitas","Dias","Ramos","Pinto","Mendes","Müller","Rossi","Dupont","García","Smith","Fernández"];
  const CASH = [8000000, 3500000, 1500000];
  const FANS = [1500, 700, 300];
  const LG = {}; LEAGUES.forEach((l) => (LG[l.key] = l));
  const EU = ["ENG", "ESP", "GER", "ITA", "FRA", "POR"];
  const START_YEAR = 2027;

  const rnd = (a, b) => a + Math.random() * (b - a);
  const ri = (a, b) => Math.floor(rnd(a, b + 1));
  const pick = (arr) => arr[ri(0, arr.length - 1)];
  const clamp = (x, a, b) => Math.max(a, Math.min(b, x));
  const shuffle = (a) => a.slice().sort(() => Math.random() - 0.5);
  let PID = 1;

  function dateOf(T) {
    const d = new Date(Date.UTC(START_YEAR, 0, 1) + Math.round(T * 7) * 864e5);
    return String(d.getUTCDate()).padStart(2, "0") + "/" + String(d.getUTCMonth() + 1).padStart(2, "0") + "/" + d.getUTCFullYear() + " (" + DIAS[d.getUTCDay()] + ")";
  }
  const DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
  const yearOf = (T) => START_YEAR + Math.floor(T / 52);

  // ---- Valor de mercado <-> OVR (v153) ----
  // Fator de idade suave: o mercado cobra mais pelos jovens (potencial) e menos pelos veteranos.
  const AGE_PTS = [[17, 1.55], [19, 1.5], [22, 1.35], [25, 1.08], [27, 1], [29, 0.9], [31, 0.72], [33, 0.52], [36, 0.35], [40, 0.25]];
  function ageF(age) {
    if (age <= AGE_PTS[0][0]) return AGE_PTS[0][1];
    for (let i = 1; i < AGE_PTS.length; i++) if (age <= AGE_PTS[i][0]) { const [a0, f0] = AGE_PTS[i - 1], [a1, f1] = AGE_PTS[i]; return f0 + (f1 - f0) * (age - a0) / (a1 - a0); }
    return AGE_PTS[AGE_PTS.length - 1][1];
  }
  // Prêmio de mercado por posição (calibrado nos dados reais): atacantes e pontas custam mais que zagueiros e goleiros com a mesma qualidade.
  const POS_F = { GOL: 0.7, ZAG: 1.05, LD: 0.99, LE: 0.99, VOL: 1.04, MC: 1.1, MEI: 1.1, ME: 1.05, MD: 1.05, PD: 1.15, PE: 1.2, SA: 1.2, CA: 1.15 }; // calibrado (11/11/2026) com os 11.645 jogadores reais do elencos.json: OVR médio igualado entre posições (correção de 60%)
  // Prêmio de mercado por liga (ESTIMATIVA): os valores do Transfermarkt na Inglaterra são inflados pelo dinheiro da liga.
  const LIGA_F = { ENG1: 1.15, ENG2: 1.1 };
  const mktF = (age, sp, lkey) => ageF(age) * (POS_F[sp] || 1) * (LIGA_F[lkey] || 1);
  const ovFromValue = (value, age, sp, lkey) => Math.max(1, Math.round(40 + 15 * Math.log10(value / mktF(age, sp, lkey) / 20000)));
  function valueOf(ov, age, sp, lkey) {
    const v = 20000 * Math.pow(10, (ov - 40) / 15) * mktF(age, sp, lkey);
    return Math.round(v / 1000) * 1000;
  }
  const oldValueOf = (ov, age) => { let v = 20000 * Math.pow(10, (ov - 40) / 15); if (age <= 22) v *= 1.4; else if (age >= 32) v *= 0.5; else if (age >= 29) v *= 0.8; return v; };
  // Motor da partida (calibrado com as tabelas reais de 2025/26): divisor por liga e vantagem de mandar o jogo.
  const SIM_S = { BRA1: 40, BRA2: 40, BRA3: 40, ARG1: 40, ARG2: 40 };
  const simS = (a, b) => ((SIM_S[a.lkey] || 21) + (SIM_S[b.lkey] || 21)) / 2;
  const HOME_ADV = 1;
  function mkPlayer(pos, ov, age) {
    ov = Math.max(1, Math.round(ov)); // sem teto: só o mínimo é 1
    age = age || ri(18, 36);
    const value = valueOf(ov, age);
    const sp = pick({ GK: ["GOL"], DEF: ["ZAG", "ZAG", "LD", "LE"], MID: ["VOL", "MC", "MC", "ME", "MD", "MEI"], ATT: ["CA", "CA", "PD", "PE", "SA"] }[pos]);
    return { id: PID++, name: pick(FIRST) + " " + pick(LAST), pos, sp, ov, age, value, wage: Math.round(value / 900) };
  }
  function genSquad(base, small) {
    const plan = small ? { GK: 2, DEF: 6, MID: 6, ATT: 4 } : { GK: 3, DEF: 8, MID: 7, ATT: 5 };
    const ps = [];
    for (const pos in plan) for (let i = 0; i < plan[pos]; i++) ps.push(mkPlayer(pos, base + rnd(-9, 8) - i * 0.8));
    return ps;
  }
  function resetPid(s) {
    let m = 0;
    for (const t of Object.values(s.teams)) for (const p of t.players) m = Math.max(m, p.id);
    for (const p of s.ext || []) m = Math.max(m, p.id);
    PID = m + 1;
  }

  const avail = (p) => !(p.inj > 0) && !(p.sus > 0);
  const SLOTS = {
    DEF: { 3: ["ZAG", "ZAG", "ZAG"], 4: ["LE", "ZAG", "ZAG", "LD"], 5: ["LE", "ZAG", "ZAG", "ZAG", "LD"] },
    MID: { 3: ["VOL", "MC", "MEI"], 4: ["ME", "MC", "MC", "MD"], 5: ["ME", "VOL", "MC", "MEI", "MD"] },
    ATT: { 1: ["CA"], 2: ["CA", "SA"], 3: ["PE", "CA", "PD"] },
  };
  // Posições alternativas de cada jogador (além da principal do Transfermarkt): joga de graça nelas. Fora delas rende menos.
  const ALTS = { GOL: [], ZAG: [], LE: ["LD"], LD: ["LE"], VOL: ["MC"], MC: ["VOL", "MEI"], MEI: ["MC", "SA"], ME: ["MEI", "MC", "PE"], MD: ["MEI", "MC", "PD"], PE: ["PD", "ME"], PD: ["PE", "MD"], SA: ["CA", "MEI"], CA: ["SA"] };
  // Quem pode cobrir cada vaga quando não há o jogador exato (a posição exata sempre tem prioridade).
  const COMPAT = {}; Object.keys(ALTS).forEach((sp) => { COMPAT[sp] = [sp].concat(Object.keys(ALTS).filter((o) => ALTS[o].includes(sp))); });
  // Meia central e meia ofensivo cobrem a vaga de meia lateral na escalação automática (meia lateral é raro no Transfermarkt).
  ["ME", "MD"].forEach((sp) => { COMPAT[sp] = COMPAT[sp].concat(["MEI", "MC"].filter((x) => !COMPAT[sp].includes(x))); });
  // Variantes de vagas por quantidade de jogadores em cada setor (o goleiro é sempre 1; o resto pode inovar).
  const VARS = {
    DEF: { 3: [["ZAG", "ZAG", "ZAG"]], 4: [["LE", "ZAG", "ZAG", "LD"]], 5: [["LE", "ZAG", "ZAG", "ZAG", "LD"]] },
    MID: {
      2: [["VOL", "MC"], ["VOL", "VOL"], ["MC", "MEI"]],
      3: [["VOL", "MC", "MEI"], ["VOL", "VOL", "MEI"], ["MC", "MC", "MEI"], ["VOL", "MC", "MC"]],
      4: [["ME", "MC", "MC", "MD"], ["VOL", "MC", "MEI", "MC"], ["VOL", "VOL", "MEI", "MEI"], ["VOL", "MC", "MEI", "MEI"]],
      5: [["ME", "VOL", "MC", "MEI", "MD"], ["VOL", "MC", "MC", "MEI", "MEI"], ["VOL", "VOL", "MC", "MEI", "MEI"]],
      6: [["ME", "VOL", "VOL", "MEI", "MEI", "MD"]],
    },
    ATT: { 1: [["CA"]], 2: [["CA", "SA"], ["CA", "CA"], ["SA", "SA"]], 3: [["PE", "CA", "PD"], ["PE", "SA", "PD"], ["CA", "SA", "CA"]], 4: [["PE", "CA", "SA", "PD"], ["PE", "CA", "CA", "PD"]] },
  };
  const fitOf = (sp, slot) => (sp === slot || (ALTS[sp] || []).includes(slot) ? 1 : 0.95); // posição principal ou secundária: mantém o OVR; fora delas rende menos
  // Escolhe, para um setor, os jogadores e a variante de vagas que somam mais qualidade (ov x encaixe). Retorna {chosen, eff, miss}.
  function pickGroup(pool, out, n, pos) {
    const vs = VARS[pos][n] || [new Array(n).fill(null)];
    let best = null;
    for (const slots of vs) {
      const pairs = [];
      pool.forEach((p, pi) => slots.forEach((sl, si) => pairs.push({ pi, si, v: p.ov * (sl ? fitOf(p.sp, sl) : 1) })));
      pairs.sort((x, y) => y.v - x.v);
      const usedP = new Set(), usedS = new Set(), pick = [];
      let eff = 0, miss = 0;
      for (const q of pairs) {
        if (usedP.has(q.pi) || usedS.has(q.si)) continue;
        usedP.add(q.pi); usedS.add(q.si); pick.push(pool[q.pi]); eff += q.v;
        if (slots[q.si] && pool[q.pi].sp !== slots[q.si] && fitOf(pool[q.pi].sp, slots[q.si]) < 0.99) miss++;
        if (pick.length === n) break;
      }
      if (!best || eff > best.eff) best = { pick, eff, miss };
    }
    const chosen = best.pick.slice();
    for (const p of out) { if (chosen.length >= n) break; chosen.push(p); }
    return { chosen, eff: best.eff, miss: best.miss };
  }
  // Posição em que cada titular joga na formação (pode ser diferente da de origem): devolve { idDoJogador: "ZAG" | "VOL" | ... }
  function slotMap(ps) {
    const out = {};
    for (const pos of ["GK", "DEF", "MID", "ATT"]) {
      const grp = ps.filter((p) => p.pos === pos);
      if (!grp.length) continue;
      if (pos === "GK") { grp.forEach((p) => { out[p.id] = "GOL"; }); continue; }
      const vs = VARS[pos][grp.length] || [grp.map((p) => p.sp || ({ DEF: "ZAG", MID: "MC", ATT: "CA" })[pos])];
      let best = null;
      for (const slots of vs) {
        const pairs = [];
        grp.forEach((p, pi) => slots.forEach((sl, si) => pairs.push({ pi, si, v: p.ov * fitOf(p.sp, sl) })));
        pairs.sort((x, y) => y.v - x.v);
        const uP = new Set(), uS = new Set(), as = {}; let eff = 0;
        for (const q of pairs) { if (uP.has(q.pi) || uS.has(q.si)) continue; uP.add(q.pi); uS.add(q.si); as[grp[q.pi].id] = slots[q.si]; eff += q.v; }
        if (!best || eff > best.eff) best = { as, eff };
      }
      Object.assign(out, best.as);
    }
    return out;
  }
  // Monta o melhor onze para a formação (goleiro sempre 1; "miss" = jogadores fora de posição e fora das alternativas).
  function buildLineup(team, formation) {
    const f = FORMATIONS[formation || team.formation] || FORMATIONS["4-4-2"];
    const need = { GK: 1, DEF: f[0], MID: f[1], ATT: f[2] };
    const ids = []; let miss = 0, eff = 0;
    for (const pos in need) {
      const all = team.players.filter((p) => p.pos === pos).sort((a, b) => b.ov - a.ov);
      const pool = all.filter(avail), out = all.filter((p) => !avail(p));
      const r = pos === "GK" ? { chosen: pool.concat(out).slice(0, 1), eff: (pool[0] || { ov: 0 }).ov, miss: 0 } : pickGroup(pool, out, need[pos], pos);
      r.chosen.forEach((p) => ids.push(p.id)); miss += r.miss; eff += r.eff;
    }
    return { ids, miss, eff };
  }
  // Sem formação indicada e com a formação automática ligada (fAuto !== false), usa a melhor formação do time.
  function autoLineup(team, formation) {
    if (!formation && team.fAuto !== false) { const b = bestFormation(team); team.formation = b.f; return b.ids; }
    return buildLineup(team, formation).ids;
  }
  // Melhor formação = a que escala o onze de maior qualidade (soma de OVR com encaixe de posição), qualquer desenho.
  function bestFormation(team) {
    let best = null;
    for (const f in FORMATIONS) {
      const { ids, miss, eff } = buildLineup(team, f);
      if (!best || eff > best.score + 1e-9) best = { f, ids, score: eff, miss };
    }
    const set = new Set(best.ids);
    best.ovr = ratingsL(team.players.filter((p) => set.has(p.id))).ovr;
    return best;
  }
  function lineupPlayers(team) {
    const set = new Set(team.lineup);
    return team.players.filter((p) => set.has(p.id));
  }
  function avg(ps, d) { return ps.length ? ps.reduce((s, p) => s + p.ov, 0) / ps.length : d; }
  function ratings(team) { return ratingsL(lineupPlayers(team)); }
  const DEFSP = { GK: "GOL", DEF: "ZAG", MID: "MC", ATT: "CA" };
  function ratingsL(L0) {
    L0 = L0.map((p) => (p.mo == null ? p : { ...p, ov: p.ov + Math.max(-3, Math.min(2, (p.mo - 60) / 12)) })); // moral: insatisfeito rende menos, motivado rende mais
    // quem joga fora da posição principal e das secundárias perde OVR (mesma regra de liveReposition); com secundária mantém o OVR
    const sm = slotMap(L0), L = L0.map((p) => { const sl = sm[p.id], sp = p.sp || DEFSP[p.pos]; if (!sl || p.rp || sl === sp || (ALTS[sp] || []).includes(sl)) return p; const g = SP_GROUP[sl]; const f = g === p.pos ? 0.95 : (g === "GK" || p.pos === "GK") ? 0.6 : 0.85; return { pos: p.pos, ov: Math.max(1, Math.round(p.ov * f)) }; });
    const by = (pos) => L.filter((p) => p.pos === pos);
    // A formação mexe no jogo: mais defensores = mais defesa e menos ataque (e vice-versa); meias contam para os dois lados.
    // Soma zero em relação a 4-4-2/4-3-3 (4 defensores, 3,5 meias, 2,5 atacantes), então a calibração geral não muda.
    const nd = by("DEF").length, nm = by("MID").length, na = by("ATT").length;
    const A = avg(by("ATT"), 35) * 0.55 + avg(by("MID"), 35) * 0.45 + 1.6 * (na - 2.5) + 0.8 * (nm - 3.5);
    const D = avg(by("DEF"), 35) * 0.55 + avg(by("GK"), 30) * 0.25 + avg(by("MID"), 35) * 0.2 + 1.6 * (nd - 4) + 0.8 * (nm - 3.5);
    return { A, D, ovr: L.length ? avg(L, 0) : 0 };
  }
  function poisson(l) {
    const L = Math.exp(-l); let k = 0, p = 1;
    do { k++; p *= Math.random(); } while (p > L);
    return k - 1;
  }
  function scorer(team) {
    const L = lineupPlayers(team);
    const w = { ATT: 3, MID: 1.5, DEF: 0.4, GK: 0.01 };
    const tot = L.reduce((s, p) => s + w[p.pos] * p.ov, 0);
    let r = Math.random() * tot;
    for (const p of L) { r -= w[p.pos] * p.ov; if (r <= 0) return p.name; }
    return L.length ? L[0].name : "?";
  }
  // Lesões, cartões amarelos (3 = 1 jogo) e vermelhos (1 a 4 jogos), em taxas próximas às do futebol real.
  function matchEvents(t) {
    const ev = [];
    for (const p of t.players) { if (p.sus > 0) p.sus--; if (p.inj > 0) p.inj--; }
    for (const p of lineupPlayers(t)) {
      const wy = { GK: 0.02, DEF: 0.15, MID: 0.15, ATT: 0.09 }[p.pos], wr = { GK: 0.0008, DEF: 0.0055, MID: 0.0045, ATT: 0.0035 }[p.pos];
      if (Math.random() < wr) { const n = pick([1, 1, 1, 1, 1, 2, 2, 3, 4]); p.sus = n; p.yc = 0; ev.push({ type: "red", name: p.name, n }); continue; }
      if (Math.random() < wy) { p.yc = (p.yc || 0) + 1; if (p.yc >= 3) { p.yc = 0; p.sus = 1; ev.push({ type: "yc3", name: p.name, n: 1 }); } }
      if (Math.random() < (p.age > 31 ? 0.022 : 0.017)) {
        const r = Math.random();
        const n = r < 0.5 ? ri(1, 2) : r < 0.8 ? ri(3, 5) : r < 0.96 ? ri(6, 12) : ri(13, 30);
        p.inj = n; ev.push({ type: "inj", name: p.name, n });
      }
    }
    return ev;
  }
  // Campo neutro: final continental em jogo único e todo o Mundial de Clubes (sede única)
  const isNeutral = (rd) => !!(rd && (rd.neutral || /^(MUN|CMU|CAM|EUR|NLF|AFR|ASI|OUR|OFN|CNF)/.test(rd.c || "") || (rd.k === "ko" && rd.n === "Final" && /^(UCL|UEL|UECL|LIB|SUL|CDB)/.test(rd.c || ""))));
  function simMatch(h, a, neutral) {
    const HA = neutral ? 0 : HOME_ADV; // campo neutro: sem vantagem de mando
    const evh = matchEvents(h), eva = matchEvents(a);
    const rh = ratings(h), ra = ratings(a);
    const tf = (t) => (t.tactic === "Ofensiva" ? [1.06, 0.94] : t.tactic === "Defensiva" ? [0.94, 1.06] : [1, 1]);
    const [ah, dh] = tf(h), [aa, da] = tf(a);
    const redH = evh.some((e) => e.type === "red") ? 1 : 0, redA = eva.some((e) => e.type === "red") ? 1 : 0;
    const S = simS(h, a), xh = (neutral ? 1.23 : 1.33) * Math.exp((rh.A * ah - ra.D * da + HA) / S) * (redH ? 0.82 : 1) * (redA ? 1.12 : 1);
    const xa = (neutral ? 1.23 : 1.125) * Math.exp((ra.A * aa - rh.D * dh - HA) / S) * (redA ? 0.82 : 1) * (redH ? 1.12 : 1);
    const gh = poisson(clamp(xh, 0.15, 5)), ga = poisson(clamp(xa, 0.15, 5));
    const sh = [], sa = [];
    for (let i = 0; i < gh; i++) sh.push(scorer(h));
    for (let i = 0; i < ga; i++) sa.push(scorer(a));
    return { gh, ga, sh, sa, evh, eva };
  }

  function roundRobin(ids) {
    const n = ids.length, arr = ids.slice(), rounds = [];
    for (let r = 0; r < n - 1; r++) {
      const m = [];
      for (let i = 0; i < n / 2; i++) {
        const a = arr[i], b = arr[n - 1 - i];
        m.push(r % 2 ? [b, a] : [a, b]);
      }
      rounds.push(m);
      arr.splice(1, 0, arr.pop());
    }
    return rounds.concat(rounds.map((m) => m.map(([a, b]) => [b, a])));
  }
  const emptyRow = () => ({ p: 0, w: 0, d: 0, l: 0, gf: 0, ga: 0, pts: 0 });
  function sortTab(ids, tab) {
    return ids.slice().sort((a, b) => {
      const x = tab[a], y = tab[b];
      // critério de desempate da competição: Brasil/Libertadores/Sul-Americana/estaduais = vitórias, saldo, gols pró; demais = saldo, gols pró, vitórias
      if (x.cr === "BR") return y.pts - x.pts || y.w - x.w || (y.gf - y.ga) - (x.gf - x.ga) || y.gf - x.gf;
      return y.pts - x.pts || (y.gf - y.ga) - (x.gf - x.ga) || y.gf - x.gf || y.w - x.w;
    });
  }
  const ovrOf = (s, id) => ratings(s.teams[id]).ovr;
  const byStrength = (s, ids) => ids.slice().sort((a, b) => ovrOf(s, b) - ovrOf(s, a));

  // ---------- criação de competições ----------
  function newComp(s, id, name, ids, after, extra) {
    if (s.comps[id + "_K"] && s.comps[id + "_K"].done) delete s.comps[id + "_K"]; // mata-mata da temporada anterior
    const c = Object.assign({ id, name, ids, after, tab: {}, rDone: 0, R: 0, ties: null, plan: null, si: 0, done: false, groups: null, order: ids }, extra || {});
    const ctry = c.key && LG[c.key] ? LG[c.key].country : null;
    const cr = ctry ? (ctry === "BRA" ? "BR" : "EN") : /^(EST_|LIB|SUL|BRA|CDB)/.test(id) ? "BR" : "EN";
    if (!extra || !extra.tab) ids.forEach((i) => (c.tab[i] = Object.assign(emptyRow(), { cr })));
    s.comps[id] = c;
    return c;
  }
  function addRounds(s, c, fxRounds, Ts) {
    fxRounds.forEach((fx, i) => s.q.push({ T: Ts[i], c: c.id, k: "tab", fx: fx.map((m) => [m[0], m[1]]) }));
    c.R += fxRounds.length;
    s.q.sort((a, b) => a.T - b.T);
  }
  function pairBW(alive) {
    const p = [], n = alive.length;
    for (let i = 0; i < n / 2; i++) p.push([alive[i], alive[n - 1 - i]]);
    return p;
  }
  // Chaveamento por cabeça de chave (1x16, 8x9, 4x13...) para n = potência de 2; devolve [melhor, pior]
  function seededPairs(ranked) {
    let o = [1];
    while (o.length < ranked.length) { const m = o.length * 2; o = o.flatMap((x) => [x, m + 1 - x]); }
    const p = [];
    for (let i = 0; i < o.length; i += 2) p.push([ranked[o[i] - 1], ranked[o[i + 1] - 1]]);
    return p;
  }
  // Mando: jogo único = o melhor cabeça de chave joga em casa; ida e volta = o melhor decide em casa (a volta)
  function hostPair(c, better, worse) { return c.plan[c.si].legs === 1 ? [better, worse] : [worse, better]; }
  // Playoff da UEFA: cabeças 9-16 contra não cabeças 17-24 (9/10 x 23/24, 11/12 x 21/22, 13/14 x 19/20, 15/16 x 17/18), sorteio dentro de cada grupo
  function uefaPlayoff(c, ranked) {
    const r = ranked.slice(8, 24), pairs = [];
    for (const [s1, s2, u1, u2] of [[0, 1, 14, 15], [2, 3, 12, 13], [4, 5, 10, 11], [6, 7, 8, 9]]) {
      const us = shuffle([r[u1], r[u2]]);
      pairs.push([us[0], r[s1]], [us[1], r[s2]]);
    }
    return pairs;
  }
  // Oitavas da UEFA: 1/2 pegam os vencedores de 15-18, 3/4 os de 13/14-19/20, 5/6 os de 11/12-21/22 e 7/8 os de 9/10-23/24; 1/2 em lados opostos da chave
  function uefaR16(c, wins) {
    const t = c.top8, g = (i) => shuffle([wins[2 * i], wins[2 * i + 1]]);
    const G1 = g(0), G2 = g(1), G3 = g(2), G4 = g(3);
    const sp = (a, b) => (Math.random() < 0.5 ? [a, b] : [b, a]);
    const [s1, s2] = sp(t[0], t[1]), [s3, s4] = sp(t[2], t[3]), [s5, s6] = sp(t[4], t[5]), [s7, s8] = sp(t[6], t[7]);
    return [[G4[0], s1], [G1[0], s7], [G2[0], s5], [G3[0], s3], [G4[1], s2], [G1[1], s8], [G2[1], s6], [G3[1], s4]];
  }
  function nextPairs(s, c, wins, alive) {
    const rk = (id) => c.order.indexOf(id);
    if (c.mode === "uefa" && c.si === 1) return uefaR16(c, wins);
    if (c.mode === "uefa" || c.mode === "tree") { // a chave é fixa: o vencedor do confronto 2k enfrenta o do 2k+1
      const p = [];
      for (let i = 0; i + 1 < wins.length; i += 2) { const x = wins[i], y = wins[i + 1]; p.push(hostPair(c, rk(x) < rk(y) ? x : y, rk(x) < rk(y) ? y : x)); }
      return p;
    }
    if (c.mode === "draw") { // sorteio puro a cada fase (Copa do Brasil)
      const w = shuffle(wins.slice()), p = [];
      for (let i = 0; i + 1 < w.length; i += 2) p.push([w[i], w[i + 1]]);
      return p;
    }
    return pairBW(alive);
  }
  function startStage(s, c, pairs) {
    const st = c.plan[c.si];
    try { const key = c.id.replace(/_K$/, ""); s.cupRun = s.cupRun || {}; const run = (s.cupRun[key] = s.cupRun[key] || {});
      for (const [a0, b0] of pairs) for (const id of [a0, b0]) if (isMine(s, id)) { const r = (run[id] = run[id] || { n: 0, rk: 0, ko: 0 }); r.n++; r.rk = Math.max(r.rk, stageRank(st.name)); if (c.id.endsWith("_K")) r.ko = 1; } } catch (e) {}
    if (c.ties && c.stage) (c.past = c.past || []).push({ name: c.stage, ties: c.ties }); // guarda as fases anteriores para a tabela
    c.stage = st.name; c.closed = false;
    c.ties = pairs.map(([a, b]) => ({ a, b, res: [], w: null, pens: false, legs: st.legs }));
    for (let leg = 0; leg < st.legs; leg++) {
      const fx = c.ties.map((t, k) => (leg % 2 === 0 ? [t.a, t.b, k] : [t.b, t.a, k]));
      const neutral = (st.legs === 1 && st.name === "Final" && (/^(UCL|UEL|UECL|LIB|SUL|CDB)/.test(c.id) || DOM_NEUTRAL_FINAL.test(c.id))) || DOM_NEUTRAL_ALL.test(c.id) || (c.superCup && !/^SUP_GER/.test(c.id)); // finais em jogo único em campo neutro
      s.q.push({ T: st.T[leg], c: c.id, k: "ko", n: st.name + (st.legs === 2 ? (leg ? " (volta)" : " (ida)") : ""), fx, neutral });
    }
    s.q.sort((a, b) => a.T - b.T);
  }
  function drawGroups(s, ids, ng) {
    const sorted = byStrength(s, ids), size = ids.length / ng, groups = Array.from({ length: ng }, () => []);
    for (let p = 0; p < size; p++) shuffle(sorted.slice(p * ng, (p + 1) * ng)).forEach((id, g) => groups[g].push(id));
    return groups;
  }
  function groupRounds(groups) {
    const per = groups.map((g) => roundRobin(g));
    return per[0].map((_, r) => per.flatMap((p) => p[r]));
  }
  function plan(names, base) {
    // names: [[nome, pernas, [T...]]]
    return names.map(([name, legs, T]) => ({ name, legs, T: T.map((x) => base + x) }));
  }
  function qualifiers(s, def) {
    let ids = [];
    for (const [k, a, b] of def.slots) ids = ids.concat((s.rank[k] || []).slice(a - 1, b));
    return ids;
  }
  function teamByName(s, name) { return Object.values(s.teams).find((t) => t.name === name).id; }

  function createEuroLeagues(s, country, y0) {
    const base = 33 + 52 * (y0 - START_YEAR);
    s.season[country] = y0;
    for (const l of LEAGUES.filter((x) => x.country === country)) {
      const ids = shuffle(s.lg[l.key]);
      const n = ids.length, step = 19.5 / (n - 1);
      const c = newComp(s, l.key, l.name + " " + y0 + "/" + String(y0 + 1).slice(2), ids, "lg", { key: l.key, country });
      const fx = roundRobin(ids), Ts = fx.map((_, r) => (r < n - 1 ? base + r * step : base + 20 + (r - (n - 1)) * step));
      addRounds(s, c, fx, Ts);
    }
    try { createDomCups(s, country, y0); } catch (e) {}
  }
  // ---------- Copas nacionais (v300) ----------
  // Formato real de cada copa: quem entra em cada fase (e: X = clubes reais que não estão no jogo, lista do Transfermarkt;
  // L:LIGA = clubes da liga; L:LIGA:eu = os que jogam copa europeia; L:LIGA:topN = N primeiros da última temporada;
  // LIST = clubes do jogo que estão na lista real; sup = os 4 da Supercopa). As fases com byes saem sozinhas do total de clubes.
  // Semana relativa ao início da temporada europeia (B = meados de agosto) ou ao ano (Argentina).
  const SD = (n, l, t, e) => ({ n, l, t: Array.isArray(t) ? t : [t], e: e || "" });
  const DOMCUPS = {
    ENG: [{ id: "FAC", code: "FAC", name: "FA Cup", prize: 1e6, st: [SD("1ª fase", 1, 11.5, "X"), SD("2ª fase", 1, 15.5), SD("3ª fase", 1, 21, "L:ENG1 L:ENG2"), SD("4ª fase", 1, 24.5), SD("5ª fase", 1, 29), SD("Quartas", 1, 32.5), SD("Semifinal", 1, 36), SD("Final", 1, 38.2)] },
          { id: "EFL", code: "CGB", name: "Copa da Liga Inglesa", prize: 5e5, st: [SD("1ª fase", 1, -0.5, "X L:ENG2"), SD("2ª fase", 1, 1.5, "L:ENG1"), SD("3ª fase", 1, 4.5, "L:ENG1:eu"), SD("4ª fase", 1, 11), SD("Quartas", 1, 17.5), SD("Semifinal", 2, [22, 25]), SD("Final", 1, 29)] }],
    GER: [{ id: "DFB", code: "DFB", name: "Copa da Alemanha", prize: 1e6, home: "low", pot: [0], st: [SD("1ª fase", 1, 1, "X L:GER1 L:GER2"), SD("2ª fase", 1, 11), SD("Oitavas", 1, 18.5), SD("Quartas", 1, 25), SD("Semifinal", 1, 34), SD("Final", 1, 40.5)] }],
    ESP: [{ id: "CDR", code: "CDR", name: "Copa do Rei", prize: 1e6, home: "low", pot: [1], st: [SD("Fase prévia", 1, 3, "X"), SD("1ª fase", 1, 11, "L:ESP1 L:ESP2"), SD("2ª fase", 1, 15.5), SD("16 avos de final", 1, 21, "sup"), SD("Oitavas", 1, 23), SD("Quartas", 1, 25), SD("Semifinal", 2, [28, 33]), SD("Final", 1, 36.5)] }],
    ITA: [{ id: "CIT", code: "CIT", name: "Copa da Itália", prize: 1e6, home: "hi", st: [SD("Preliminar", 1, -1, "X L:ITA2"), SD("32 avos de final", 1, 0.3, "L:ITA1"), SD("16 avos de final", 1, 6), SD("Oitavas", 1, 15.5, "L:ITA1:top8"), SD("Quartas", 1, 24), SD("Semifinal", 2, [28, 34]), SD("Final", 1, 38)] }],
    FRA: [{ id: "CDF", code: "FRC", name: "Copa da França", prize: 1e6, home: "low", st: [SD("6ª fase", 1, 10, "X"), SD("7ª fase", 1, 12.5, "L:FRA2"), SD("8ª fase", 1, 15.5), SD("32 avos de final", 1, 18, "L:FRA1"), SD("16 avos de final", 1, 21.5), SD("Oitavas", 1, 25), SD("Quartas", 1, 30), SD("Semifinal", 1, 34), SD("Final", 1, 40.3)] }],
    POR: [{ id: "TPO", code: "POPO", name: "Taça de Portugal", prize: 1e6, home: "low", st: [SD("1ª eliminatória", 1, 4, "X"), SD("2ª eliminatória", 1, 7, "L:POR2"), SD("3ª eliminatória", 1, 10, "L:POR1"), SD("4ª eliminatória", 1, 14), SD("Oitavas", 1, 21), SD("Quartas", 1, 26), SD("Semifinal", 2, [29, 34]), SD("Final", 1, 40.5)] },
          { id: "TLI", code: "POCP", name: "Taça da Liga", prize: 5e5, st: [SD("Quartas", 1, 11, "L:POR1:top6 L:POR2:top2"), SD("Semifinal", 1, 20.8), SD("Final", 1, 21.4)] }], // 6 primeiros da Liga + os 2 que subiram
    ARG: [{ id: "CAR", code: "ARCA", name: "Copa Argentina", prize: 1e6, year: true, st: [SD("32 avos de final", 1, 9, "LIST X"), SD("16 avos de final", 1, 16), SD("Oitavas", 1, 24), SD("Quartas", 1, 31), SD("Semifinal", 1, 38), SD("Final", 1, 44)] }],
  };
  // Vagas reais das copas (2026/27): campeão da copa nacional vai à Europa League; da Copa da Liga Inglesa, à Conference League;
  // da Copa Argentina, à fase de grupos da Libertadores. Se o campeão já tem vaga pela liga, a vaga desce para o próximo da tabela.
  const CUPQ = { ENG: { UEL: "FAC", UECL: "EFL" }, GER: { UEL: "DFB" }, ESP: { UEL: "CDR" }, ITA: { UEL: "CIT" }, FRA: { UEL: "CDF" }, POR: { UEL: "TPO" } };
  let COPAS = null, TMN = {}, RATE = 6;
  function setCopas(d, teams, rate) { if (d && typeof d === "object") COPAS = d; if (Array.isArray(teams)) { TMN = {}; teams.forEach((t) => { if (t.tm) TMN[t.name] = t.tm; }); } if (rate > 0) RATE = rate; }
  function domWinner(s, cup, Y) { const w = s.domWin && s.domWin[cup]; return w && w.Y === Y && s.teams[w.id] ? w.id : null; }
  // quem vai a cada copa europeia, por país: liga + campeões das copas (temporada Y)
  function euroPlan(s, Y) {
    const out = { UCL: [], UEL: [], UECL: [] };
    for (const ctry of EU) {
      const lk = ctry + "1", rk = s.rank[lk] || [], q = CUPQ[ctry] || {}, taken = new Set();
      ["UCL", "UEL", "UECL"].forEach((k) => {
        const n = (CONT[k].slots || []).filter((x) => x[0] === lk).reduce((a, x) => a + x[2] - x[1] + 1, 0), got = [];
        const w = q[k] ? domWinner(s, q[k], Y) : null;
        if (w != null && !taken.has(w)) { got.push(w); taken.add(w); }
        for (const id of rk) { if (got.length >= n) break; if (taken.has(id)) continue; got.push(id); taken.add(id); }
        out[k] = out[k].concat(got);
      });
    }
    return out;
  }
  // clubes que só existem nas copas: elenco gerado com força pelo valor de mercado real (Transfermarkt)
  let FIT = null;
  function cupFit(s) {
    const pts = Object.values(s.teams).filter((t) => !t.local && !t.nt && t.lkey && (t.realSV || squadValue(t)) > 0).map((t) => [Math.log(t.realSV || squadValue(t)), ratings(t).ovr]);
    if (pts.length < 10) return { a: 0, b: 0, off: 3 };
    const n = pts.length, mx = pts.reduce((a, p) => a + p[0], 0) / n, my = pts.reduce((a, p) => a + p[1], 0) / n;
    const b = pts.reduce((a, p) => a + (p[0] - mx) * (p[1] - my), 0) / Math.max(1e-9, pts.reduce((a, p) => a + (p[0] - mx) ** 2, 0));
    let off = 0; for (let i = 0; i < 6; i++) { const t = { players: genSquadCup(60), formation: "4-4-2", lineup: [] }; t.lineup = autoLineup(t); off += ratings(t).ovr - 60; }
    return { a: my - b * mx, b, off: off / 6, max: Math.max(...pts.map((p) => p[1])) };
  }
  function genSquadCup(base) { const ps = [], pl = { GK: 2, DEF: 5, MID: 5, ATT: 3 }; for (const pos in pl) for (let i = 0; i < pl[pos]; i++) ps.push(mkPlayer(pos, base + rnd(-7, 6) - i * 0.8)); return ps; }
  function cupExtras(s, d, country) {
    const L = COPAS && COPAS[d.code] && (COPAS[d.code].t || COPAS[d.code]); if (!Array.isArray(L) || !L.length) return { X: [], list: [] };
    const gameTm = {}; Object.values(s.teams).forEach((t) => { if (!t.local && !t.nt && TMN[t.name]) gameTm[TMN[t.name]] = t.id; });
    s.cupTm = s.cupTm || {};
    const vals = L.map((x) => x[2]).filter((v) => v > 0), vmin = vals.length ? Math.min(...vals) : 3e5;
    let nid = null, X = [], list = [];
    for (const [name, tm, eur] of L) {
      if (gameTm[tm] != null) { list.push(gameTm[tm]); continue; }
      let id = s.cupTm[tm];
      if (id == null || !s.teams[id]) {
        FIT = FIT || cupFit(s);
        if (nid == null) nid = Math.max(...Object.keys(s.teams).map(Number)) + 1;
        const v = (eur > 0 ? eur : vmin * 0.4) * RATE, tg = Math.max(22, Math.min((FIT.max || 80) - 6, FIT.a + FIT.b * Math.log(v)));
        id = nid++;
        const t = mkTeam(s, id, name, country, null, tg, { local: true, cupOnly: true, fans: ri(20, 120), stad: eur > 5e6 ? ri(8000, 25000) : ri(1500, 8000) });
        t.players = genSquadCup(tg - FIT.off); t.lineup = autoLineup(t);
        s.cupTm[tm] = id;
      }
      X.push(id);
    }
    return { X, list };
  }
  const DOM_IDS = Object.values(DOMCUPS).flat().map((d) => d.id);
  const DOM_NEUTRAL_FINAL = new RegExp("^(" + DOM_IDS.join("|") + ")\\d+$");
  const DOM_NEUTRAL_ALL = /^(CAR|SUP_ENG|SUP_FRA|SUP_POR|SUP_ESP|SUP_ITA|SUP_BRA)\d+$/;
  function domCountryTeams(s, country) { return Object.values(s.teams).filter((t) => !t.local && !t.nt && t.lkey && LG[t.lkey] && LG[t.lkey].country === country).map((t) => t.id); }
  const tierOf = (s, id) => { const t = s.teams[id]; return t.cupOnly ? 9 : t.lkey && LG[t.lkey] ? LG[t.lkey].tier : 5; };
  function domSel(s, d, country, sel, ex) {
    if (sel === "X") return ex.X;
    if (sel === "LIST") return ex.list;
    if (sel === "sup") { const pd = s.prevDom && s.prevDom[country]; let ids = pd ? [pd.lg, pd.lg2, pd.cupW, pd.cupF, ...(pd.rest || [])] : []; ids = ids.filter((x, i) => x != null && s.teams[x] && ids.indexOf(x) === i).slice(0, 4); return ids.length === 4 ? ids : (s.rank[country + "1"] || []).slice(0, 4); }
    const m = sel.match(/^L:(\w+?)(?::(eu|top(\d+)))?$/); if (!m) return [];
    const lk = m[1], all = (s.lg[lk] || []).slice();
    if (!m[2]) return all;
    if (m[3]) return (s.rank[lk] || []).slice(0, +m[3]).filter((id) => s.teams[id]);
    const pl = euroPlan(s, (s.season[country] || 2026) - 1), eu = new Set(pl.UCL.concat(pl.UEL, pl.UECL));
    return all.filter((id) => eu.has(id));
  }
  // cria a copa: entrantes de cada fase (fases posteriores têm prioridade) e quantos vencedores cada fase precisa ter
  function createDomCup(s, d, country, Y, B) {
    const tag = d.year ? String(Y) : Y + "/" + String(Y + 1).slice(2), name = d.name + " " + tag, cid = d.id + Y; // uma copa por temporada (a final da anterior ainda pode estar por jogar)
    if (s.comps[cid]) return;
    for (const k of Object.keys(s.comps)) if (k !== cid && new RegExp("^" + d.id + "\\d+$").test(k) && s.comps[k].done) delete s.comps[k]; // apaga edições antigas já terminadas
    const ex = cupExtras(s, d, country), L = d.st.length, taken = new Set(), ents = [];
    for (let i = L - 1; i >= 0; i--) { const ids = []; for (const sel of d.st[i].e.split(" ").filter(Boolean)) for (const id of domSel(s, d, country, sel, ex)) if (!taken.has(id) && s.teams[id]) { taken.add(id); ids.push(id); } ents[i] = ids; }
    const W = []; let need = 2; W[L - 1] = 1;
    for (let i = L - 1; i >= 1; i--) { W[i - 1] = Math.max(1, need - ents[i].length); need = 2 * W[i - 1]; }
    // França: só cabem 2 × vencedores na primeira fase; os mais fracos da lista ficam de fora
    if (ents[0].length > 2 * W[0]) ents[0] = byStrength(s, ents[0]).slice(0, 2 * W[0]);
    const plan = d.st.map((st, i) => ({ name: st.n, legs: st.l, T: st.t.map((x) => B + x), ent: ents[i], w: W[i] }));
    let si0 = 0; while (si0 < L && plan[si0].T[0] < s.T + 0.1) si0++;
    if (si0 >= L) return;
    const ids = Array.from(new Set(ents.flat()));
    if (ids.length < 2) return;
    // save que chega com a copa já andando: as fases que passaram são simuladas pela força
    let pool = [];
    for (let i = 0; i < si0; i++) {
      pool = pool.concat(plan[i].ent); const m = Math.min(Math.floor(pool.length / 2), Math.max(0, pool.length - plan[i].w));
      const srt = byStrength(s, pool), bye = srt.slice(0, srt.length - 2 * m), pl = shuffle(srt.slice(srt.length - 2 * m)), win = [];
      for (let k = 0; k + 1 < pl.length; k += 2) { const a = pl[k], b = pl[k + 1]; win.push(Math.random() < 0.5 + (ovrOf(s, a) - ovrOf(s, b)) * 0.03 ? a : b); }
      pool = bye.concat(win);
    }
    const c = newComp(s, cid, name, byStrength(s, ids), "cup", { order: byStrength(s, ids), prize: d.prize, cont: true, dom: country, domBase: d.id, domX: 1, home: d.home || "", pot: d.pot || [] });
    c.plan = plan.slice(si0).map((p, i) => Object.assign(p, { pot: (d.pot || []).includes(i + si0) }));
    c.mode = "draw";
    domStage(s, c, pool);
  }
  // monta a fase atual: entra quem estreia nela, os mais fortes passam direto (bye) se sobrar clube, o resto é sorteado
  function domStage(s, c, pool) {
    for (;;) {
      const st = c.plan[c.si]; if (!st) return;
      pool = Array.from(new Set(pool.concat(st.ent || []))).filter((id) => s.teams[id]);
      if (pool.length < 2) { c.si++; if (c.si >= c.plan.length) { c.done = true; return; } continue; }
      const W = c.si === c.plan.length - 1 ? 1 : Math.max(1, st.w || 1);
      const m = Math.min(Math.floor(pool.length / 2), Math.max(0, pool.length - W));
      if (m === 0) { c.si++; continue; }
      const srt = byStrength(s, pool), play = srt.slice(srt.length - 2 * m);
      c.byes = srt.slice(0, srt.length - 2 * m);
      let pairs = [];
      if (st.pot) { // amadores contra profissionais
        const lo = shuffle(play.filter((id) => s.teams[id].cupOnly)), hi = shuffle(play.filter((id) => !s.teams[id].cupOnly));
        while (lo.length && hi.length) pairs.push([lo.pop(), hi.pop()]);
        const r = shuffle(lo.concat(hi)); for (let k = 0; k + 1 < r.length; k += 2) pairs.push([r[k], r[k + 1]]);
      } else { const r = shuffle(play.slice()); for (let k = 0; k + 1 < r.length; k += 2) pairs.push([r[k], r[k + 1]]); }
      pairs = pairs.map(([a, b]) => {
        if (c.home === "low") { const ta = tierOf(s, a), tb = tierOf(s, b); if (ta !== tb) return ta > tb ? [a, b] : [b, a]; }
        if (c.home === "hi") return ovrOf(s, a) >= ovrOf(s, b) ? [a, b] : [b, a];
        return [a, b];
      });
      startStage(s, c, pairs);
      return;
    }
  }
  function createDomCups(s, country, y0) {
    const B = 33 + 52 * (y0 - START_YEAR);
    for (const d of DOMCUPS[country] || []) if (!d.year) createDomCup(s, d, country, y0, B);
  }
  function domRebuild(s) { // jogo novo: refaz as copas depois de carregar os elencos reais (força real e clubes que só existem nas copas)
    FIT = null;
    for (const k of Object.keys(s.comps)) { const c = s.comps[k]; if (!c.dom || c.superCup || c.done) continue; if ((c.ties || []).some((t) => t.res && t.res.length)) continue; s.q = s.q.filter((rd) => rd.c !== k); delete s.comps[k]; }
    domCatchup(s);
  }
  function createArgCup(s, Y) { const d = DOMCUPS.ARG[0]; createDomCup(s, d, "ARG", Y, 52 * (Y - START_YEAR)); }
  // Copas europeias esperam as finais das copas nacionais (o campeão ganha vaga), no máximo até 2 semanas antes da fase de liga
  function euroTry(s) {
    if (s.euPend == null) return; const Y = s.euPend, B = 33 + 52 * (Y - START_YEAR);
    const wait = Object.values(CUPQ).some((q) => Object.values(q).some((cup) => { const c = s.comps[cup + (Y - 1)]; return c && !c.done; }));
    if (wait && s.T < B + 2) return;
    s.euPend = null; createEuroCups(s, Y);
  }
  const SUPERCUPS = { // supercopas: campeão da liga x campeão da copa (se for o mesmo clube, entra o vice da liga)
    ENG: { id: "SUP_ENG", name: "Supercopa da Inglaterra", cup: "FAC", T: -0.6, neutral: true },
    GER: { id: "SUP_GER", name: "Supercopa da Alemanha", cup: "DFB", T: -0.2, neutral: false },
    FRA: { id: "SUP_FRA", name: "Supercopa da França", cup: "CDF", T: -0.4, neutral: true },
    POR: { id: "SUP_POR", name: "Supertaça de Portugal", cup: "TPO", T: -0.5, neutral: true },
    ESP: { id: "SUP_ESP", name: "Supercopa da Espanha", cup: "CDR", T: 20.0, four: true, neutral: true }, // 4 clubes: 1º e 2º da liga e os finalistas da copa
    ITA: { id: "SUP_ITA", name: "Supercopa da Itália", cup: "CIT", T: 19.3, four: true, neutral: true },
    BRA: { id: "SUP_BRA", name: "Supercopa do Brasil", cup: "CDB", T: 5, neutral: true, year: true },
  };
  // Supercopa: precisa do campeão da liga da temporada que acabou e do campeão (ou dos finalistas) da copa
  function trySuperCup(s, country) {
    const sc = SUPERCUPS[country], pd = s.prevDom && s.prevDom[country]; if (!sc || !pd || pd.lg == null || pd.cupW == null || pd.used) return;
    if (pd.cupY !== pd.lgY) return; // copa e liga da mesma temporada
    const Y = pd.lgY + 1, B = sc.year ? 52 * (Y - START_YEAR) : 33 + 52 * (Y - START_YEAR); // a supercopa abre a temporada seguinte
    const tag = sc.year ? String(Y) : Y + "/" + String(Y + 1).slice(2), name = sc.name + " " + tag;
    const cid = sc.id + Y; if (s.comps[cid]) return;
    for (const k of Object.keys(s.comps)) if (k !== cid && k.startsWith(sc.id) && s.comps[k].done) delete s.comps[k];
    let ids;
    if (sc.four) { ids = []; for (const x of [pd.lg, pd.lg2, pd.cupW, pd.cupF, ...(pd.rest || [])]) if (x != null && !ids.includes(x) && s.teams[x]) ids.push(x); ids = ids.slice(0, 4); if (ids.length < 4) return; }
    else { const b = pd.cupW === pd.lg ? pd.lg2 : pd.cupW; ids = [pd.lg, b].filter((x) => x != null && s.teams[x]); if (ids.length < 2) return; }
    const T0 = B + sc.T; if (T0 < s.T + 0.1) { pd.used = 1; return; }
    const c = newComp(s, cid, name, ids, "cup", { order: ids, prize: 5e5, cont: true, dom: country, superCup: true });
    c.plan = sc.four ? [{ name: "Semifinal", legs: 1, T: [T0] }, { name: "Final", legs: 1, T: [T0 + 0.5] }] : [{ name: "Final", legs: 1, T: [T0] }];
    c.mode = "tree";
    startStage(s, c, sc.four ? [[ids[0], ids[3]], [ids[1], ids[2]]] : [[ids[0], ids[1]]]);
    pd.used = 1;
  }
  function domCatchup(s) { // saves antigos: cria as copas da temporada atual a partir da primeira fase que ainda não aconteceu
    for (const c of EU) if (s.season[c] != null) try { createDomCups(s, c, s.season[c]); } catch (e) {}
    try { if (s.season.ARG != null) createArgCup(s, s.season.ARG); } catch (e) {}
  }
  function createEuroCups(s, y0) {
    const B = 33 + 52 * (y0 - START_YEAR);
    s.season.EUCUPS = y0;
    const ep = euroPlan(s, y0 - 1);
    ["UCL", "UEL", "UECL"].forEach((k, ci) => {
      const def = CONT[k], off = ci * 0.25;
      let ids = Array.from(new Set(ep[k].concat(def.extras.map((n) => teamByName(s, n)))));
      ids = byStrength(s, ids);
      const c = newComp(s, k, def.name + " " + y0 + "/" + String(y0 + 1).slice(2), ids, "euS", { order: ids, prize: def.prize, cont: true });
      const fx = roundRobin(shuffle(ids)).slice(0, 8);
      addRounds(s, c, fx, [4, 6, 9, 11, 14, 16, 23, 24].map((x) => B + x + off));
      c.plan = plan([["Playoff", 2, [26, 27]], ["Oitavas", 2, [31, 32]], ["Quartas", 2, [35, 36]], ["Semifinal", 2, [39, 40]], ["Final", 1, [44]]].map(([n, l, T]) => [n, l, T.map((x) => x + off)]), B);
    });
  }
  // Vagas sul-americanas (regra CBF 2026): Brasileirão 1º–4º na fase de grupos e 5º na pré; campeão da Copa do Brasil
  // nos grupos e vice na pré; campeões da Libertadores e da Sul-Americana nos grupos. Quem já tem vaga abre espaço:
  // a vaga desce para o próximo do Brasileirão (por isso o G-4/G-5 pode virar G-6, G-7... até G-9).
  // Argentina: 1º–4º grupos, 5º–6º pré. Pré-Libertadores: 8 clubes em ida e volta; vencedores aos grupos, perdedores à Sul-Americana.
  function southCountry(s, lk, titlesG, titleP) {
    const cnt = (sl) => sl.filter((x) => x[0] === lk).reduce((a, x) => a + x[2] - x[1] + 1, 0);
    const nG = cnt(CONT.LIB.slots), nP = cnt(CONT.LIB.pre || []), nS = cnt(CONT.SUL.slots);
    const rk = s.rank[lk] || [], grp = [], pre = [], sul = [];
    titlesG.forEach((id) => { if (id != null && !grp.includes(id)) grp.push(id); });
    let g = 0; for (const id of rk) { if (g >= nG) break; if (grp.includes(id)) continue; grp.push(id); g++; }
    if (titleP != null && !grp.includes(titleP)) pre.push(titleP);
    let q = 0; for (const id of rk) { if (q >= nP) break; if (grp.includes(id) || pre.includes(id)) continue; pre.push(id); q++; }
    for (const id of rk) { if (sul.length >= nS) break; if (grp.includes(id) || pre.includes(id)) continue; sul.push(id); }
    return { grp, pre, sul };
  }
  function southPlan(s) {
    const p = s.prevCup || {}, ctry = (id) => (id != null && s.teams[id] ? s.teams[id].country : null);
    const champs = [p.libW, p.sulW];
    const br = southCountry(s, "BRA1", champs.filter((id) => ctry(id) === "BRA").concat(p.cdbW != null ? [p.cdbW] : []), p.cdbV);
    const carW = domWinner(s, "CAR", (s.season.SACUPS || 0) - 1); // campeão da Copa Argentina vai à fase de grupos
    const ar = southCountry(s, "ARG1", champs.filter((id) => ctry(id) === "ARG").concat(carW != null ? [carW] : []), null);
    return { libD: br.grp.concat(ar.grp), pre: br.pre.concat(ar.pre), sulD: br.sul.concat(ar.sul) };
  }
  function createSouthCups(s, Y) {
    const B = 52 * (Y - START_YEAR);
    s.season.SACUPS = Y;
    const sp = southPlan(s), Sx = CONT.SUL;
    const exPool = byStrength(s, Sx.extras.map((n) => teamByName(s, n))).filter((id) => !sp.libD.includes(id) && !sp.sulD.includes(id) && !sp.pre.includes(id));
    const ext = exPool.slice(0, Math.max(0, 8 - sp.pre.length));
    const pre = byStrength(s, sp.pre.concat(ext));
    if (CONT.LIB.pre && pre.length === 8) {
      const c = newComp(s, "LIBP", "Pré-Libertadores " + Y, pre, "preL", { order: pre, cont: true, Y, ext, libD: sp.libD, sulD: sp.sulD });
      c.plan = plan([["Fase 3", 2, [10.5, 12.5]]], B);
      startStage(s, c, [0, 1, 2, 3].map((i) => [pre[7 - i], pre[i]]));
      return; // fase de grupos da Libertadores e da Sul-Americana é sorteada quando a pré terminar
    }
    createSouthGroups(s, Y, [], [], [], sp.libD.concat(sp.pre), sp.sulD);
  }
  function createSouthGroups(s, Y, winners, losers, used, libD, sulD) {
    const B = 52 * (Y - START_YEAR);
    if (!libD) { libD = qualifiers(s, CONT.LIB); sulD = qualifiers(s, CONT.SUL); }
    let libIds = [];
    ["LIB", "SUL"].forEach((k, ci) => {
      const def = CONT[k], off = ci * 0.25, other = CONT[k === "LIB" ? "SUL" : "LIB"];
      let ids = (k === "LIB" ? libD.concat(winners) : sulD.concat(losers));
      const taken = new Set(ids.concat(k === "LIB" ? used.concat(sulD, losers) : libIds));
      // completa até 32 com os convidados da própria copa e, se faltar, com os da outra
      const pick = (arr) => byStrength(s, arr.map((n) => teamByName(s, n)).filter((id) => !taken.has(id)));
      const nxt = ["BRA1", "ARG1"].flatMap((lk) => s.rank[lk] || []).filter((id) => !taken.has(id) && !libD.includes(id) && !winners.includes(id)); // se ainda faltar: próximos do Brasileirão e do Argentino
      const fill = pick(def.extras).concat(pick(other.extras).filter((id) => !(k === "LIB" && used.includes(id))), k === "SUL" ? nxt : []);
      ids = ids.concat(fill.slice(0, Math.max(0, 32 - ids.length))).slice(0, 32);
      ids = byStrength(s, Array.from(new Set(ids)));
      if (k === "LIB") libIds = ids;
      const groups = drawGroups(s, ids, 8);
      const c = newComp(s, k, def.name + " " + Y, ids, "gr", { order: ids, prize: def.prize, cont: true, groups });
      addRounds(s, c, groupRounds(groups), [15.5, 16.5, 17.5, 18.5, 19.5, 20.5].map((x) => B + x + off));
      c.plan = plan([["Oitavas", 2, [33.5, 35.5]], ["Quartas", 2, [37.5, 39.5]], ["Semifinal", 2, [41.5, 43.5]], ["Final", 1, [47.5]]].map(([n, l, T]) => [n, l, T.map((x) => x + off)]), B);
    });
  }
  function createBrazil(s, Y) {
    const B = 52 * (Y - START_YEAR);
    s.season.BRA = Y;
    { // títulos da temporada anterior que dão vaga sul-americana (guardados antes de a nova Copa do Brasil ser criada)
      const cdb = s.comps.CDB, lk = s.comps.LIB_K, sk = s.comps.SUL_K, p = {};
      if (cdb && cdb.done && cdb.champion != null) { p.cdbW = cdb.champion; const t = (cdb.ties || []).find((x) => x.w === cdb.champion); if (t) p.cdbV = t.a === cdb.champion ? t.b : t.a; }
      if (lk && lk.done && lk.champion != null) p.libW = lk.champion;
      if (sk && sk.done && sk.champion != null) p.sulW = sk.champion;
      s.prevCup = p;
    }
    // estaduais
    const byName = {};
    Object.values(s.teams).forEach((t) => (byName[t.name] = t.id));
    for (const st of STATES) {
      const ids = shuffle(st.clubs.map((n) => byName[n]).filter(Boolean));
      const id = "EST_" + st.key, n = ids.length;
      if (st.key === "SP") {
        const groups = drawGroups(s, ids, 4), gof = {};
        groups.forEach((g, gi) => g.forEach((i) => (gof[i] = gi)));
        const c = newComp(s, id, st.name + " " + Y, ids, "stRR", { groups, stKey: st.key, order: ids });
        const fx = roundRobin(ids).slice(0, n - 1).map((r) => r.filter(([a, b]) => gof[a] !== gof[b])).filter((r) => r.length);
        addRounds(s, c, fx, fx.map((_, r) => B + 2 + r * (11.5 / fx.length)));
      } else {
        const c = newComp(s, id, st.name + " " + Y, ids, "stRR", { stKey: st.key, order: ids });
        const fx = roundRobin(ids).slice(0, n - 1);
        addRounds(s, c, fx, fx.map((_, r) => B + 2 + r * (10.5 / fx.length)));
      }
      s.comps[id].B = B;
    }
    // Brasileirões
    ["BRA1", "BRA2"].forEach((key) => {
      const ids = shuffle(s.lg[key]);
      const c = newComp(s, key, LG[key].name + " " + Y, ids, "lg", { key, country: "BRA" });
      const fx = roundRobin(ids);
      addRounds(s, c, fx, fx.map((_, r) => B + 17 + r * 0.78));
    });
    {
      const ids = shuffle(s.lg.BRA3);
      const c = newComp(s, "BRA3", "Série C " + Y + " (1ª fase)", ids, "b3", { key: "BRA3", country: "BRA", B });
      const fx = roundRobin(ids).slice(0, 19);
      addRounds(s, c, fx, fx.map((_, r) => B + 17 + r));
    }
    // Copa do Brasil (64 clubes, simplificada)
    const bra = Object.values(s.teams).filter((t) => t.country === "BRA");
    const main = bra.filter((t) => !t.local).map((t) => t.id);
    const locals = byStrength(s, bra.filter((t) => t.local).map((t) => t.id)).slice(0, 4);
    const ids = byStrength(s, main.concat(locals));
    const c = newComp(s, "CDB", "Copa do Brasil " + Y, ids, "cup", { order: ids, prize: 500000, cont: true });
    c.plan = plan([["1ª fase", 1, [5]], ["2ª fase", 1, [9]], ["Oitavas", 2, [22, 24]], ["Quartas", 2, [29.5, 31.5]], ["Semifinal", 2, [36, 38]], ["Final", 1, [45]]], B); // desde 2026 a final é em jogo único, em campo neutro (Brasília)
    c.mode = "draw";
    { // 1ª fase: metade mais forte (cabeças) contra a metade mais fraca, sorteio entre elas; o menos cotado joga em casa
      const half = Math.floor(ids.length / 2), top = shuffle(ids.slice(0, half)), bot = shuffle(ids.slice(ids.length - half));
      startStage(s, c, top.map((t, i) => [bot[i], t]));
    }
    createSouthCups(s, Y);
    if (Y >= 2029 && (Y - 2029) % 4 === 0) createClubWorldCup(s, Y);
    try { createNatCups(s, Y); if (Math.random() < 0.5) ntInvites(s, null, `Começo de ${Y}: seleções procurando técnico.`); } catch (e) {}
  }
  // ---------- Seleções nacionais ----------
  // Elenco = última convocação real (elencos.json > selecoes, coletada pela rotina no Transfermarkt). Quem joga em clube do jogo
  // entra com o OVR que tem no jogo; os outros, pelo valor de mercado. A lista não vai para o save.
  let SELEC = null;
  function setSelecoes(d) { if (d && typeof d === "object" && Object.keys(d).length) SELEC = d; }
  const CONF = {
    CONMEBOL: ["Argentina", "Bolívia", "Brasil", "Chile", "Colômbia", "Equador", "Paraguai", "Peru", "Uruguai", "Venezuela"],
    CONCACAF: ["Estados Unidos", "México", "Canadá", "Panamá", "Haiti", "Curaçao", "Costa Rica", "Jamaica", "Honduras"],
    CAF: ["Costa do Marfim", "Marrocos", "Senegal", "Argélia", "Gana", "República Democrática do Congo", "Egito", "África do Sul", "Cabo Verde", "Tunísia", "Nigéria", "Máli", "Camarões", "Burquina Faso", "Gâmbia"],
    AFC: ["Japão", "Uzbequistão", "Coreia do Sul", "Austrália", "Arábia Saudita", "Irã", "Catar", "Jordânia", "Iraque"],
    OFC: ["Nova Zelândia"],
  };
  const NT_BANNED = ["Rússia"]; // suspensa pela FIFA e pela UEFA desde 2022
  const confOf = (n) => (SELEC && SELEC[n] && SELEC[n].conf) || Object.keys(CONF).find((k) => CONF[k].includes(n)) || "UEFA"; // confederação vem do Transfermarkt (elencos.json)
  function selNames() { return SELEC ? Object.keys(SELEC).filter((n) => !NT_BANNED.includes(n)).sort((a, b) => a.localeCompare(b, "pt-BR")) : []; }
  // Seleções que eu treino (pode ser mais de uma). Saves antigos tinham s.ntJob (uma só) e s.ntCall (uma convocação).
  function ntJobs(s) {
    if (s.ntJob != null) { s.ntJobs = (s.ntJobs || []).concat(s.teams[s.ntJob] ? [s.ntJob] : []); delete s.ntJob; }
    if (s.ntCall && s.ntCall.t) { s.ntCalls = s.ntCalls || {}; s.ntCalls[s.ntCall.t] = s.ntCall.l; delete s.ntCall; }
    s.ntJobs = (s.ntJobs || []).filter((id, i, a) => s.teams[id] && s.teams[id].nt && a.indexOf(id) === i);
    return s.ntJobs;
  }
  const ntMineCall = (s, name) => { const l = s.ntCalls && s.ntCalls[name]; return l && l.length >= 11 && ntJobs(s).some((id) => s.teams[id].name === name) ? l : null; };
  function ntSquad(s, name) {
    const mineL = ntMineCall(s, name), sel = mineL ? { players: mineL } : SELEC && SELEC[name]; if (!sel || !sel.players || sel.players.length < 11) return null;
    const k = (x) => String(x || "").toLowerCase(), idx = {};
    for (const t of Object.values(s.teams)) if (!t.nt) for (const p of t.players) (idx[k(p.name)] = idx[k(p.name)] || []).push({ p, t });
    const clubK = (x) => k(x).replace(/\b(fc|cf|ec|sc|ac|afc|as|ssc|sl|cr|se|club|clube)\b/g, "").replace(/\s+/g, " ").trim();
    return sel.players.map((q) => {
      const c = idx[k(q.name)];
      let src = null;
      if (c) src = c.length === 1 ? c[0] : c.find((x) => clubK(q.club).includes(clubK(x.t.name)) || clubK(x.t.name).includes(clubK(q.club))) || c.slice().sort((a, b) => b.p.ov - a.p.ov)[0];
      const e = src ? null : (s.ext || []).find((x) => k(x.name) === k(q.name));
      const b = src ? src.p : e, age = (b && b.age) || q.age || 25, sp = (b && b.sp) || q.sp;
      const ov = b ? b.ov : Math.max(1, ovFromValue(q.value || 300000, age, sp));
      return { id: PID++, name: q.name, pos: (b && b.pos) || q.pos, sp, ov, of: ov, age, value: (b && b.value) || q.value || 0, wage: 0, club: src ? src.t.name : q.club, cg: (b && b.cg) || 0, nt: 1, inj: (b && b.inj) || 0 };
    });
  }
  const ntPower = (ps) => { const o = ps.map((p) => p.ov).sort((a, b) => b - a).slice(0, 14); return o.reduce((a, b) => a + b, 0) / Math.max(1, o.length); };
  function ntTeam(s, name) { // cria (ou atualiza o elenco de) uma seleção
    let t = Object.values(s.teams).find((x) => x.nt && x.name === name);
    const ps = ntSquad(s, name);
    if (!t) {
      const nid = Math.max(...Object.keys(s.teams).map(Number)) + 1;
      t = mkTeam(s, nid, name, "NAT", null, 68, { local: true, extra: true, nt: true, conf: confOf(name), fans: 2000, stad: 70000 });
    }
    if (ps) { t.players = ps; t.lineup = autoLineup(t); }
    return t;
  }
  function ntRefresh(s, ids) { for (const id of ids) { const t = s.teams[id]; if (!t || !t.nt) continue; const ps = ntSquad(s, t.name); if (ps) { t.players = ps; if (id !== s.user) t.lineup = autoLineup(t); else fixLineup(t); } } }
  // Seleções que vão ao torneio: força do elenco (média dos 14 melhores OVR) + fator eliminatórias (sorte)
  function ntPick(s, names, n) {
    return names.map((nm) => { const ps = ntSquad(s, nm); return { nm, f: (ps ? ntPower(ps) : 55) + rnd(-2.5, 2.5) }; }).sort((a, b) => b.f - a.f).slice(0, n).map((x) => x.nm);
  }
  // Calendário das seleções (semanas a partir de 1º de janeiro):
  // anos pares: Copa América e Eurocopa (múltiplos de 4, junho/julho) ou Copa do Mundo (2030, 2034...); Liga das Nações (fase de liga em set-nov dos anos pares, fase final em junho do ano seguinte)
  // anos ímpares: Eliminatórias europeias da Eurocopa (antes de 2028, 2032...) e da Copa (antes de 2030, 2034...), datas Fifa de março a novembro
  const QWIN = [11.9, 12.35, 22.9, 23.35, 35.9, 36.35, 40.9, 41.35, 45.9, 46.35];
  const NLWIN = [36.1, 36.55, 41.1, 41.55, 46.1, 46.55];
  function natGroupsUneven(s, ids, ng) { // potes por força, grupos de tamanhos diferentes (ex.: 34 seleções em 7 grupos)
    const sorted = byStrength(s, ids), groups = Array.from({ length: ng }, () => []);
    for (let p = 0; p * ng < sorted.length; p++) shuffle(sorted.slice(p * ng, (p + 1) * ng)).forEach((id, g) => groups[g].push(id));
    return groups;
  }
  function natRounds(groups) { // turno e returno em cada grupo (com folga quando o grupo é ímpar), juntando as rodadas de todos os grupos
    const per = groups.map((g) => roundRobin(g.length % 2 ? g.concat([null]) : g).map((r) => r.filter(([a, b]) => a !== null && b !== null)));
    const n = Math.max(...per.map((p) => p.length));
    return Array.from({ length: n }, (_, r) => per.flatMap((p) => p[r] || []));
  }
  const natHas = (s, id, name) => !!(s.comps[id] && s.comps[id].name === name);
  // Torneios reais (elencos.json > torneios, atualizados pela rotina): lista de participantes por edição, ex. ASI2027, AFR2027, NL {season, A, B, C, D}
  let TORN = null;
  function setTorneios(d) { if (d && typeof d === "object") TORN = d; }
  const realList = (key, all) => { const l = TORN && Array.isArray(TORN[key]) ? TORN[key].filter((n) => all.includes(n)) : []; return l; };
  // Calendário das seleções (semanas a partir de 1º de janeiro)
  const W2 = (Y0, list) => list.map((x) => 52 * (Y0 - START_YEAR) + x); // semanas absolutas de um ano
  const AFR_YEARS = (Y) => Y === 2027 || Y === 2028 || Y === 2031 || Y === 2033 || (Y >= 2035 && Y % 2 === 1);
  function createNatCups(s, Y) {
    if (!SELEC) return;
    const B = 52 * (Y - START_YEAR), all = selNames(), now = s.T;
    const byConf = (cf) => all.filter((n) => confOf(n) === cf);
    const uefa = byConf("UEFA");
    s.natQ = s.natQ || {};
    const outNote = (ids, nm) => { for (const id of ntJobs(s)) { const t = s.teams[id]; if (ids.includes(id)) continue; const cf = confOf(t.name);
      const mineComp = { "Copa do Mundo": true, Eurocopa: cf === "UEFA", "Copa América": cf === "CONMEBOL" || cf === "CONCACAF", "Copa Africana de Nações": cf === "CAF", "Copa da Ásia": cf === "AFC", "Copa Ouro": cf === "CONCACAF", "Copa das Nações da OFC": cf === "OFC" }[nm];
      if (mineComp) { s.ntOut = (Array.isArray(s.ntOut) ? s.ntOut : []).filter((x) => x.y >= Y - 1); s.ntOut.push({ y: Y, comp: nm, team: t.name }); } } };
    // torneio com grupos de 4 e mata-mata em jogo único, campo neutro
    const mk = (id, nm, names, ng, rounds, ko, thirds) => {
      const full = nm + " " + Y; if (natHas(s, id, full) || now >= B + rounds[0] - 0.3 || names.length !== ng * 4) return;
      const ids = names.map((n) => ntTeam(s, n).id); outNote(ids, nm);
      const groups = drawGroups(s, ids, ng);
      const c = newComp(s, id, full, ids, "gr", { order: byStrength(s, ids), prize: 0, cont: true, groups, nat: true, thirds: thirds || 0 });
      addRounds(s, c, groupRounds(groups).slice(0, 3), rounds.map((x) => B + x));
      c.plan = plan(ko.map(([n, t]) => [n, 1, [t]]), B);
    };
    // participantes: lista real da edição (se houver) completada pelos mais fortes da confederação
    const field = (key, pool, n) => { const r = realList(key, pool).slice(0, n); return r.concat(ntPick(s, pool.filter((x) => !r.includes(x)), n - r.length)); };
    // Eliminatórias (ntq): grupos com turno e returno; classificados por posição até completar as vagas; next = fase seguinte
    const qual = (id, nm, names, ng, Ts, target, ty, slots, next) => {
      if (natHas(s, id, nm) || now >= Ts[0] - 0.3 || names.length < 2) return;
      const ids = names.map((n) => ntTeam(s, n).id), groups = natGroupsUneven(s, ids, ng);
      const c = newComp(s, id, nm, ids, "ntq", { groups, nat: true, prize: 0, cont: true, target, ty, slots, next: next || null });
      const fx = natRounds(groups);
      addRounds(s, c, fx, fx.map((_, r) => Ts[Math.min(r, Ts.length - 1)] + (r >= Ts.length ? (r - Ts.length + 1) * 0.3 : 0)));
    };
    const Q10 = (Y0) => W2(Y0, QWIN); // as 10 datas Fifa de um ano (mar, jun, set, out, nov; 2 jogos cada)
    const SEP_MAR = (Y0) => W2(Y0, [35.9, 36.35, 40.9, 41.35, 45.9, 46.35]).concat(W2(Y0 + 1, [11.9, 12.35]));
    // ===== UEFA =====
    if (Y % 4 === 3) qual("EUQ", "Eliminatórias da Eurocopa " + Y, uefa, Math.ceil(uefa.length / 5.5), Q10(Y), "EUR", Y + 1, 24);
    if (Y % 4 === 1 && Y + 1 >= 2030) qual("WCQ", "Eliminatórias europeias da Copa " + Y, uefa, Math.ceil(uefa.length / 4.6), Q10(Y), "CMU", Y + 1, 16);
    if (Y >= 2028 && Y % 2 === 0) { // Liga das Nações: Ligas A, B, C (grupos de 4) e D; sobe o líder de cada grupo, desce o último
      const tag = Y + "/" + String(Y + 1).slice(2), tiers = nlTiers(s, Y, uefa);
      [["NLA", "Liga A", tiers.A], ["NLB", "Liga B", tiers.B], ["NLC", "Liga C", tiers.C], ["NLD", "Liga D", tiers.D]].forEach(([id, lg, names]) => {
        const nm = "Liga das Nações " + tag + " · " + lg;
        if (names.length < 4 || natHas(s, id, nm) || now >= B + NLWIN[0] - 0.3) return;
        const ids = names.map((n) => ntTeam(s, n).id), groups = ids.length % 4 === 0 ? drawGroups(s, ids, ids.length / 4) : natGroupsUneven(s, ids, Math.max(1, Math.round(ids.length / 4)));
        const c = newComp(s, id, nm, ids, "ntg", { groups, nat: true, prize: 0, cont: true, tier: lg.slice(-1), nlYear: Y, fin: id === "NLA" ? { T: 52 * (Y + 1 - START_YEAR) + 22.7, name: "Liga das Nações " + tag + " (fase final)", fid: "NLF" } : null });
        const fx = natRounds(groups);
        addRounds(s, c, fx, fx.map((_, r) => B + NLWIN[Math.min(r, 5)] + (r > 5 ? 0.2 : 0)));
      });
    }
    if (Y >= 2028 && Y % 4 === 0) mk("EUR", "Eurocopa", (() => { const q = (s.natQ.EUR || {})[Y]; return q && q.length >= 24 ? q.slice(0, 24).filter((n) => all.includes(n)) : field("EUR" + Y, uefa, 24); })(), 6, [23.5, 24.15, 24.8], [["Oitavas", 25.45], ["Quartas", 26.1], ["Semifinal", 26.75], ["Final", 27.4]], 4);
    // ===== CONMEBOL =====
    if (Y >= 2028 && Y % 4 === 0) qual("SAQ", "Eliminatórias sul-americanas da Copa " + Y + "/" + String(Y + 1).slice(2), byConf("CONMEBOL"), 1, W2(Y, [11.9, 12.35, 35.9, 36.35, 40.9, 41.35, 45.9, 46.35]).concat(Q10(Y + 1)), "CMUSA", Y + 2, 6);
    if (Y >= 2028 && Y % 4 === 0) mk("CAM", "Copa América", byConf("CONMEBOL").concat(ntPick(s, byConf("CONCACAF"), 6)), 4, [23.55, 24.25, 24.95], [["Quartas", 25.65], ["Semifinal", 26.35], ["Final", 27.05]]);
    // ===== CONCACAF =====
    if (Y % 4 === 3 && Y + 3 >= 2030) { // Eliminatórias da Copa: 2ª fase (24 seleções, grupos de 4, set/2027 a mar/2028) e fase final (12, jun/2028 a out/2029)
      const cc = ntPick(s, byConf("CONCACAF"), 24);
      qual("CCQ", "Eliminatórias da Concacaf para a Copa " + (Y + 3) + " · 2ª fase", cc, 6, SEP_MAR(Y), "CCQ2", Y + 3, 12,
        { id: "CCF", name: "Eliminatórias da Concacaf para a Copa " + (Y + 3) + " · fase final", ng: 3, Ts: W2(Y + 1, [22.9, 23.35]).concat(W2(Y + 2, [35.9, 36.35, 40.9, 41.35])), target: "CMUCC", ty: Y + 3, slots: 6 });
    }
    if (Y >= 2028 && Y % 2 === 0) { // Liga das Nações da Concacaf (fase de grupos set-nov; fase final da Liga A em março)
      const rk = ntPick(s, byConf("CONCACAF"), 40), tag = Y + "/" + String(Y + 1).slice(2);
      [["CNA", "Liga A", rk.slice(0, 16)], ["CNB", "Liga B", rk.slice(16, 32)], ["CNC", "Liga C", rk.slice(32)]].forEach(([id, lg, names]) => {
        const nm = "Liga das Nações da Concacaf " + tag + " · " + lg;
        if (names.length < 3 || natHas(s, id, nm) || now >= B + NLWIN[0] - 0.3) return;
        const ids = names.map((n) => ntTeam(s, n).id), groups = ids.length % 4 === 0 ? drawGroups(s, ids, ids.length / 4) : natGroupsUneven(s, ids, Math.max(1, Math.round(ids.length / 3.5)));
        const c = newComp(s, id, nm, ids, "ntg", { groups, nat: true, prize: 0, cont: true, fin: id === "CNA" ? { T: 52 * (Y + 1 - START_YEAR) + 12.6, name: "Liga das Nações da Concacaf " + tag + " (fase final)", fid: "CNF" } : null });
        const fx = natRounds(groups);
        addRounds(s, c, fx, fx.map((_, r) => B + NLWIN[Math.min(r, 5)] + 0.15));
      });
    }
    if (Y >= 2027 && Y % 2 === 1) mk("OUR", "Copa Ouro", field("OUR" + Y, byConf("CONCACAF"), 16), 4, [24.1, 24.6, 25.1], [["Quartas", 25.8], ["Semifinal", 26.4], ["Final", 27.0]]);
    // ===== CAF =====
    if (AFR_YEARS(Y)) mk("AFR", "Copa Africana de Nações", field("AFR" + Y, byConf("CAF"), 24), 6, Y === 2027 ? [24.0, 24.6, 25.2] : [2.0, 2.6, 3.2], (Y === 2027 ? [25.9, 26.5, 27.1, 27.7] : [3.9, 4.5, 5.1, 5.7]).map((t, i) => [["Oitavas", "Quartas", "Semifinal", "Final"][i], t]), 4);
    if (Y % 4 === 0 && Y + 2 >= 2030) qual("AFQ", "Eliminatórias africanas da Copa " + Y + "/" + String(Y + 1).slice(2), byConf("CAF"), 9, W2(Y, [11.9, 12.35, 35.9, 36.35, 40.9, 41.35, 45.9, 46.35]).concat(W2(Y + 1, [11.9, 12.35])), "CMUAF", Y + 2, 9);
    // ===== AFC =====
    if (Y >= 2027 && (Y - 2027) % 4 === 0) mk("ASI", "Copa da Ásia", field("ASI" + Y, byConf("AFC"), 24), 6, Y === 2027 ? [1.1, 1.65, 2.2] : [1.1, 1.65, 2.2], [["Oitavas", 2.9], ["Quartas", 3.5], ["Semifinal", 4.1], ["Final", 4.7]], 4);
    if (Y % 4 === 3 && Y + 3 >= 2030) { // 2ª fase (36, grupos de 4, set/2027 a mar/2028) e 3ª fase (18, grupos de 6, jun/2028 a mar/2029; 2 por grupo e 2 melhores terceiros)
      const as = ntPick(s, byConf("AFC"), 36);
      qual("ASQ", "Eliminatórias asiáticas da Copa " + (Y + 3) + " · 2ª fase", as, 9, SEP_MAR(Y), "ASQ2", Y + 3, 18,
        { id: "ASF", name: "Eliminatórias asiáticas da Copa " + (Y + 3) + " · 3ª fase", ng: 3, Ts: W2(Y + 1, [22.9, 23.35, 35.9, 36.35, 40.9, 41.35, 45.9, 46.35]).concat(W2(Y + 2, [11.9, 12.35])), target: "CMUAS", ty: Y + 3, slots: 8 });
    }
    // ===== OFC =====
    if (Y >= 2028 && Y % 4 === 0) mk("OFN", "Copa das Nações da OFC", field("OFN" + Y, byConf("OFC"), 8), 2, [23.6, 24.2, 24.8], [["Semifinal", 25.5], ["Final", 26.1]]);
    if (Y % 4 === 0 && Y + 2 >= 2030) qual("OFQ", "Eliminatórias da OFC para a Copa " + (Y + 2), byConf("OFC"), 2, W2(Y, [35.9, 36.35, 40.9, 41.35, 45.9, 46.35]).concat(W2(Y + 1, [11.9, 12.35, 22.9, 23.35])), "CMUOF", Y + 2, 1);
    // ===== Copa do Mundo (48): classificados das Eliminatórias de cada confederação; sem Eliminatórias, os mais fortes =====
    if (Y >= 2030 && (Y - 2030) % 4 === 0) {
      const Q = { UEFA: ["CMU", 16], CAF: ["CMUAF", 9], AFC: ["CMUAS", 8], CONMEBOL: ["CMUSA", 6], CONCACAF: ["CMUCC", 6], OFC: ["CMUOF", 1] }, got = [];
      for (const [cf, [k, n]] of Object.entries(Q)) { const q = ((s.natQ[k] || {})[Y] || []).filter((x) => all.includes(x) && !got.includes(x)).slice(0, n); got.push(...q, ...ntPick(s, byConf(cf).filter((x) => !q.includes(x) && !got.includes(x)), n - q.length)); }
      got.push(...ntPick(s, all.filter((n) => !got.includes(n) && confOf(n) !== "UEFA"), 2)); // repescagem intercontinental
      const real = realList("CMU" + Y, all); const fieldWC = real.length === 48 ? real : got;
      mk("CMU", "Copa do Mundo", fieldWC, 12, [23.55, 24.2, 24.85], [["16 avos de final", 25.5], ["Oitavas", 26.1], ["Quartas", 26.7], ["Semifinal", 27.3], ["Final", 27.9]], 8);
    }
    s.q.sort((a, b) => a.T - b.T);
    ntFriendlies(s, Y);
  }
  // Divisões da Liga das Nações: começa pela composição real (torneios.NL) e depois segue o acesso e o descenso do jogo
  function nlTiers(s, Y, uefa) {
    const R = TORN && TORN.NL, ok = (l) => (l || []).filter((n) => uefa.includes(n));
    if (R && (R.season === Y || !s.nlTiers)) { s.nlTiers = { A: ok(R.A), B: ok(R.B), C: ok(R.C), D: ok(R.D) }; }
    if (!s.nlTiers) { const rk = ntPick(s, uefa, uefa.length); s.nlTiers = { A: rk.slice(0, 16), B: rk.slice(16, 32), C: rk.slice(32, 48), D: rk.slice(48) }; }
    const t = s.nlTiers, seen = new Set([...t.A, ...t.B, ...t.C, ...t.D]);
    uefa.filter((n) => !seen.has(n)).forEach((n) => t.D.push(n)); // seleção nova entra na Liga D
    return t;
  }
  // Amistosos: nas datas Fifa em que a minha seleção não tem jogo oficial, 2 amistosos contra seleções de força parecida
  function ntFriendlies(s, Y) {
    if (!SELEC) return;
    const B = 52 * (Y - START_YEAR), rk = ntRank(s);
    for (const id of ntJobs(s)) {
      const t = s.teams[id], cid = "AMI_" + id, nm = "Amistosos " + Y + " · " + t.name;
      const busy = (T) => s.q.some((rd) => Math.abs(rd.T - T) < 1.2 && rd.fx.some((m) => m[0] === id || m[1] === id));
      const my = rk.indexOf(t.name), near = rk.filter((n) => n !== t.name && Math.abs(rk.indexOf(n) - my) <= 12);
      const add = [];
      for (let w = 0; w < QWIN.length; w += 2) {
        const T1 = B + QWIN[w] + 0.05, T2 = B + QWIN[w + 1] + 0.05;
        if (T1 < s.T + 0.5 || busy(T1) || busy(T2)) continue;
        const [o1, o2] = shuffle(near.slice()).slice(0, 2);
        if (!o1 || !o2) continue;
        add.push([T1, [ntTeam(s, o1).id, id]], [T2, [id, ntTeam(s, o2).id]]);
      }
      if (!add.length) continue;
      let c = s.comps[cid];
      if (!c || c.name !== nm || c.done) c = newComp(s, cid, nm, [id], "ntf", { nat: true, prize: 0, cont: true });
      for (const [T, [h, a]] of add) { for (const x of [h, a]) if (!c.ids.includes(x)) { c.ids.push(x); c.tab[x] = Object.assign(emptyRow(), { cr: "EN" }); } s.q.push({ T, c: cid, k: "tab", fx: [[h, a]] }); c.R++; }
      s.q.sort((a, b) => a.T - b.T);
    }
  }
  // Fim das Eliminatórias: classificados por grupo (1º e 2º; depois os melhores 3º e 4º, até completar as vagas)
  function natQualEnd(s, c) {
    const byPos = Array.from({ length: Math.max(...c.groups.map((g) => g.length)) }, () => []);
    c.groups.forEach((g) => sortTab(g, c.tab).forEach((id, i) => byPos[i] && byPos[i].push(id)));
    let out = [];
    for (const lst of byPos) { const r = sortTab(lst, c.tab); if (out.length + r.length <= c.slots) out = out.concat(r); else { out = out.concat(r.slice(0, c.slots - out.length)); break; } }
    s.natQ = s.natQ || {}; (s.natQ[c.target] = s.natQ[c.target] || {})[c.ty] = out.map((id) => s.teams[id].name);
    c.qualified = out;
    const nx = c.next; // próxima fase das Eliminatórias com os classificados desta
    if (nx && !natHas(s, nx.id, nx.name) && out.length >= nx.ng * 2) {
      const groups = natGroupsUneven(s, out.slice(), nx.ng);
      const k = newComp(s, nx.id, nx.name, out.slice(), "ntq", { groups, nat: true, prize: 0, cont: true, target: nx.target, ty: nx.ty, slots: nx.slots });
      const fx = natRounds(groups); addRounds(s, k, fx, fx.map((_, r) => nx.Ts[Math.min(r, nx.Ts.length - 1)] + (r >= nx.Ts.length ? (r - nx.Ts.length + 1) * 0.3 : 0)));
    }
  }
  // Fim da fase de liga da Liga das Nações: os 4 líderes da Liga A vão à fase final (semifinal e final, campo neutro)
  function natLeagueEnd(s, c) {
    if (c.tier && s.nlTiers) { // Liga das Nações da UEFA: o líder de cada grupo sobe, o último desce
      const T = s.nlTiers, up = { B: "A", C: "B", D: "C" }, dn = { A: "B", B: "C", C: "D" }, nm = (id) => s.teams[id].name;
      s.nlMove = s.nlMove || {}; const mv = (s.nlMove[c.nlYear] = s.nlMove[c.nlYear] || []);
      c.groups.forEach((g) => { const o = sortTab(g, c.tab); if (up[c.tier]) mv.push([nm(o[0]), c.tier, up[c.tier]]); if (dn[c.tier] && o.length >= 4) mv.push([nm(o[o.length - 1]), c.tier, dn[c.tier]]); });
      if (["NLA", "NLB", "NLC", "NLD"].every((k) => s.comps[k] && s.comps[k].nlYear === c.nlYear && (s.comps[k].done || s.comps[k] === c))) {
        // descem da Liga C só tantos quantos sobem da D (os piores últimos colocados), para as divisões não mudarem de tamanho
        const upD = mv.filter((m) => m[1] === "D").length, cDown = mv.filter((m) => m[1] === "C" && m[2] === "D");
        const ptsOf = (n) => { const id = (s.comps.NLC && s.comps.NLC.ids.find((x) => s.teams[x].name === n)); const r = id != null && s.comps.NLC.tab[id]; return r ? r.pts * 1000 + (r.gf - r.ga) : 0; };
        const keepC = new Set(cDown.sort((a, b) => ptsOf(a[0]) - ptsOf(b[0])).slice(upD).map((m) => m[0]));
        for (const [n, f, t] of mv) { if (f === "C" && t === "D" && keepC.has(n)) continue; T[f] = T[f].filter((x) => x !== n); if (!T[t].includes(n)) T[t].push(n); }
        delete s.nlMove[c.nlYear];
      }
    }
    if (!c.fin) return;
    const W = c.groups.map((g) => sortTab(g, c.tab)[0]), order = sortTab(W, c.tab);
    const k = newComp(s, c.fin.fid || "NLF", c.fin.name, order, "cup", { order, prize: 0, cont: true, nat: true });
    k.plan = plan([["Semifinal", 1, [c.fin.T]], ["Final", 1, [c.fin.T + 0.6]]], 0);
    startStage(s, k, seededPairs(order).map(([b, w]) => [b, w]));
  }
  // Saves que já estão no meio do ano: cria o que ainda der tempo; antes do 1º jogo de cada torneio, atualiza as convocações
  function natCatchup(s) {
    if (!SELEC || !s.teams) return;
    createNatCups(s, yearOf(s.T));
    for (const k of ["CAM", "CMU", "EUR", "EUQ", "WCQ", "NLA", "NLB", "NLC", "NLD", "SAQ", "AFR", "ASI", "OUR", "OFN", "AFQ", "ASQ", "CCQ", "OFQ", "CNA", "CNB", "CNC"]) { const c = s.comps[k]; if (c && !c.done && c.rDone === 0) ntRefresh(s, c.ids); }
  }
  // Assumir uma seleção (soma às que já treino) ou largar uma (drop = true)
  function takeNational(s, name, drop) {
    const jobs = ntJobs(s);
    if (drop) {
      const t = Object.values(s.teams).find((x) => x.nt && x.name === name); if (!t) return null;
      if (s.user === t.id) { const c = myClubs(s); if (c.length) switchClub(s, c[0]); }
      s.ntJobs = jobs.filter((id) => id !== t.id); if (s.ntCalls) delete s.ntCalls[name];
      return null;
    }
    if (!SELEC || !SELEC[name]) return "Seleção sem convocação carregada.";
    if (s.free) return "Você precisa estar num clube.";
    if (!s.clubs || !s.clubs.length) s.clubs = [s.user];
    const t = ntTeam(s, name);
    if (!jobs.includes(t.id)) { s.ntJobs = jobs.concat(t.id); s.ntConf = s.ntConf || {}; s.ntConf[t.id] = 60; try { ntFriendlies(s, yearOf(s.T)); } catch (e) {} }
    s.ntOffers = (s.ntOffers || []).filter((o) => o.name !== name);
    return null;
  }
  const ntTeamOf = (s, id) => { const t = id != null && s.teams[id]; return t && t.nt && ntJobs(s).includes(id) ? t : null; };
  // Convocação: jogadores com a nacionalidade (Transfermarkt) em clubes do jogo e de fora, mais os da última lista real
  // Datas de convocação como na vida real: a lista sai uns 10 dias antes de cada data Fifa (4 semanas antes de Copa do Mundo,
  // Eurocopa e Copa América) e só pode mudar até o primeiro jogo da data; durante a data ou o torneio fica fechada.
  function ntCallWin(s, id) {
    let T0 = null, cid = null;
    for (const rd of s.q) if (rd.fx.some((m) => m[0] === id || m[1] === id)) { T0 = rd.T; cid = rd.c; break; }
    if (T0 == null) return { open: false, none: true };
    const c = s.comps[cid], lead = /^(CAM|CMU|EUR|AFR|ASI|OUR|OFN)(_K)?$/.test(cid) ? 4 : 1.5;
    const hl = (s.hist || {})[id] || [], last = hl.length ? hl[hl.length - 1].T : -99, mid = T0 - last < 2;
    return { open: !mid && s.T >= T0 - lead, mid, callT: T0 - lead, T0, comp: c ? c.name.replace(/ \(mata-mata\)$/, "").replace(/ · .*$/, "") : "" };
  }
  function ntLocked(s, id) {
    if (id == null) return null;
    const w = ntCallWin(s, id);
    if (w.mid) return `A convocação está fechada durante esta data Fifa (${w.comp}).`;
    return null; // fora das datas Fifa a lista pode ser preparada; no dia da convocação vem o aviso
  }
  // Aviso no dia da convocação (uma vez por data Fifa ou torneio)
  // Jogadores da seleção acompanham o clube: OVR, idade e lesão (quem se machucou no clube chega machucado)
  function ntSync(s, ids) {
    const k = (x) => String(x || "").toLowerCase(), idx = {};
    for (const t of Object.values(s.teams)) if (!t.nt) for (const p of t.players) idx[k(p.name) + "|" + k(t.name)] = p;
    for (const p of s.ext || []) idx[k(p.name) + "|" + k(p.club)] = p;
    for (const id of ids) { const t = s.teams[id]; if (!t || !t.nt) continue;
      for (const p of t.players) { const c = idx[k(p.name) + "|" + k(p.club)]; if (!c) continue; p.ov = c.ov; p.age = c.age; p.inj = Math.max(c.inj || 0, 0); } }
  }
  function ntCallTick(s, res) {
    if (s.free) return;
    s.ntCallN = s.ntCallN || {}; s.ntCallL = s.ntCallL || {};
    const jobs = ntJobs(s); if (jobs.length) ntSync(s, jobs);
    const say = (msg) => { s.notices = s.notices || []; s.notices.push(msg); if (res && res.notes) res.notes.push(`<span class="warn">${msg}</span>`); };
    for (const id of jobs) {
      const w = ntCallWin(s, id); if (!w.open) continue;
      const t = s.teams[id], key = id + "|" + w.T0;
      const ok = ntCallConfirmed(s, id, w.T0);
      if (s.ntCallN[id] !== key) { s.ntCallN[id] = key; if (!ok)
        say(`📋 Dia de convocação da seleção ${t.name}: ${w.comp}, jogos a partir de ${dateOf(w.T0).slice(0, 10)}. Faça a convocação em Mais > Seleções até a véspera do primeiro jogo.`); }
      if (s.T >= w.T0 - 1 && s.ntCallL[id] !== key) { s.ntCallL[id] = key; // último aviso: até uma semana antes do primeiro jogo, com os lesionados da lista
        const inj = t.players.filter((p) => p.inj > 0).map((p) => `${p.name} (${p.inj} jogo${p.inj > 1 ? "s" : ""})`);
        if (!ok || inj.length) say(`⏰ Último dia para mexer na convocação da seleção ${t.name}: jogos a partir de ${dateOf(w.T0).slice(0, 10)} (${w.comp}). ${inj.length ? "Lesionados na lista: " + inj.join(", ") + "." : "Nenhum convocado lesionado."}`); }
    }
  }
  function ntCallNext(s, id) { const w = ntCallWin(s, id); return w.none || w.mid ? null : { callT: w.callT, T0: w.T0, comp: w.comp, open: w.open }; }
  const ntCallConfirmed = (s, id, T0) => !!(s.ntCallOk && s.ntCallOk[id] === id + "|" + T0);
  function ntCallOpen(s) { return ntJobs(s).map((id) => ({ id, name: s.teams[id].name, ...ntCallWin(s, id) })).filter((w) => w.open && !ntCallConfirmed(s, w.id, w.T0)); } // já convocou: some da aba Jogo
  function ntPool(s, id) {
    const t = ntTeamOf(s, id); if (!t) return null;
    const N = t.name, k = (x) => String(x || "").toLowerCase(), out = [], seen = new Set();
    const add = (p, club, real) => { const key = k(p.name) + "|" + k(club); if (seen.has(key)) return; seen.add(key); out.push({ name: p.name, club, pos: p.pos, sp: p.sp, ov: p.ov, age: p.age, value: p.value || 0, real: !!real, inj: p.inj || 0 }); };
    const realN = new Set(((SELEC && SELEC[N] && SELEC[N].players) || []).map((q) => k(q.name)));
    for (const x of Object.values(s.teams)) if (!x.nt) for (const p of x.players) if (p.nat === N || p.nat2 === N) add(p, x.name, realN.has(k(p.name)));
    for (const p of s.ext || []) if (p.nat === N || p.nat2 === N) add(p, p.club, realN.has(k(p.name)));
    const have = new Set(out.map((p) => k(p.name)));
    if (SELEC && SELEC[N]) { const save = s.ntCalls; s.ntCalls = null; const sq = ntSquad(s, N) || []; s.ntCalls = save; for (const p of sq) if (!have.has(k(p.name))) add(p, p.club, true); }
    const cur = new Set(t.players.map((p) => k(p.name) + "|" + k(p.club)));
    out.forEach((p) => (p.called = cur.has(k(p.name) + "|" + k(p.club))));
    return { id: t.id, team: N, own: !!ntMineCall(s, N), locked: ntLocked(s, t.id), players: out, hasNat: out.some((p) => !p.real) || Object.values(s.teams).some((x) => !x.nt && x.players.some((p) => p.nat)) };
  }
  function ntCallSet(s, id, list) { // list: [{name, club}] ou null para voltar à convocação real
    const t = ntTeamOf(s, id); if (!t) return "Você não treina esta seleção.";
    const lk = ntLocked(s, t.id); if (lk) return lk;
    s.ntCalls = s.ntCalls || {};
    const markDone = () => { const w = ntCallWin(s, t.id); if (!w.none && !w.mid) { s.ntCallOk = s.ntCallOk || {}; s.ntCallOk[t.id] = t.id + "|" + w.T0; } }; // convocação confirmada para a próxima data Fifa
    if (!list) { delete s.ntCalls[t.name]; ntRefresh(s, [t.id]); markDone(); return null; }
    const pool = ntPool(s, t.id).players, k = (x) => String(x || "").toLowerCase();
    const pick = list.map((x) => pool.find((p) => k(p.name) === k(x.name) && k(p.club) === k(x.club))).filter(Boolean);
    if (pick.length < 23 || pick.length > 26) return "Convoque de 23 a 26 jogadores.";
    if (pick.filter((p) => p.pos === "GK").length < 3) return "Convoque pelo menos 3 goleiros.";
    s.ntCalls[t.name] = pick.map((p) => ({ name: p.name, club: p.club, pos: p.pos, sp: p.sp, age: p.age, value: p.value }));
    ntRefresh(s, [t.id]); markDone();
    return null;
  }
  // Ranking de força das seleções (média dos 14 melhores OVR do elenco atual)
  function ntRank(s) {
    if (!SELEC) return [];
    if (s._ntRk && s._ntRk.T === s.T) return s._ntRk.l;
    const l = selNames().map((n) => { const t = Object.values(s.teams).find((x) => x.nt && x.name === n); const ps = t ? t.players : ntSquad(s, n); return { n, f: ps ? ntPower(ps) : 50 }; }).sort((a, b) => b.f - a.f).map((x) => x.n);
    Object.defineProperty(s, "_ntRk", { value: { T: s.T, l }, enumerable: false, configurable: true, writable: true });
    return l;
  }
  // Convites de seleções: chegam em janeiro, ao fim de cada torneio de seleções e quando sou campeão (clube ou seleção).
  // Quanto maior a minha reputação, mais forte a seleção que pode me chamar (reputação 85+ = qualquer uma).
  function ntInvites(s, res, why) {
    if (s.free || s.ntRefuse || !SELEC) return;
    const rk = ntRank(s), rep = s.rep || 50, mine = new Set(ntJobs(s).map((id) => s.teams[id].name));
    const best = Math.max(1, Math.round(rep >= 85 ? 1 : rep >= 75 ? 4 + (85 - rep) * 0.6 : rep >= 60 ? 10 + (75 - rep) * 1.1 : 27 + (60 - rep) * 1.2));
    const pool = rk.map((n, i) => ({ n, r: i + 1 })).filter((x) => x.r >= best && x.r <= best + 14 && !mine.has(x.n) && !(s.ntOffers || []).some((o) => o.name === x.n));
    if (!pool.length) return;
    const k = Math.random() < 0.35 ? 2 : 1, picks = shuffle(pool.slice(0, 8)).slice(0, k);
    s.ntOffers = (s.ntOffers || []).concat(picks.map((x) => ({ name: x.n, rank: x.r, conf: confOf(x.n), why, T: s.T }))).slice(-6);
    const msg = `🌎 Convite para treinar ${picks.length > 1 ? "seleções" : "a seleção"}: ${picks.map((x) => x.n).join(", ")}. Veja na aba Jogo ou em Mais.`;
    if (!res) { s.notices = s.notices || []; s.notices.push(msg); return; }
    if (res) res.notes.push(`<span class="warn">🌎 Convite para treinar ${picks.length > 1 ? "seleções" : "a seleção"}: ${picks.map((x) => x.n).join(", ")}. Veja na aba Jogo ou em Mais.</span>`);
  }
  function ntOfferAnswer(s, name, ok) {
    s.ntOffers = (s.ntOffers || []).filter((o) => o.name !== name);
    return ok ? takeNational(s, name) : null;
  }
  // Treinar seleção forte valoriza o técnico também para os clubes (0 a 0,5)
  function ntBoost(s) {
    const rk = ntRank(s); let b = 0;
    for (const id of ntJobs(s)) { const r = rk.indexOf(s.teams[id].name) + 1; if (r > 0) b = Math.max(b, 0.5 * (1 - (r - 1) / 40)); }
    return Math.max(0, b);
  }
  // ---------- Cobrança da federação (seleções que eu treino) ----------
  // Meta por competição pela força da seleção entre as participantes; confiança sobe e desce a cada jogo e no fim de cada competição.
  // Confiança abaixo de 20% = demissão da seleção.
  const NT_TOUR = /^(CAM|CMU|EUR|AFR|ASI|OUR|OFN|NLF|CNF)(_K)?$/;
  function ntGoalFor(s, id, c) {
    if (!c || c.after === "ntf") return null;
    const key = c.id.replace(/_K$/, ""), base = s.comps[key] || c;
    if (NT_TOUR.test(c.id)) {
      const ids = base.ids || c.ids, n = ids.length, exp = byStrength(s, ids).indexOf(id) + 1; if (exp < 1) return null;
      const ko16 = n >= 24; // há oitavas
      const g = exp === 1 ? ["Ser campeão", 5] : exp <= 2 ? ["Chegar à final", 4] : exp <= 4 ? ["Chegar à semifinal", 3] : exp <= 8 ? ["Chegar às quartas de final", 2] : ko16 && exp <= 14 ? ["Chegar às oitavas", 1] : ["Passar da fase de grupos", 0.5];
      return { kind: "tour", key, comp: base.name.replace(/ \(mata-mata\)$/, ""), txt: g[0], need: g[1] };
    }
    if (c.after === "ntq" || c.after === "ntg") {
      const grp = (c.groups || []).find((g) => g.includes(id)); if (!grp) return null;
      const exp = byStrength(s, grp).indexOf(id) + 1, n = grp.length;
      if (c.after === "ntq") { const per = c.slots / c.groups.length; const g = exp <= Math.max(1, Math.floor(per)) ? ["Classificar", 0] : ["Terminar entre os " + Math.min(n - 1, Math.max(2, Math.ceil(per) + 1)) + " primeiros do grupo", Math.min(n - 1, Math.max(2, Math.ceil(per) + 1))];
        return { kind: "q", key, comp: c.name, txt: g[0], pos: g[1] }; }
      const g = exp === 1 ? ["Vencer o grupo", 1] : exp === n ? ["Não terminar em último no grupo", n - 1] : ["Terminar entre os 2 primeiros do grupo", 2];
      return { kind: "g", key, comp: c.name, txt: g[0], pos: g[1] };
    }
    return null;
  }
  function ntSay(s, res, msg) { if (res && res.notes) res.notes.push(msg); else { s.notices = s.notices || []; s.notices.push(msg.replace(/<[^>]+>/g, "")); } }
  function ntFire(s, res, id, why) {
    const t = s.teams[id]; if (!t) return;
    takeNational(s, t.name, true);
    ntSay(s, res, `🚫 <b>Demitido da seleção ${t.name}</b>: ${why}`);
    s.rep = clamp((s.rep || 50) - 4, 0, 100);
  }
  function ntConfAdd(s, res, id, d, why) {
    s.ntConf = s.ntConf || {}; const cf = clamp100((s.ntConf[id] == null ? 60 : s.ntConf[id]) + d); s.ntConf[id] = cf;
    if (cf < 20) ntFire(s, res, id, why || `a federação perdeu a confiança (${Math.round(cf)}%).`);
  }
  function ntAfterMatch(s, id, gf, ga, c, res) {
    s.ntGoals = s.ntGoals || {};
    const g = ntGoalFor(s, id, c); if (g) { const k = id + "|" + g.key + "|" + g.comp; if (!s.ntGoals[k]) s.ntGoals[k] = { ...g, id, done: 0 }; }
    const f = c && c.after === "ntf" ? 0.5 : 1;
    ntConfAdd(s, res, id, f * (gf > ga ? 3 : gf < ga ? (ga - gf >= 3 ? -7 : -4) : 0), `resultados ruins (${s.teams[id].name} ${gf} x ${ga}).`);
  }
  function ntGoalEval(s, c, res) {
    if (!s.ntGoals) return;
    const key = c.id.replace(/_K$/, ""), base = s.comps[key] || c;
    const end = c.id.endsWith("_K") || c.id === "NLF" || c.id === "CNF" || c.after === "ntq" || c.after === "ntg" || (c.after === "gr" && NT_TOUR.test(c.id) && !s.comps[c.id + "_K"]);
    if (!end) return;
    for (const [k, g] of Object.entries(s.ntGoals)) {
      if (g.done || g.key !== key || !ntJobs(s).includes(g.id)) continue;
      if (g.kind === "tour" && !c.id.endsWith("_K") && c.id !== "NLF" && c.id !== "CNF") continue;
      g.done = 1; const id = g.id, t = s.teams[id]; let ok, big = false;
      if (g.kind === "tour") { const run = ((s.cupRun || {})[key] || {})[id] || { rk: 0, ko: 0 }, got = c.champion === id ? 5 : run.rk || (run.ko ? 0.5 : 0); ok = got >= g.need; big = !ok && g.need - got >= 2; }
      else { const grp = (c.groups || []).find((x) => x.includes(id)) || [], pos = sortTab(grp, c.tab).indexOf(id) + 1;
        ok = g.kind === "q" ? (g.pos ? pos <= g.pos : (c.qualified || []).includes(id)) : pos <= g.pos; big = !ok && (g.kind === "q" && !g.pos); }
      ntSay(s, res, ok ? `🎯 Meta cumprida na seleção ${t.name} (${g.comp}): ${g.txt.toLowerCase()}.` : `🎯 Meta não cumprida na seleção ${t.name} (${g.comp}): ${g.txt.toLowerCase()}.`);
      ntConfAdd(s, res, id, ok ? (c.champion === id ? 15 : 10) : big ? -35 : -15, `meta não cumprida: ${g.txt.toLowerCase()} (${g.comp}).`);
    }
  }
  function ntBoard(s, id) { const cf = Math.round((s.ntConf || {})[id] == null ? 60 : s.ntConf[id]); return { conf: cf, goals: Object.values(s.ntGoals || {}).filter((g) => g.id === id && !g.done).map((g) => ({ comp: g.comp, txt: g.txt })) }; }
  function ntInfo(s) { s.ntOffers = (s.ntOffers || []).filter((o) => s.T - (o.T || 0) <= 8); return { callOpen: ntCallOpen(s), jobs: ntJobs(s).map((id) => ({ id, name: s.teams[id].name })), names: selNames(), out: Array.isArray(s.ntOut) ? s.ntOut : [], offers: s.ntOffers || [], refuse: !!s.ntRefuse, rank: ntRank(s) }; }
  // Mundial de Clubes (a cada 4 anos a partir de 2029): 32 clubes, 8 grupos de 4, oitavas, quartas, semi e final em jogo único.
  function createClubWorldCup(s, Y) {
    const B = 52 * (Y - START_YEAR), def = CONT.MUN;
    const champs = (cup) => { const out = []; s.honors.filter((h) => h.cup.indexOf(cup) === 0).sort((a, b) => b.year - a.year).forEach((h) => { const t = Object.values(s.teams).find((x) => x.name === h.club); if (t && !out.includes(t.id)) out.push(t.id); }); return out.slice(0, 4); };
    const take = (first, pool, n) => { const out = first.slice(0, n); byStrength(s, pool).forEach((id) => { if (out.length < n && !out.includes(id)) out.push(id); }); return out; };
    def.extras.forEach((n) => { // saves antigos ainda não têm esses clubes
      if (Object.values(s.teams).some((t) => t.name === n)) return;
      const nid = Math.max(...Object.keys(s.teams).map(Number)) + 1;
      mkTeam(s, nid, n, "EXT", null, def.ovr + rnd(-3, 3), { local: true, extra: true, fans: ri(200, 800) });
    });
    const eu = take(champs(CONT.UCL.name), s.comps.UCL ? s.comps.UCL.ids : qualifiers(s, CONT.UCL), 12);
    const sa = take(champs(CONT.LIB.name), s.comps.LIB ? s.comps.LIB.ids : qualifiers(s, CONT.LIB), 6);
    const ids = byStrength(s, eu.concat(sa, def.extras.map((n) => teamByName(s, n))));
    const groups = drawGroups(s, ids, 8);
    const c = newComp(s, "MUN", def.name + " " + Y, ids, "gr", { order: ids, prize: def.prize, cont: true, groups });
    addRounds(s, c, groupRounds(groups).slice(0, 3), [48.1, 49.1, 50.1].map((x) => B + x));
    c.plan = plan([["Oitavas", 1, [50.8]], ["Quartas", 1, [51.2]], ["Semifinal", 1, [51.5]], ["Final", 1, [51.8]]], B);
    s.q.sort((a, b) => a.T - b.T);
  }
  function createArgentina(s, Y) {
    const B = 52 * (Y - START_YEAR);
    s.season.ARG = Y;
    try { createArgCup(s, Y); } catch (e) {}
    // Liga Profesional: 2 torneios por ano (Apertura e Clausura), 30 clubes em 2 zonas de 15.
    // Cada clube joga 14 jogos na zona + 1 interzonal; os 8 primeiros de cada zona vão ao mata-mata.
    s.annual = {};
    s.lg.ARG1.forEach((i) => (s.annual[i] = { pts: 0, g: 0 }));
    [[1, "Apertura", 3, [20, 21.5, 23, 24.5]], [2, "Clausura", 29, [45, 46.5, 48, 49.5]]].forEach(([t, nm, off, kt]) => {
      const ids = shuffle(s.lg.ARG1), zones = drawGroups(s, ids, 2);
      const c = newComp(s, "ARG1_" + t, "Liga Profesional " + nm + " " + Y, ids, "arG", { groups: zones, t, B, key: "ARG1", country: "ARG", kt, nm });
      const fx = zoneRounds(zones);
      addRounds(s, c, fx, fx.map((_, r) => B + off + r * 1.05));
    });
    // Primera Nacional: 36 clubes em 2 zonas de 18 (ida e volta); campeões das zonas fazem a final; os 2 finalistas sobem.
    const ids2 = shuffle(s.lg.ARG2), z2 = drawGroups(s, ids2, 2);
    const c2 = newComp(s, "ARG2", "Primera Nacional " + Y, ids2, "arN", { groups: z2, B, key: "ARG2", country: "ARG" });
    const fx2 = groupRounds(z2);
    addRounds(s, c2, fx2, fx2.map((_, r) => B + 3 + r * 1.2));
  }
  function zoneRounds(zones) {
    const per = zones.map((z) => roundRobin(z.concat([null])).slice(0, z.length));
    return per[0].map((_, r) => {
      const fx = [], idle = [];
      per.forEach((p) => p[r].forEach(([a, b]) => { if (a === null) idle.push(b); else if (b === null) idle.push(a); else fx.push([a, b]); }));
      if (idle.length === 2) fx.push(r % 2 ? [idle[0], idle[1]] : [idle[1], idle[0]]);
      return fx;
    });
  }

  function mkTeam(s, id, name, country, lkey, base, extra) {
    const t = Object.assign({ id, name, country, lkey, base, fans: 150, players: genSquad(base, !!extra.local), formation: "4-4-2", tactic: "Equilibrada", lineup: [] }, extra);
    t.lineup = autoLineup(t);
    s.teams[id] = t;
    return t;
  }
  // ---- Finanças realistas ----
  // Receita anual dos 20 maiores clubes: Deloitte Football Money League (temporada 2025), em milhões de euros.
  const EURBRL = 6.13;
  const REV_REAL = { "Real Madrid": 1161, "Barcelona": 975, "Bayern de Munique": 861, "PSG": 837, "Liverpool": 836, "Manchester City": 829, "Arsenal": 822, "Manchester United": 793, "Tottenham": 673, "Chelsea": 584, "Inter de Milão": 537, "Borussia Dortmund": 531, "Atlético de Madrid": 455, "Aston Villa": 450, "Milan": 410, "Juventus": 402, "Newcastle": 398, "VfB Stuttgart": 296, "Benfica": 283, "West Ham": 276 };
  // Demais clubes (ESTIMATIVA): [valor médio do elenco da liga em R$ mi, receita ÷ valor do elenco do clube médio]. Série A do Brasil calibrada nos R$ 14,9 bi de 2025 (EY).
  const REV_LG = { BRA1: [660, 1.13], BRA2: [57, 1.3], BRA3: [5, 3], ARG1: [214, 1.1], ARG2: [19, 1], GER1: [1732, 0.9], GER2: [213, 1.6], ENG1: [4222, 0.6], ENG2: [701, 0.47], ESP1: [1831, 0.65], ESP2: [194, 0.8], POR1: [665, 0.6], POR2: [56, 0.45], ITA1: [1809, 0.63], ITA2: [230, 0.53], FRA1: [1449, 0.68], FRA2: [136, 0.9] };
  const squadValue = (t) => t.players.reduce((x, p) => x + (p.value || 0), 0);
  let REVK_BR = 0.45;
  function clubRev(t) { // receita anual estimada, em R$
    if (REV_REAL[t.name]) return REV_REAL[t.name] * 1e6 * EURBRL;
    if (t.country === "BRA" && REV_BR[t.name]) return REV_BR[t.name] * 1e6;
    if (t.country === "BRA") return Math.max(2e6, clubRev0(t) * REVK_BR);
    return clubRev0(t);
  }
  function clubRev0(t) {
    const L = REV_LG[t.lkey] || [100, 0.8], ref = L[0] * 1e6;
    // usa o valor do elenco REAL do clube (Transfermarkt), não o que eu montei: comprar jogadores não aumenta a receita
    return Math.max(2e6, L[1] * ref * Math.pow(Math.max(t.realSV || squadValue(t), 1) / ref, 0.85));
  }
  // Salário por jogador (anual, R$): salário real quando conhecido (Capology/imprensa, 2026);
  // senão, a média de quem tem o mesmo OVR na liga: WA[liga] × e^(0,15 × OVR), calibrada pelas folhas reais.
  const REAL_WAGE = {"bukayo saka":[110760000,"arsenal"],"boubacar kamara":[55380000,"aston villa"],"evanilson":[31382000,"bournemouth"],"mikkel damsgaard":[27690000,"brentford"],"igor thiago":[27690000,"brentford"],"pascal gross":[33228000,"brighton"],"reece james":[73840000,"chelsea"],"jorgen strand larsen":[44304000,"crystal palace"],"jordan pickford":[55380000,"everton"],"bernd leno":[47996000,"fulham"],"dominic calvert-lewin":[36920000,"leeds"],"virgil van dijk":[129220000,"liverpool"],"erling haaland":[193830000,"manchester city"],"marcus rashford":[110760000,"manchester united"],"bruno fernandes":[110760000,"manchester united"],"joelinton":[55380000,"newcastle"],"morgan gibbs-white":[40612000,"nottingham"],"granit xhaka":[40612000,"sunderland"],"sandro tonali":[73840000,"tottenham"],"omar marmoush":[137802400,"manchester city"],"ryan gravenberch":[130814200,"liverpool"],"jack grealish":[128975200,"manchester city"],"gabriel jesus":[123764700,"arsenal"],"kai havertz":[123335600,"arsenal"],"gianluigi donnarumma":[122416100,"manchester city"],"cody gakpo":[116837800,"liverpool"],"ruben dias":[116837800,"manchester city"],"alexander isak":[112179000,"liverpool"],"elliot anderson":[112179000,"manchester city"],"marc guehi":[112179000,"manchester city"],"declan rice":[112179000,"arsenal"],"martin odegaard":[112179000,"arsenal"],"william saliba":[107458900,"arsenal"],"marco palestra":[78464000,"chelsea"],"federico chiesa":[67307400,"liverpool"],"riccardo calafiori":[56089500,"arsenal"],"guglielmo vicario":[35063600,"tottenham"],"destiny udogie":[35063600,"tottenham"],"giovanni leoni":[25684700,"liverpool"],"michael kayode":[23355300,"brentford"],"nicolò savona":[22435800,"nottingham"],"wilfried gnonto":[18696500,"leeds"],"diego coppola":[11708300,"brighton"],"neymar":[49200000,"santos"],"memphis depay":[32400000,"corinthians"],"gabigol":[30000000,"santos"],"jhon arias":[30000000,"palmeiras"],"matheus pereira":[28800000,"cruzeiro"],"jorginho":[27600000,"flamengo"],"andreas pereira":[26400000,"palmeiras"],"lucas paquetá":[24000000,"flamengo"],"gerson":[24000000,"cruzeiro"],"paulinho":[24000000,"palmeiras"]}; // nome → [salário anual, clube]
  const REAL_WAGE_CLUB = { "Vasco": {"cuiabano":14987960,"carlos cuesta":12557480,"léo jardim":12152400,"thiago mendes":8911760,"gabriel pereira":7291440,"facundo colidio":6886360,"robert renan":6886360,"marino hinestroza":6481280,"lucas piton":6481280,"carlos andrés gómez":3807752,"andrés gómez":3807752,"tchê tchê":3483688,"adson":3443180,"santiago sosa":3240640,"nuno moreira":3038100,"brenner":3038100,"david":2997592,"paulo henrique":2997592,"johan rojas":2876068,"josé luis rodríguez":2876068,"lucas freitas":2835560,"jair":2714036,"mateus carvalho":2389972,"alan lescano":2227940,"claudio spinelli":2187432,"cauan barros":2187432} };
  const WB_BR = 0.15, WB_X = 0.10; // inclinação da curva salário × OVR: Brasil ajustado pelas folhas reais; fora, curva mais suave (estrelas não ganham 40× o reserva)
  const wbOf = (k) => (BR_KEYS.includes(k || "null") ? WB_BR : WB_X);
  let WA = {};
  const wkey = (x) => String(x).toLowerCase();
  function wageOf(p, t) { return Math.round(wageBase(p, t) * (p.wm || 1)); } // p.wm: aumento dado nas renovações de contrato
  function wageBase(p, t) {
    const k = wkey(p.name), rc = t && REAL_WAGE_CLUB[t.name];
    if (rc && rc[k]) return rc[k];
    const rw = REAL_WAGE[k];
    if (rw && t && wkey(t.name).includes(rw[1])) return rw[0]; // só vale no clube real (evita xarás)
    const A = WA[(t && t.lkey) || "null"] || WA.BRA1 || 19.5;
    return Math.round(A * Math.exp(wbOf(t && t.lkey) * (p.ov || 50)));
  }
  // Receita anual real (R$ milhões, 2025). Vasco: receita + aportes do investidor da SAF (Lamacchia: ~R$ 100 mi/ano no futebol + ~R$ 300 mi/ano de cobertura do déficit).
  const REV_BR = { "Flamengo": 1973, "Palmeiras": 1605, "Botafogo": 1370, "Fluminense": 1022, "Corinthians": 987, "São Paulo": 968, "Cruzeiro": 716, "Internacional": 686, "Atlético-MG": 611, "Bragantino": 610, "Vasco": 979, "Santos": 522, "Bahia": 511, "Grêmio": 509, "Fortaleza": 309, "Ceará": 235, "Vitória": 233, "Sport": 165, "Mirassol": 163, "Juventude": 137 };
  const BR_KEYS = ["BRA1", "BRA2", "BRA3", "null"];
  const oldPayroll = (t) => Math.round((t.realSV || squadValue(t)) * 0.55 * (REV_LG[t.lkey] ? REV_LG[t.lkey][1] : 0.7));
  // Calibra uma vez por save: Brasil pelas folhas reais da Série A (ge, out/2026); demais ligas mantêm o total antigo.
  function calibrateWages(s) {
    if (s.wageA && s.wageV === 2) { WA = s.wageA; if (s.revBrK) REVK_BR = s.revBrK; return; }
    const by = {};
    for (const t of Object.values(s.teams)) { const k = t.lkey || "null"; (by[k] = by[k] || []).push(t); }
    const S = (ts) => ts.reduce((a, t) => a + t.players.reduce((b, p) => b + Math.exp(wbOf(t.lkey) * (p.ov || 50)), 0), 0);
    const O = (ts) => ts.reduce((a, t) => a + oldPayroll(t), 0);
    const A = {}, A1 = Math.exp(2.9702);
    const corr = by.BRA1 ? (A1 * S(by.BRA1)) / Math.max(1, O(by.BRA1)) : 0.45;
    for (const k of Object.keys(by)) A[k] = k === "BRA1" ? A1 : (O(by[k]) * (BR_KEYS.includes(k) ? corr : 1)) / Math.max(1, S(by[k]));
    const br1 = (by.BRA1 || []).filter((t) => REV_BR[t.name] && t.name !== "Vasco");
    const rk = br1.length ? br1.reduce((x, t) => x + REV_BR[t.name] * 1e6, 0) / br1.reduce((x, t) => x + clubRev0(t), 0) : 0.45;
    s.wageA = WA = A; s.wageV = 2; s.revBrK = REVK_BR = rk;
    for (const t of Object.values(s.teams)) t.players.forEach((p) => (p.wage = wageOf(p, t)));
  }
  const wageRate = (t) => 0.55 * (REV_LG[t.lkey] ? REV_LG[t.lkey][1] : 0.7); // folha anual = valor do elenco × taxa (≈ 55–65% da receita)
  const payroll = (t) => t.players.reduce((x, p) => x + wageOf(p, t), 0); // folha anual em R$ = soma dos salários dos jogadores
  // Poder de compra: 40% da receita anual do clube.
  function clubCash(t) {
    if (t.local) return 1000000;
    return Math.max(500000, Math.round((clubRev(t) * 0.4) / 10000) * 10000);
  }
  // Migração única (v153): saves antigos passam a usar a nova conversão valor <-> OVR (idade suave, posição, liga).
  function migrateOvr2(s) {
    if (s.ovrV2) return;
    s.ovrV2 = 1;
    for (const t of Object.values(s.teams)) {
      const mine = isMine(s, t.id);
      for (const p of t.players) {
        if (!p.value) continue;
        const sim = mine && !p.real && Math.abs(p.value - oldValueOf(p.ov, p.age)) / Math.max(oldValueOf(p.ov, p.age), 1) < 0.1;
        if (sim) p.value = valueOf(p.ov, p.age, p.sp, t.lkey);
        else { p.ov = ovFromValue(p.value, p.age, p.sp, t.lkey); p.of = p.ov; }
      }
      t.lineup = mine ? (fixLineup(t), t.lineup) : autoLineup(t);
    }
    for (const p of s.ext || []) if (p.value) { p.ov = ovFromValue(p.value, p.age, p.sp); p.of = p.ov; }
  }
  // Migração única (saves antigos): caixa dos meus clubes sobe até o poder de compra realista.
  function migrateFin(s) {
    calibrateWages(s);
    try { ensureContracts(s); } catch (e) {}
    { const c = s.comps && s.comps.CDB, f = c && c.plan && c.plan.find((x) => x.name === "Final"); // saves antigos: final da Copa do Brasil vira jogo único
      if (f && f.legs === 2 && c.stage !== "Final") { f.legs = 1; f.T = [f.T[f.T.length - 1]]; } }
    if (s.finV) return;
    s.finV = 1;
    if (s.teams[s.user]) s.cash = Math.max(s.cash, clubCash(s.teams[s.user]));
    s.cashes = s.cashes || {};
    for (const id of myClubs(s)) if (id !== s.user && s.teams[id]) s.cashes[id] = Math.max(s.cashes[id] || 0, clubCash(s.teams[id]));
  }
  function repFor(ovr) { return clamp(Math.round((ovr - 48) * 3.5), 5, 95); }

  function newGame(clubName) {
    const s = { T: 0, user: null, cash: 0, rep: 0, offers: [], honors: [], teams: {}, lg: {}, comps: {}, q: [], final: {}, rank: {}, season: {}, aged: 0, euDone: 0, prom: {} };
    let id = 1;
    for (const l of LEAGUES) {
      s.lg[l.key] = [];
      const c = COUNTRIES[l.country], n = l.clubs.length, base = c.base - 7 * (l.tier - 1);
      l.clubs.forEach((name, i) => {
        const b = base + ((n - 1) / 2 - i) * 0.35;
        mkTeam(s, id, name, l.country, l.key, b, { fans: Math.round(FANS[l.tier - 1] * c.fans * rnd(0.7, 1.4)) });
        s.lg[l.key].push(id); id++;
      });
    }
    const have = new Set(Object.values(s.teams).map((t) => t.name));
    for (const st of STATES) for (const name of st.clubs) {
      if (have.has(name)) continue;
      have.add(name);
      mkTeam(s, id, name, "BRA", null, 44, { local: true, fans: ri(60, 200) }); // base ajustada abaixo
      s.teams[id].players = genSquad(44 + rnd(-3, 3), true); s.teams[id].lineup = autoLineup(s.teams[id]); id++;
    }
    for (const k in CONT) CONT[k].extras.forEach((name) => {
      if (have.has(name)) return;
      have.add(name);
      const b = CONT[k].ovr + rnd(-3, 3);
      mkTeam(s, id, name, "EXT", null, b, { local: true, extra: true, fans: ri(200, 800) }); id++;
    });
    const u = Object.values(s.teams).find((t) => t.name === clubName && !t.local);
    s.user = u.id;
    s.cash = clubCash(u);
    s.rep = repFor(ratings(u).ovr);
    for (const k in s.lg) s.rank[k] = byStrength(s, s.lg[k]);
    // Brasileirão: vagas das copas sul-americanas seguem a classificação real do Brasileirão 2026 (após a 34ª rodada, 08/11/2026)
    {
      const real = ["Flamengo","Palmeiras","Cruzeiro","Fluminense","Athletico-PR","Bahia","Atlético-MG","Bragantino","Santos","São Paulo","Botafogo","Coritiba","Vasco","Mirassol","Vitória","Internacional","Corinthians","Grêmio","Remo","Chapecoense"];
      const ids = real.map((n) => Object.values(s.teams).find((t) => t.name === n && s.lg.BRA1.includes(t.id))).filter(Boolean).map((t) => t.id);
      s.rank.BRA1 = ids.concat(s.rank.BRA1.filter((i) => !ids.includes(i)));
    }
    // Europa: temporada 2026/27 já em andamento; 1ª metade é simulada automaticamente
    EU.forEach((c) => createEuroLeagues(s, c, 2026));
    createEuroCups(s, 2026);
    createBrazil(s, START_YEAR);
    createArgentina(s, START_YEAR);
    const res = { reports: [], notes: [], wages: 0, gate: 0 };
    while (s.q.length && s.q[0].T <= 0) { const rd = s.q.shift(); processRound(s, rd, res, true); }
    s.T = 0;
    return s;
  }

  // ---------- processamento de rodadas ----------
  function userComps(s) { return Object.values(s.comps).filter((c) => !c.done && c.ids.includes(s.user)); }
  function isMine(s, id) { if (s.free) return false; const t = s.teams[id]; if (t && t.nt) return ntJobs(s).includes(id); return id === s.user || (s.clubs || []).includes(id); }
  const isClub = (s, id) => isMine(s, id) && !(s.teams[id] && s.teams[id].nt); // clube meu (a seleção não tem finanças, diretoria nem mercado)
  const isMineG = isMine;
  function fixLineup(t) {
    const ok = () => t.lineup.length === 11 && t.lineup.every((i) => t.players.some((p) => p.id === i && avail(p))) &&
      lineupPlayers(t).filter((p) => p.pos === "GK").length === 1;
    if (ok()) return false;
    // tira indisponíveis e troca por reservas do mesmo setor (mesma posição exata primeiro)
    const bad = t.lineup.map((id) => t.players.find((p) => p.id === id)).filter((p) => !p || !avail(p));
    t.lineup = t.lineup.filter((id) => t.players.some((p) => p.id === id && avail(p)));
    for (const b of bad) {
      if (!b) continue;
      const bench = t.players.filter((p) => avail(p) && !t.lineup.includes(p.id) && p.pos === b.pos).sort((x, y) => (y.sp === b.sp) - (x.sp === b.sp) || y.ov - x.ov);
      if (bench[0]) t.lineup.push(bench[0].id);
    }
    if (!ok()) t.lineup = autoLineup(t);
    return true;
  }
  // Evolução do OVR: a cada 13 rodadas (4x por ano), por idade, talento individual (p.dv) e teto.
  const gauss = () => (Math.random() + Math.random() + Math.random() - 1.5) / 0.5; // ~N(0,1) limitado
  function evoDelta(p) {
    if (p.dv == null) p.dv = clamp(gauss() * 0.6, -1, 1);
    const a = p.age;
    let e = a <= 19 ? 1.1 : a <= 21 ? 0.8 : a <= 23 ? 0.5 : a <= 26 ? 0.2 : a <= 29 ? -0.1 : a <= 31 ? -0.4 : a <= 33 ? -0.75 : -1.1;
    if (a <= 25) e += 0.45 * p.dv; else e += 0.15 * p.dv;
    if (e > 0) e *= p.ov >= 85 ? 0.35 : p.ov >= 78 ? 0.6 : p.ov >= 70 ? 0.85 : 1.1;
    else if (p.ov < 55) e *= 0.6;
    return e + gauss() * 0.45;
  }
  function evolve(s) {
    for (const t of Object.values(s.teams)) {
      if (!isMine(s, t.id)) continue; // os outros times seguem o Transfermarkt (atualização diária)
      t.players.forEach((p) => {
        if (p.real) return; // quem tem dado real é atualizado pelo Transfermarkt
        if (p.of == null || Math.round(p.of) !== p.ov) p.of = p.ov;
        p.of = Math.max(1, p.of + evoDelta(p));
        const n = Math.round(p.of);
        if (n !== p.ov) { p.ov = n; p.value = valueOf(p.ov, p.age, p.sp, t.lkey); p.wage = wageOf(p, t); }
      });
      fixLineup(t);
    }
  }
  // OVR sem teto: jogadores que estavam travados em 92 (ou 95) voltam a valer o que o valor de mercado real pede
  function migrateOvr(s) {
    // mata-mata (_K) concluído de temporada anterior que ficou guardado: some quando a competição da nova temporada está em andamento
    for (const id of Object.keys(s.comps || {})) if (id.endsWith("_K")) { const base = s.comps[id.slice(0, -2)]; if (base && !base.done && s.comps[id].done) delete s.comps[id]; }
    if (s.ovrV) return;
    s.ovrV = 1;
    for (const t of Object.values(s.teams)) {
      for (const p of t.players) {
        if (p.ov < 90 || !p.value) continue;
        const af = p.age <= 22 ? 1.4 : p.age >= 32 ? 0.5 : p.age >= 29 ? 0.8 : 1;
        const d = Math.max(1, Math.round(40 + 15 * Math.log10(p.value / af / 20000)));
        if (d > p.ov) { p.ov = d; p.of = d; }
      }
    }
  }
  function ageCheck(s) {
    migrateOvr(s);
    if (s.evo == null) s.evo = Math.floor(s.T / 13);
    while (s.T >= (s.evo + 1) * 13) { s.evo++; evolve(s); }
  }
  // fim de temporada de um país: todos os jogadores envelhecem 1 ano e os de 40 (ou 45) se aposentam
  function seasonAging(s, ids) {
    for (const t of ids.map((id) => s.teams[id]).filter(Boolean)) {
        t.players.forEach((p) => {
          if (p.long == null) p.long = p.age > 40 ? 1 : 0; // já passava dos 40 na vida real: aposenta aos 45
          p.age++;
          p.value = valueOf(p.ov, p.age, p.sp, t.lkey); p.wage = wageOf(p, t);
        });
        // aposentadoria em todos os times: 40 anos (45 para quem já jogava depois dos 40 na vida real)
        const keep = t.players.filter((p) => p.age < (p.long ? 45 : 40)), retired = t.players.filter((p) => !keep.includes(p));
        t.players = keep;
        if (isMine(s, t.id)) {
          s.notices = s.notices || [];
          retired.forEach((p) => s.notices.push(`🏁 ${p.name} (${p.age} anos) se aposentou do ${t.name}.`));
        } else {
          for (let i = 0; i < retired.length; i++) t.players.push(mkPlayer(pick(["DEF","MID","ATT"]), t.base - 3, ri(18, 22)));
        }
        if (isMine(s, t.id)) fixLineup(t); else t.lineup = autoLineup(t);
      }
    try { expireContracts(s, ids); } catch (e) {} // renovações e mínimo de 22 (2 goleiros) depois das aposentadorias
  }
  // Artilheiros: chave nome|clube; total (g) e da temporada (sg, ano sy).
  function trackGoals(s, team, names, c) {
    s.scorers = s.scorers || {};
    const y = yearOf(s.T);
    s.scY = y;
    if (Object.keys(s.scorers).length > 3000) { // limita o tamanho do save: mantém os 600 maiores de sempre e os 600 da temporada
      const es = Object.entries(s.scorers);
      const keep = new Set(es.slice().sort((a, b) => b[1].g - a[1].g).slice(0, 600).map((x) => x[0]));
      es.filter((x) => x[1].sy === y).sort((a, b) => b[1].sg - a[1].sg).slice(0, 600).forEach((x) => keep.add(x[0]));
      for (const k of Object.keys(s.scorers)) if (!keep.has(k)) delete s.scorers[k];
    }
    for (const nm of names) {
      const k = nm + "|" + team.name;
      const e = s.scorers[k] || (s.scorers[k] = { n: nm, c: team.name, g: 0, sy: y, sg: 0 });
      if (e.sy !== y) { e.sy = y; e.sg = 0; }
      e.g++; e.sg++;
      if (!s.recS || e.sg > s.recS.g) s.recS = { n: nm, c: team.name, g: e.sg, y };
      if (c) { // gols por campeonato (reinicia a cada edição)
        const cid = c.id.replace(/_K$/, ""), bc = s.comps[cid] || c;
        e.cs = e.cs || {};
        if (!e.cs[cid] || e.cs[cid].k !== bc.name) e.cs[cid] = { k: bc.name, g: 0 };
        e.cs[cid].g++;
      }
    }
  }
  function topScorersComp(s, cid, n) {
    cid = String(cid).replace(/_K$/, ""); // gols do mata-mata ficam junto com os da fase de grupos/liga
    const bc = s.comps[cid]; if (!bc) return [];
    const mine = (id) => (s.clubs || [s.user]).concat(s.user).some((m) => s.teams[m] && s.teams[m].id === id);
    return Object.values(s.scorers || {}).filter((e) => e.cs && e.cs[cid] && e.cs[cid].k === bc.name && e.cs[cid].g > 0)
      .sort((a, b) => b.cs[cid].g - a.cs[cid].g || b.g - a.g).slice(0, n || 30)
      .map((e) => ({ n: e.n, c: e.c, g: e.cs[cid].g, mine: Object.values(s.teams).some((t) => t.name === e.c && mine(t.id)) }));
  }
  // "De sempre" = gols da carreira real (cg, vindos do elencos.json) + gols feitos no jogo.
  function topScorers(s, kind, n) {
    const y = yearOf(s.T), mine = (id) => (s.clubs || [s.user]).concat(s.user).some((m) => s.teams[m] && s.teams[m].id === id);
    if (kind === "season") {
      return Object.values(s.scorers || {}).filter((e) => e.sy === y && e.sg > 0).sort((a, b) => b.sg - a.sg || b.g - a.g).slice(0, n || 30)
        .map((e) => ({ n: e.n, c: e.c, g: e.sg, real: 0, jogo: e.sg, mine: Object.values(s.teams).some((t) => t.name === e.c && mine(t.id)) }));
    }
    const out = [], seen = new Set();
    for (const t of Object.values(s.teams)) for (const p of t.players) {
      if (!(p.cg > 0)) continue;
      const k = p.name + "|" + t.name, jg = (s.scorers && s.scorers[k] && s.scorers[k].g) || 0;
      seen.add(k); out.push({ n: p.name, c: t.name, g: p.cg + jg, real: p.cg, jogo: jg, mine: mine(t.id) });
    }
    for (const [k, e] of Object.entries(s.scorers || {})) if (!seen.has(k)) out.push({ n: e.n, c: e.c, g: e.g, real: 0, jogo: e.g, mine: Object.values(s.teams).some((t) => t.name === e.c && mine(t.id)) });
    return out.sort((a, b) => b.g - a.g).slice(0, n || 30);
  }
  function processRound(s, rd, res, silent, pre) {
    const c = s.comps[rd.c];
    if (!c) return;
    let fi = -1;
    for (const [h, a, k] of rd.fx) {
      fi++;
      const H = s.teams[h], A = s.teams[a];
      if (!silent && h === s.user) { /* escalação do usuário ativo */ } else if (!silent && isMine(s, h)) fixLineup(H); else H.lineup = autoLineup(H);
      if (!silent && a === s.user) { /* escalação do usuário ativo */ } else if (!silent && isMine(s, a)) fixLineup(A); else A.lineup = autoLineup(A);
      const r = pre ? pre[fi] : simMatch(H, A, isNeutral(rd));
      trackGoals(s, H, r.sh, c); trackGoals(s, A, r.sa, c);
      if (rd.k === "tab") {
        const th = c.tab[h], ta = c.tab[a];
        th.p++; ta.p++; th.gf += r.gh; th.ga += r.ga; ta.gf += r.ga; ta.ga += r.gh;
        if (r.gh > r.ga) { th.w++; th.pts += 3; ta.l++; } else if (r.gh < r.ga) { ta.w++; ta.pts += 3; th.l++; } else { th.d++; ta.d++; th.pts++; ta.pts++; }
      } else c.ties[k].res.push([r.gh, r.ga]);
      if (!silent) {
        const lab = { red: "🟥 expulso", yc3: "🟨 suspenso (3º amarelo)", inj: "🚑 lesionado" };
        for (const [tm, evs] of [[H, r.evh], [A, r.eva]]) if (isMine(s, tm.id)) for (const e of evs) res.notes.push(`${lab[e.type]}: ${e.name} (${tm.name}), fora por ${e.n} jogo${e.n > 1 ? "s" : ""}.`);
      }
      if (!silent) for (const tm of [H, A]) if (isClub(s, tm.id)) { // contador de jogos por clube: ofertas a cada 10 jogos (5 se procurando emprego)
        s.offGc = s.offGc || {}; const n = (s.offGc[tm.id] = (s.offGc[tm.id] || 0) + 1);
        if (n % (jobMode(s, tm.id) === "seek" ? 5 : 10) === 0) { if (!Array.isArray(s.offDue)) s.offDue = []; s.offDue.push(tm.id); }
      }
      if (!silent) for (const tm of [H, A]) if (isClub(s, tm.id)) { try { afterMyMatch(s, tm.id, tm === H ? r.gh : r.ga, tm === H ? r.ga : r.gh, c, res); } catch (e) {} }
      if (!silent) for (const tm of [H, A]) if (tm.nt && isMine(s, tm.id)) { try { ntAfterMatch(s, tm.id, tm === H ? r.gh : r.ga, tm === H ? r.ga : r.gh, c, res); } catch (e) {} }
      for (const tm of [H, A]) if (isMine(s, tm.id)) {
        s.hist = s.hist || {}; const hl = (s.hist[tm.id] = s.hist[tm.id] || []);
        hl.push({ y: yearOf(rd.T), T: rd.T, date: dateOf(rd.T), comp: c.name + (rd.n ? " \u00b7 " + rd.n : ""), h: H.name, a: A.name, gh: r.gh, ga: r.ga, home: tm === H });
        if (hl.length > 400) hl.splice(0, hl.length - 400);
        try { recUpd(s, tm.id, hl, tm === H ? r.gh : r.ga, tm === H ? r.ga : r.gh); } catch (e) {}
      }
      if (!silent && (isMine(s, h) || isMine(s, a))) res.reports.push({ cid: c.id, comp: c.name + (rd.n ? " · " + rd.n : ""), date: dateOf(rd.T), home: H.name, away: A.name, ...r });
    }
    if (!silent) dupOffers(s, res);
    if (Array.isArray(s.offDue) && s.offDue.length && !silent) { const due = s.offDue; s.offDue = []; due.forEach((id) => periodicOffers(s, res, id)); }
    if (Array.isArray(s.fireDue) && s.fireDue.length && !silent) { const due = s.fireDue; s.fireDue = []; due.forEach((x) => boardFire(s, res, x.cid, x.why)); }
    if (rd.k === "tab") {
      if (rd.part) return; // parte de uma rodada dividida: a rodada só fecha com a última parte
      c.rDone++;
      if (c.rDone >= c.R) finishComp(s, c, res, silent);
    } else koCheck(s, c, res, silent);
  }
  // Recordes de cada clube meu (galeria): totais, maior vitória e derrota, invencibilidade e sequência de vitórias.
  function recUpd(s, id, hl, gf, gc) {
    s.rec = s.rec || {};
    let R = s.rec[id];
    const add = (R, x, gf, gc) => {
      R.j++; R.gp += gf; R.gc += gc;
      if (gf > gc) { R.v++; R.ws++; R.un++; } else if (gf === gc) { R.e++; R.ws = 0; R.un++; } else { R.d++; R.ws = 0; R.un = 0; }
      R.wsM = Math.max(R.wsM, R.ws); R.unM = Math.max(R.unM, R.un);
      const g = { gf, gc, h: x.h, a: x.a, gh: x.gh, ga: x.ga, date: x.date, comp: x.comp };
      if (gf > gc && (!R.bw || gf - gc > R.bw.gf - R.bw.gc || (gf - gc === R.bw.gf - R.bw.gc && gf > R.bw.gf))) R.bw = g;
      if (gf < gc && (!R.bl || gc - gf > R.bl.gc - R.bl.gf || (gc - gf === R.bl.gc - R.bl.gf && gc > R.bl.gc))) R.bl = g;
    };
    if (!R) { // primeira vez: monta com o histórico que o save já tem
      R = s.rec[id] = { j: 0, v: 0, e: 0, d: 0, gp: 0, gc: 0, ws: 0, wsM: 0, un: 0, unM: 0, bw: null, bl: null };
      hl.forEach((x) => add(R, x, x.home ? x.gh : x.ga, x.home ? x.ga : x.gh));
      return;
    }
    add(R, hl[hl.length - 1], gf, gc);
  }
  function koCheck(s, c, res, silent) {
    for (const t of c.ties) {
      if (t.w !== null || t.res.length < t.legs) continue;
      let ga = 0, gb = 0;
      t.res.forEach((r, i) => { if (i % 2 === 0) { ga += r[0]; gb += r[1]; } else { ga += r[1]; gb += r[0]; } });
      t.agg = [ga, gb];
      if (ga !== gb) t.w = ga > gb ? t.a : t.b;
      else if (t.pre) { t.pens = true; t.w = t.pre.w; t.pk = t.pre.pk; }
      else { t.pens = true; const oa = ovrOf(s, t.a), ob = ovrOf(s, t.b); t.w = Math.random() < 0.5 + (oa - ob) * 0.01 ? t.a : t.b; const wn = ri(4, 6), ls = Math.random() < 0.3 ? wn - 1 : ri(Math.max(wn - 3, 2), wn - 1); t.pk = t.w === t.a ? [wn, ls] : [ls, wn]; }
      if (!silent && (t.a === s.user || t.b === s.user)) {
        const won = t.w === s.user;
        res.notes.push(`<b>${c.name} · ${c.stage}</b>: ${s.teams[t.a].name} ${ga} x ${gb} ${s.teams[t.b].name}${t.pens ? (t.pk ? ` (pênaltis ${t.pk[0]} x ${t.pk[1]})` : " (pênaltis)") : ""} — ${won ? "você avança!" : "você foi eliminado."}`);
        if (won && c.prize) { const pz = Math.round(c.prize * (CUP_PRIZE_X[String(c.id).replace(/_K$/, "")] || 3)); s.cash += pz; led(s, s.user, `Premiação: ${c.name} · ${c.stage}`, pz); res.notes.push(`Premiação: +R$ ${pz.toLocaleString("pt-BR")}`); }
      }
    }
    if (!c.closed && c.ties.every((t) => t.w !== null)) {
      c.closed = true;
      const wins = c.ties.map((t) => t.w);
      if (c.domX && c.byes) { wins.push(...c.byes.filter((id) => !wins.includes(id))); c.byes = []; }
      let alive = wins.slice().sort((x, y) => c.order.indexOf(x) - c.order.indexOf(y));
      if (c.fixedTop && c.si === 0) { alive = c.fixedTop.concat(alive); c.fixedTop = null; }
      c.si++;
      if (c.si >= c.plan.length && c.after === "preL") {
        c.winners = wins; c.losers = c.ties.map((t) => (t.w === t.a ? t.b : t.a));
        if (!silent) res.notes.push(`<b>${c.name}</b>: classificados para a fase de grupos: ${wins.map((id) => s.teams[id].name).join(", ")}.`);
        finishComp(s, c, res, silent, true);
      } else if (c.si >= c.plan.length) {
        c.champion = alive[0];
        try { const sc = Object.entries(SUPERCUPS).find(([, v]) => v.cup === (c.domBase || c.id)); if (sc && !c.superCup) { const ctry = sc[0], fin = c.ties.find((t) => t.w === alive[0]);
          s.prevDom = s.prevDom || {}; const lgY = +(c.name.match(/\d{4}/) || [0])[0]; const pd = (s.prevDom[ctry] = s.prevDom[ctry] && (s.prevDom[ctry].lgY === lgY || s.prevDom[ctry].lgY == null) ? s.prevDom[ctry] : {});
          pd.cupW = alive[0]; pd.cupF = fin ? (fin.a === alive[0] ? fin.b : fin.a) : null; pd.cupY = lgY; pd.used = 0; trySuperCup(s, ctry); } } catch (e) {}
        if (c.domBase) { try { s.domWin = s.domWin || {}; s.domWin[c.domBase] = { id: alive[0], Y: +(c.name.match(/\d{4}/) || [0])[0] }; euroTry(s); } catch (e) {} }
        s.honors.push({ year: yearOf(s.T), cup: c.name, club: s.teams[alive[0]].name, m: isMine(s, alive[0]) ? 1 : 0 });
        if (!silent) { const ft = c.ties.find((t) => t.w === alive[0]); res.notes.push(`<b>${c.name}</b>: campeão ${s.teams[alive[0]].name}` + (ft && ft.pens ? ` — final empatada em ${ft.agg[0]} x ${ft.agg[1]} no agregado; decidida nos pênaltis${ft.pk ? ` (${ft.pk[0]} x ${ft.pk[1]})` : ""}` : "")); }
        finishComp(s, c, res, silent, true);
      } else if (c.domX) domStage(s, c, wins);
      else startStage(s, c, nextPairs(s, c, wins, alive));
    }
  }

  function finishComp(s, c, res, silent, koEnd) {
    const nc0 = Object.keys(s.comps).length;
    finishComp0(s, c, res, silent, koEnd);
    try { if (!silent && (["lg", "cup", "stK", "arNF", "b3f"].includes(c.after) || Object.keys(s.comps).length === nc0)) championOffers(s, c, res); } catch (e) {}
    try { if (!silent && c.champion != null) cupGoalEval(s, c, res); } catch (e) {}
    try { if (!silent) ntGoalEval(s, c, res); } catch (e) {}
    try { if (!silent && c.champion != null && /^(CAM|CMU|EUR|AFR|ASI|OUR)_K$|^NLF$/.test(c.id) && !isMine(s, c.champion) && Math.random() < 0.6) ntInvites(s, res, `Fim da ${c.name.replace(/ \(mata-mata\)$| \(fase final\)$/, "")}: seleções trocando de técnico.`); } catch (e) {}
    try { if (!silent && c.after === "lg" && c.tab) for (const id of c.ids.filter((x) => isMine(s, x))) { const g = s.goals && s.goals[id]; if (!g || g.c !== c.id + "|" + c.name || g.done) continue; g.done = 1; const pos = sortTab(c.ids, c.tab).indexOf(id) + 1; s.conf = s.conf || {};
      if (pos <= g.pos) { s.conf[id] = clamp100((s.conf[id] || 60) + 15); res.notes.push(`🎯 Meta cumprida no ${s.teams[id].name}: ${g.txt.toLowerCase()} (terminou em ${pos}º). A diretoria está satisfeita.`); }
      else if (pos > g.pos + 2) { res.notes.push(`🎯 Meta não cumprida no ${s.teams[id].name}: ${g.txt.toLowerCase()}, mas terminou em ${pos}º.`); boardFire(s, res, id, `meta não cumprida (${g.txt.toLowerCase()}; terminou em ${pos}º).`); }
      else { s.conf[id] = clamp100((s.conf[id] || 60) - 10); res.notes.push(`🎯 Meta quase cumprida no ${s.teams[id].name} (terminou em ${pos}º; meta ${g.pos}º). A diretoria cobra mais na próxima temporada.`); } } } catch (e) {}
    try {
      if (silent || !c.ids.includes(s.user)) return;
      const fin = ["lg", "cup", "stK", "arNF", "b3f"].includes(c.after) || Object.keys(s.comps).length === nc0;
      if (!fin || !c.done) return;
      const hasTab = c.tab && c.ids.every((i) => c.tab[i]);
      const rows = hasTab ? sortTab(c.ids, c.tab).map((i) => ({ n: s.teams[i].name, p: c.tab[i].p, w: c.tab[i].w, d: c.tab[i].d, l: c.tab[i].l, gp: c.tab[i].gf, gc: c.tab[i].ga, sg: c.tab[i].gf - c.tab[i].ga, pts: c.tab[i].pts, me: myClubs(s).includes(i) })) : null;
      const champ = c.champion != null && s.teams[c.champion] ? s.teams[c.champion].name : rows ? rows[0].n : null;
      const prizes = (s.ledger || []).filter((x) => x.T === s.T && x.id === s.user && /^Premia/.test(x.d) && x.d.includes(c.name)).map((x) => ({ d: x.d, v: x.v }));
      (res.ends = res.ends || []).push({ name: c.name, rows, champ, prizes, art: topScorersComp(s, c.id, 10) });
    } catch (e) {}
  }
  function finishComp0(s, c, res, silent, koEnd) {
    switch (c.after) {
      case "lg": {
        c.done = true;
        const final = sortTab(c.ids, c.tab);
        s.final[c.key] = final; s.rank[c.key] = final;
        if (final.length && c.tab[final[0]] && c.tab[final[0]].p > 0) s.honors.push({ year: yearOf(s.T), cup: c.name, club: s.teams[final[0]].name, m: isMine(s, final[0]) ? 1 : 0, lg: 1 });
        if (!silent && c.ids.includes(s.user)) endOfSeasonUser(s, c, final, res);
        checkRollover(s, c.country, res, silent);
        break;
      }
      case "stRR": {
        c.done = true;
        const ranked = sortTab(c.ids, c.tab);
        let qual;
        const sp = c.stKey === "SP";
        if (sp) {
          qual = [];
          c.groups.forEach((g) => qual.push(...sortTab(g, c.tab).slice(0, 2)));
          qual = sortTab(qual, c.tab);
        } else qual = ranked.slice(0, 4);
        const k = newComp(s, c.id + "_K", c.name + " (mata-mata)", qual, "cup", { order: qual, prize: 150000, cont: true });
        const B = c.B;
        k.plan = plan(sp ? [["Quartas", 1, [14.2]], ["Semifinal", 1, [15]], ["Final", 2, [16.2, 16.9]]] : [["Semifinal", 1, [13.5]], ["Final", 2, [15.2, 16]]], B);
        k.mode = "tree";
        startStage(s, k, seededPairs(qual).map(([b, w]) => hostPair(k, b, w)));
        break;
      }
      case "b3": {
        c.done = true;
        const ranked = sortTab(c.ids, c.tab);
        s.final.BRA3_P1 = ranked;
        const top8 = ranked.slice(0, 8);
        const groups = [[top8[0], top8[3], top8[4], top8[7]], [top8[1], top8[2], top8[5], top8[6]]];
        const g = newComp(s, "BRA3G", "Série C " + (s.season.BRA) + " (grupos)", top8, "b3g", { groups, B: c.B });
        addRounds(s, g, groupRounds(groups), [38, 39, 41, 42, 44, 45].map((x) => c.B + x));
        break;
      }
      case "b3g": {
        c.done = true;
        const gs = c.groups.map((g) => sortTab(g, c.tab));
        const ids = [gs[0][0], gs[1][0]];
        const f = newComp(s, "BRA3F", "Série C " + s.season.BRA + " (final)", ids, "b3f", { order: ids, prize: 100000, cont: true });
        f.plan = plan([["Final", 2, [47, 48]]], c.B);
        f.gs = gs;
        startStage(s, f, [ids]);
        break;
      }
      case "b3f": {
        c.done = true;
        const gs = c.gs, champ = c.champion, other = champ === gs[0][0] ? gs[1][0] : gs[0][0];
        const promoted = [champ, other, champ === gs[0][0] ? gs[0][1] : gs[1][1], other === gs[0][0] ? gs[0][1] : gs[1][1]];
        const p1 = s.final.BRA3_P1.filter((i) => !promoted.includes(i));
        const final = promoted.concat(p1);
        s.final.BRA3 = final;
        delete s.final.BRA3_P1;
        if (c.ids.includes(s.user) || final.includes(s.user)) { /* usuário em C: tratado no mid/fim via rollover */ }
        checkRollover(s, "BRA", res, silent);
        break;
      }
      case "cup": case "stK": c.done = true; break;
      case "preL": c.done = true; createSouthGroups(s, c.Y, c.winners || [], c.losers || [], c.ext || [], c.libD, c.sulD); break;
      case "arG": {
        c.done = true;
        c.ids.forEach((id) => { s.annual[id].pts += c.tab[id].pts; s.annual[id].g += c.tab[id].p; });
        const A = sortTab(c.groups[0], c.tab).slice(0, 8), Z = sortTab(c.groups[1], c.tab).slice(0, 8);
        const order = []; for (let i = 0; i < 8; i++) { order.push(A[i]); order.push(Z[i]); }
        const k = newComp(s, c.id + "_K", c.name + " (fase final)", order, "cup", { order, prize: 300000, cont: true });
        k.plan = plan([["Oitavas", 1, [c.kt[0]]], ["Quartas", 1, [c.kt[1]]], ["Semifinal", 1, [c.kt[2]]], ["Final", 1, [c.kt[3]]]], c.B);
        k.mode = "tree"; // chave fixa da Liga Profesional: 1A-8B, 4B-5A, 3A-6B, 2B-7A | 2A-7B, 3B-6A, 4A-5B, 1B-8A
        startStage(s, k, [[A[0], Z[7]], [Z[3], A[4]], [A[2], Z[5]], [Z[1], A[6]], [A[1], Z[6]], [Z[2], A[5]], [A[3], Z[4]], [Z[0], A[7]]]);
        if (c.t === 2) {
          const ids = s.lg.ARG1, order2 = ids.slice().sort((a, b) => s.annual[b].pts - s.annual[a].pts);
          ids.forEach((id) => { const a = s.prom[id] || (s.prom[id] = [1.2, 1.2]); a.push(s.annual[id].pts / Math.max(1, s.annual[id].g)); if (a.length > 3) a.shift(); });
          const avgP = (id) => s.prom[id].reduce((x, y) => x + y, 0) / s.prom[id].length;
          const rel = ids.slice().sort((a, b) => avgP(a) - avgP(b)).slice(0, 2);
          const final = order2.filter((i) => !rel.includes(i)).concat(rel);
          s.final.ARG1 = final; s.rank.ARG1 = order2;
          if (!silent && ids.includes(s.user)) endOfSeasonUser(s, { name: "Liga Profesional (tabela anual)", key: "ARG1", ids }, final, res);
          checkRollover(s, "ARG", res, silent);
        }
        break;
      }
      case "arN": {
        c.done = true;
        const gs = c.groups.map((g) => sortTab(g, c.tab));
        const ids = [gs[0][0], gs[1][0]];
        const f = newComp(s, "ARG2F", "Primera Nacional " + s.season.ARG + " (final)", ids, "arNF", { order: ids, prize: 100000, cont: true, gs, B: c.B });
        f.plan = plan([["Final", 1, [48]]], c.B);
        startStage(s, f, [ids]);
        break;
      }
      case "arNF": {
        c.done = true;
        const champ = c.champion, other = c.ids.find((i) => i !== champ);
        const base = s.comps.ARG2, rest = sortTab(base.ids.filter((i) => i !== champ && i !== other), base.tab);
        s.final.ARG2 = [champ, other].concat(rest);
        checkRollover(s, "ARG", res, silent);
        break;
      }
      case "gr": {
        c.done = true;
        const W = [], R = [];
        c.groups.forEach((g) => { const o = sortTab(g, c.tab); W.push(o[0]); R.push(o[1]); });
        const ws = sortTab(W, c.tab), rs = sortTab(R, c.tab);
        const order = ws.concat(rs);
        if (c.thirds) order.push(...sortTab(c.groups.map((g) => sortTab(g, c.tab)[2]).filter((x) => x != null), c.tab).slice(0, c.thirds)); // Copa do Mundo: 8 melhores terceiros
        const k = newComp(s, c.id + "_K", c.name + " (mata-mata)", order, "cup", { order, prize: c.prize, cont: true, tab: c.tab, groups: c.groups });
        k.plan = c.plan; k.mode = "tree";
        if (/^MUN/.test(c.id) && W.length === 8) startStage(s, k, [0, 2, 4, 6, 1, 3, 5, 7].map((i) => hostPair(k, W[i], R[i ^ 1]))); // A1xB2, C1xD2, E1xF2, G1xH2, B1xA2, D1xC2, F1xE2, H1xG2
        else startStage(s, k, seededPairs(order).map(([b, w]) => hostPair(k, b, w))); // campanha: 1ºx16º, 8ºx9º, 4ºx13º, 5ºx12º...
        break;
      }
      case "ntq": { c.done = true; natQualEnd(s, c); break; }
      case "ntf": { c.done = true; break; }
      case "ntg": { c.done = true; natLeagueEnd(s, c); break; }
      case "euS": {
        c.done = true;
        const ranked = sortTab(c.ids, c.tab);
        c.final = ranked;
        const k = newComp(s, c.id + "_K", c.name + " (mata-mata)", ranked, "cup", { order: ranked, prize: c.prize, cont: true, tab: c.tab, mode: "uefa", top8: ranked.slice(0, 8) });
        k.plan = c.plan;
        startStage(s, k, uefaPlayoff(k, ranked));
        break;
      }
    }
  }

  // ---------- fim de temporada, promoção, convites ----------
  function endOfSeasonUser(s, c, final, res) {
    const ul = LG[c.key], pos = final.indexOf(s.user) + 1;
    const expPos = byStrength(s, c.ids).indexOf(s.user) + 1;
    const prize = Math.round(clubRev(s.teams[s.user]) * 0.07 * (final.length + 1 - pos) / final.length);
    s.cash += prize; led(s, s.user, `Premiação da temporada: ${c.name} (${pos}º lugar)`, prize);
    let rep = s.rep + (expPos - pos) * 0.9 + (pos === 1 ? 4 : 0);
    s.honors.filter((h) => h.year === yearOf(s.T) && h.club === s.teams[s.user].name).forEach(() => (rep += 3));
    s.rep = clamp(Math.round(rep), 0, 100);
    res.notes.push(`<h2>Fim de campeonato: ${c.name}</h2>Você terminou em ${pos}º (esperado: ${expPos}º). Prêmio: +R$ ${Math.round(prize).toLocaleString("pt-BR")}. Reputação: ${s.rep}/100.`);
  }
  function offersAround(s, target, n, why, res) {
    const have = new Set((s.offers || []).map((o) => o.tid));
    const cands = shuffle(Object.values(s.teams).filter((t) => t.id !== s.user && !t.local && !have.has(t.id) && Math.abs(ratings(t).ovr - target) <= 2.5)).slice(0, n);
    const add = cands.map((t) => ({ tid: t.id, name: t.name, league: LG[t.lkey].name, country: COUNTRIES[t.country].name, ovr: Math.round(ratings(t).ovr * 10) / 10, cash: clubCash(t), why }));
    s.offers = (s.offers || []).concat(add);
    if (add.length) res.notes.push(`<span class="warn">Você recebeu ${add.length} convite(s) de clube. Veja no topo.</span>`);
  }
  // Propostas de outros clubes: a cada 10 jogos do time ativo (substituem as anteriores não aceitas).
  // Demissão: se o desempenho é muito ruim o clube demite o técnico e o jogo oferece novos empregos.
  // ===== Diretoria, vestiário e contratos (inspirado no Championship Manager / Football Manager) =====
  const clamp100 = (x) => Math.max(0, Math.min(100, x));
  function cashAdd(s, id, v, d) { if (id === s.user) s.cash += v; else { s.cashes = s.cashes || {}; s.cashes[id] = (s.cashes[id] || 0) + v; } led(s, id, d, v); }
  function leagueOf(s, cid) { return Object.values(s.comps).find((x) => (x.after === "lg" || x.after === "arG") && !x.done && x.tab && x.ids.includes(cid)); }
  // Meta da diretoria para a temporada, pela força do elenco na liga
  function boardGoal(s, cid) {
    const c = leagueOf(s, cid); if (!c) return s.goals && s.goals[cid] || null;
    s.goals = s.goals || {}; s.conf = s.conf || {};
    let g = s.goals[cid];
    if (!g || g.c !== c.id + "|" + c.name) {
      const n = c.ids.length, exp = byStrength(s, c.ids).indexOf(cid) + 1;
      let pos, txt;
      if (exp === 1) { pos = 1; txt = "Ser campeão"; }
      else if (exp <= 3) { pos = exp + 1; txt = `Terminar entre os ${exp + 1} primeiros`; }
      else if (exp > n - 5) { pos = n - 4; txt = "Não ser rebaixado"; }
      else { pos = Math.min(n - 4, exp + 2); txt = `Terminar até o ${pos}º lugar`; }
      g = s.goals[cid] = { c: c.id + "|" + c.name, comp: c.name, pos, txt, exp };
      s.conf[cid] = Math.max(s.conf[cid] == null ? 60 : s.conf[cid], 50);
    }
    return g;
  }
  const stageRank = (n) => (/^Final/.test(n) ? 4 : /Semi/.test(n) ? 3 : /Quart/.test(n) ? 2 : /Oitav/.test(n) ? 1 : 0);
  const NEED = { "Ser campeão": 5, "Chegar à final": 4, "Chegar à semifinal": 3, "Chegar às quartas de final": 2, "Passar da primeira fase": 1 };
  // guarda a meta de copa/estadual no primeiro jogo, para não mudar no meio da competição
  function cupGoalFix(s, cid, c) {
    const L = leagueOf(s, cid); if (!c || (L && L.id === c.id) || c.after === "preL") return;
    const key = c.id.replace(/_K$/, ""), base = s.comps[key] || c;
    s.cupGoals = s.cupGoals || {}; const gk = cid + "|" + key + "|" + base.name;
    if (s.cupGoals[gk]) return;
    const g = compGoal(s, cid, base); if (g && NEED[g.txt]) s.cupGoals[gk] = { txt: g.txt, need: NEED[g.txt], comp: base.name };
  }
  function cupGoalEval(s, c, res) { // ao fim da copa: meta cumprida ou não mexe na confiança
    const key = c.id.replace(/_K$/, ""), base = s.comps[key] || c, run = (s.cupRun || {})[key] || {};
    for (const cid of myClubs(s)) {
      const gk = cid + "|" + key + "|" + base.name, g = (s.cupGoals || {})[gk]; if (!g || g.done) continue; g.done = 1;
      const r = run[cid] || { n: 0, rk: 0, ko: 0 }, champ = c.champion === cid;
      const got = champ ? 5 : g.need === 1 ? ((s.comps[key + "_K"] || c.id.endsWith("_K") ? r.ko : r.n >= 2) ? 1 : 0) : r.rk;
      s.conf = s.conf || {}; let cf = s.conf[cid] == null ? 60 : s.conf[cid];
      if (got >= g.need) { cf += champ ? 12 : 6; res.notes.push(`🎯 Meta cumprida no ${s.teams[cid].name} (${g.comp}): ${g.txt.toLowerCase()}.`); }
      else { cf -= (g.need - got >= 2 ? 15 : 8); res.notes.push(`🎯 Meta não cumprida no ${s.teams[cid].name} (${g.comp}): ${g.txt.toLowerCase()}.`); }
      s.conf[cid] = clamp100(cf);
      if (cf <= 10) { s.fireDue = s.fireDue || []; if (!s.fireDue.some((x) => x.cid === cid)) s.fireDue.push({ cid, why: `a diretoria perdeu a confiança depois da campanha na ${g.comp}.` }); s.conf[cid] = 35; }
    }
  }
  // Meta da diretoria em qualquer competição (liga: posição; copa: até onde chegar), pela força do elenco entre os participantes
  function compGoal(s, cid, c) {
    if (!c || !c.ids || !c.ids.includes(cid)) return null;
    const L = leagueOf(s, cid);
    if (L && L.id === c.id) return boardInfo(s, cid);
    const n = c.ids.length, exp = byStrength(s, c.ids).indexOf(cid) + 1, conf = Math.round((s.conf || {})[cid] == null ? 60 : s.conf[cid]);
    if ((c.after === "lg" || c.after === "arG") && c.tab) {
      let txt; if (exp === 1) txt = "Ser campeão"; else if (exp <= 3) txt = `Terminar entre os ${exp + 1} primeiros`; else if (exp > n - 5) txt = "Não ser rebaixado"; else txt = `Terminar até o ${Math.min(n - 4, exp + 2)}º lugar`;
      let now = null; if (c.tab[cid] && c.tab[cid].p > 0) now = sortTab(c.ids, c.tab).indexOf(cid) + 1;
      return { txt, comp: c.name, conf, now };
    }
    const r = exp / n;
    const txt = exp === 1 ? "Ser campeão" : r <= 0.125 ? "Chegar à final" : r <= 0.25 ? "Chegar à semifinal" : r <= 0.5 ? "Chegar às quartas de final" : "Passar da primeira fase";
    return { txt, comp: c.name, conf, now: null };
  }
  function boardInfo(s, cid) { const g = boardGoal(s, cid); if (!g) return null; const c = leagueOf(s, cid); let pos = null; if (c && c.tab[cid] && c.tab[cid].p > 0) pos = sortTab(c.ids, c.tab).indexOf(cid) + 1; return { ...g, conf: Math.round((s.conf || {})[cid] == null ? 60 : s.conf[cid]), now: pos }; }
  function boardFire(s, res, cid, why) {
    if (!isMine(s, cid)) return;
    why = why.charAt(0).toUpperCase() + why.slice(1);
    if (myClubs(s).length === 1) { fireUser(s, res, why); return; }
    const nm = s.teams[cid].name; dropClub(s, cid);
    res.notes.push(`🚫 <b>Demitido do ${nm}</b>: ${why}`);
  }
  function afterMyMatch(s, cid, gf, ga, c, res) {
    const t = s.teams[cid]; if (!t) return;
    ensureContracts(s);
    try { cupGoalFix(s, cid, c); } catch (e) {}
    // confiança da diretoria
    const g = boardGoal(s, cid); s.conf = s.conf || {};
    let cf = s.conf[cid] == null ? 60 : s.conf[cid];
    cf += gf > ga ? 3 : gf < ga ? (ga - gf >= 3 ? -6 : -4) : 0;
    const L = leagueOf(s, cid);
    if (g && L && L.tab[cid] && L.tab[cid].p >= 5) { const pos = sortTab(L.ids, L.tab).indexOf(cid) + 1; if (pos <= g.pos) cf += 1; else if (pos > g.pos + 3) cf -= 2; }
    cf = clamp100(cf); s.conf[cid] = cf;
    if (cf <= 10 && !s.free) { s.fireDue = s.fireDue || []; if (!s.fireDue.some((x) => x.cid === cid)) s.fireDue.push({ cid, why: `a diretoria perdeu a confiança (meta: ${g ? g.txt.toLowerCase() : "bons resultados"}).` }); s.conf[cid] = 35; }
    else if (cf <= 25 && !(s.warn || {})[cid]) { s.warn = s.warn || {}; s.warn[cid] = 1; res.notes.push(`⚠️ A diretoria do ${t.name} está insatisfeita (confiança ${Math.round(cf)}%). Se piorar, você será demitido.`); }
    if (cf > 40 && s.warn) delete s.warn[cid];
    // moral do elenco
    const lu = new Set(t.lineup || []), ovs = t.players.filter((p) => lu.has(p.id)).map((p) => p.ov).sort((a, b) => a - b), med = ovs.length ? ovs[Math.floor(ovs.length / 2)] : 0;
    for (const p of t.players) {
      if (p.mo == null) p.mo = 70;
      let d = gf > ga ? 2 : gf < ga ? -2 : 0;
      if (lu.has(p.id)) d += 2; else if (!(p.inj > 0) && !(p.sus > 0) && p.ov >= med - 2) d -= 4; else d -= 1;
      p.mo = clamp100(p.mo + d);
      if (p.mo < 25 && !p.unh) { p.unh = 1; res.notes.push(`😠 ${p.name} (${t.name}) está insatisfeito por não jogar e pediu para ser negociado.`); }
      if (p.mo > 40) delete p.unh;
    }
    // propostas de outros clubes pelos meus jogadores
    s.bids = (s.bids || []).filter((b) => s.T - b.T <= 3 && isMine(s, b.cid));
    if (false && s.bids.filter((b) => b.cid === cid).length < 2 && Math.random() < 0.07 + 0.08 * t.players.filter((p) => p.unh).length) {
      const top = t.players.slice().sort((a, b) => b.ov - a.ov).slice(0, 10), un = t.players.filter((p) => p.unh);
      const p = un.length && Math.random() < 0.6 ? pick(un) : pick(top);
      if (p && !s.bids.some((b) => b.pid === p.id)) {
        const myS = ratings(t).ovr, pool = Object.values(s.teams).filter((x) => !x.local && !x.ext && !isMine(s, x.id) && x.id !== cid && x.lkey && LG[x.lkey] && LG[x.lkey].tier === 1);
        const strong = pool.filter((x) => ratings(x).ovr >= myS - 3), by = strong.length ? strong : pool;
        const b = pick(by);
        if (b) {
          const price = Math.round(p.value * (1.1 + Math.random() * 0.5) / 10000) * 10000;
          s.bidSeq = (s.bidSeq || 0) + 1;
          s.bids.push({ id: s.bidSeq, cid, pid: p.id, name: p.name, tid: b.id, club: b.name, price, T: s.T });
          res.notes.push(`💰 Proposta: o ${b.name} oferece ${(price / 1e6).toFixed(1).replace(".", ",")} mi por ${p.name} (${t.name}). Responda na aba Jogo.`);
        }
      }
    }
  }
  function acceptBid(s, bid) {
    s.bids = s.bids || []; const b = s.bids.find((x) => x.id === bid); if (!b) return "Proposta não encontrada.";
    const t = s.teams[b.cid], buyer = s.teams[b.tid]; const i = t ? t.players.findIndex((p) => p.id === b.pid) : -1;
    s.bids = s.bids.filter((x) => x.id !== bid);
    if (i < 0 || !buyer) return "O jogador não está mais no elenco.";
    { const e = sellBlock(t, t.players[i]); if (e) return e; }
    const p = t.players[i]; t.players.splice(i, 1);
    const li = (t.lineup || []).indexOf(p.id); if (li >= 0) { t.lineup.splice(li, 1); t.lineup = autoLineup(t); }
    cashAdd(s, b.cid, b.price, `Venda: ${p.name} para o ${buyer.name}`);
    s.sold = s.sold || []; s.sold.push({ p: { ...p }, tid: buyer.id });
    delete p.mo; delete p.unh; buyer.players.push(p);
    const spare = buyer.players.filter((q) => q.pos === p.pos && q.id !== p.id).sort((a, b) => a.ov - b.ov)[0];
    if (spare && buyer.players.length > 24) buyer.players.splice(buyer.players.indexOf(spare), 1);
    buyer.lineup = autoLineup(buyer);
    return null;
  }
  function rejectBid(s, bid) {
    s.bids = s.bids || []; const b = s.bids.find((x) => x.id === bid); if (!b) return null;
    s.bids = s.bids.filter((x) => x.id !== bid);
    const t = s.teams[b.cid], p = t && t.players.find((q) => q.id === b.pid);
    if (p) { p.mo = clamp100((p.mo == null ? 70 : p.mo) - (p.unh ? 15 : 8)); }
    return p && p.mo < 25 ? `${p.name} ficou chateado por você recusar a proposta.` : null;
  }
  // Contratos: cada jogador do meu clube tem ano de término; no fim da temporada quem não renovou sai de graça
  function ensureContracts(s) {
    const y = yearOf(s.T);
    for (const id of myClubs(s)) for (const p of (s.teams[id] || { players: [] }).players) if (p.ct == null) p.ct = y + ri(0, 3);
  }
  // Renovação: o salário passa a ser o salário real do jogador (ou a média de quem tem o mesmo OVR); pode subir ou cair
  // insatisfeito cobra mais para renovar: moral 70+ sem acréscimo; abaixo disso até +40% (moral 0)
  const unhappyFee = (p) => 1 + (p.mo == null || p.mo >= 70 ? 0 : Math.round((70 - p.mo) / 70 * 40) / 100);
  function renewWage(p, t) { return Math.round(wageBase(p, t) * unhappyFee(p)); }
  function renew(s, cid, pid) {
    const t = s.teams[cid], p = t && t.players.find((q) => q.id === pid); if (!p) return "Jogador não encontrado."; if (t.nt) return "Seleção não tem contratos.";
    const f = unhappyFee(p); if (f > 1) p.wm = f; else delete p.wm; p.ct = yearOf(s.T) + 3; p.wage = wageOf(p, t);
    p.mo = clamp100((p.mo == null ? 70 : p.mo) + 10);
    return null;
  }
  function expireContracts(s, ids) {
    const y = yearOf(s.T) - 0;
    for (const id of myClubs(s).filter((x) => ids.includes(x))) {
      const t = s.teams[id]; if (!t) continue;
      const exp = t.players.filter((p) => p.ct != null && p.ct < y + (s.T % 52 < 26 ? 0 : 1));
      // renovação automática de todos por 3 anos com o salário real (o insatisfeito cobra mais); ninguém sai de graça
      const out = [];
      for (const p of exp) { const f = unhappyFee(p); if (f > 1) p.wm = f; else delete p.wm; p.ct = y + (s.T % 52 < 26 ? 2 : 3); p.wage = wageOf(p, t); s.notices = s.notices || []; s.notices.push(`🔄 ${p.name} renovou automaticamente com o ${t.name} até ${p.ct} (salário de R$ ${Math.round(p.wage / 12).toLocaleString("pt-BR")} por mês${f > 1 ? `, ${Math.round((f - 1) * 100)}% a mais por estar insatisfeito` : ""}).`); }
      for (const p of out) {
        const pool = Object.values(s.teams).filter((x) => !x.local && !x.ext && !isMine(s, x.id) && x.lkey === t.lkey);
        const dest = pool.length ? pick(pool) : null;
        t.players.splice(t.players.indexOf(p), 1);
        const li = (t.lineup || []).indexOf(p.id); if (li >= 0) t.lineup.splice(li, 1);
        if (dest) { delete p.mo; delete p.unh; delete p.ct; delete p.wm; dest.players.push(p); dest.lineup = autoLineup(dest); }
        s.notices = s.notices || []; s.notices.push(`📄 O contrato de ${p.name} com o ${t.name} terminou e ele saiu de graça${dest ? " para o " + dest.name : ""}.`);
      }
      while (t.players.length < 22 || t.players.filter((q) => q.pos === "GK").length < 2) { const pos = t.players.filter((q) => q.pos === "GK").length < 2 ? "GK" : ["DEF", "MID", "ATT", "DEF", "MID"][t.players.length % 5]; const q = mkPlayer(pos, Math.max(45, Math.round(ratings(t).ovr) - 12), ri(17, 19)); q.ct = y + 3; t.players.push(q); s.notices = s.notices || []; s.notices.push(`🌱 ${q.name} (${q.age} anos) subiu da base para o ${t.name}.`); }
      if (out.length) t.lineup = autoLineup(t);
    }
  }
  function fireUser(s, res, why) {
    if (s.teams[s.user] && s.teams[s.user].nt && myClubs(s).length) switchClub(s, myClubs(s)[0]); // demissão é do clube, não da seleção
    const old = s.teams[s.user], others = myClubs(s).filter((x) => x !== s.user);
    s.rep = clamp(s.rep - 6, 0, 100);
    if (others.length) { // tem outro clube: apenas deixa este
      const oid = s.user;
      switchClub(s, others[0]); dropClub(s, oid);
      res.notes.push(`<span class="bad">🚫 Você foi demitido do ${old.name}. ${why} Você segue no ${s.teams[s.user].name}.</span>`);
      return;
    }
    const target = ratings(old).ovr - 1.5 + (s.rep - 50) * 0.03;
    const cands = Object.values(s.teams).filter((t) => t.id !== s.user && !t.local)
      .sort((a, b) => Math.abs(ratings(a).ovr - target) - Math.abs(ratings(b).ovr - target)).slice(0, 30);
    s.offers = shuffle(cands).slice(0, 5).map((t) => ({ tid: t.id, name: t.name, league: LG[t.lkey].name, country: COUNTRIES[t.country].name, ovr: Math.round(ratings(t).ovr * 10) / 10, cash: clubCash(t), why: "Oportunidade após a demissão." }));
    s.fired = { club: old.name, why };
    res.notes.push(`<span class="bad">🚫 Você foi demitido do ${old.name}! ${why} Escolha um novo emprego na aba Jogo.</span>`);
  }
  // Nível do clube: divisão + percentil. "esp" = pelo valor do elenco dentro do próprio campeonato; "atu" = pela posição atual na tabela.
  function clubVal(t) { return t.players.reduce((x, p) => x + (p.value || 0), 0); }
  function level(s, tid) {
    const t = s.teams[tid], tier = LG[t.lkey] ? LG[t.lkey].tier : 3;
    const ids = (s.lg && s.lg[t.lkey]) || [tid], n = Math.max(ids.length, 2);
    const rk = ids.slice().sort((a, b) => clubVal(s.teams[b]) - clubVal(s.teams[a])).indexOf(tid);
    const esp = (tier - 1) + (rk < 0 ? 0.5 : rk / (n - 1));
    let atu = esp;
    const c = Object.values(s.comps).find((x) => x.key === t.lkey && !x.done && x.tab && x.tab[tid] && x.ids.includes(tid));
    if (c && c.ids.some((i) => c.tab[i].p > 0)) {
      const pos = sortTab(c.ids, c.tab).indexOf(tid);
      atu = (tier - 1) + pos / (Math.max(c.ids.length, 2) - 1);
    }
    return { tier, esp, atu, rk: rk + 1 };
  }
  // Porte do clube para convites: média ponderada dos percentis de OVR (50%), torcida (20%) e caixa (30%) entre todos os clubes.
  function prestige(s) {
    const ts = Object.values(s.teams).filter((t) => !t.local && LG[t.lkey]);
    const pct = (f) => { const v = ts.map(f).sort((a, b) => a - b), m = {}; ts.forEach((t) => { const x = f(t); let lo = 0, hi = v.length; while (lo < hi) { const mid = (lo + hi) >> 1; if (v[mid] < x) lo = mid + 1; else hi = mid; } m[t.id] = lo / Math.max(v.length - 1, 1); }); return m; };
    const ov = {}; ts.forEach((t) => { ov[t.id] = ratings(t).ovr; });
    const po = pct((t) => ov[t.id]), pf = pct((t) => t.fans || 0), pc = pct((t) => clubCash(t)), out = {};
    ts.forEach((t) => { out[t.id] = { score: 0.5 * po[t.id] + 0.2 * pf[t.id] + 0.3 * pc[t.id], ovr: ov[t.id], po: po[t.id], pf: pf[t.id], pc: pc[t.id] }; });
    return out;
  }
  // Convites: clubes melhores que o meu (pelo valor), desde que minha posição atual seja compatível com o valor do clube.
  // Nunca de divisão inferior (nem em outro país).
  function jobOffers(s, why, res, cid, isDup, boost) {
    cid = cid != null ? cid : s.user;
    const me = level(s, cid), SLACK = 0.1;
    const myOvr = ratings(s.teams[cid]).ovr; // nunca convida para clube com OVR menor que o do meu time
    const lv = {};
    // Nunca convida de uma liga onde já tenho clube. Se tenho 2+ clubes na mesma divisão, os convites servem para trocar
    // um deles por clube de outra liga (mesma divisão ou melhor, OVR parecido).
    const held = new Set(myClubs(s).map((id) => s.teams[id].lkey));
    // Exceção: a liga do próprio clube que recebe o convite é permitida (aceitar substitui o clube, continuo com um por liga),
    // desde que eu não tenha outro clube nela.
    const ownL = s.teams[cid].lkey;
    if (myClubs(s).filter((id) => s.teams[id].lkey === ownL).length === 1) held.delete(ownL);
    const dup = !!isDup;
    const myTier = LG[s.teams[cid].lkey] ? LG[s.teams[cid].lkey].tier : 3;
    // Convite normal: o clube precisa ter porte maior (OVR, torcida e caixa juntos) e não pode ser de divisão inferior.
    // Quanto melhor minha campanha em relação ao esperado, mais alto o porte que pode me convidar.
    const P = dup ? null : prestige(s), mp = P && P[cid] ? P[cid] : { score: 0 };
    // Quanto maior a confiança da diretoria, maior o porte do clube que pode me convidar (60% → um pouco maior; 100% → bem maior)
    const conf = (s.conf || {})[cid] == null ? 60 : s.conf[cid];
    const capUp = 0.08 + Math.max(0, conf - 60) / 40 * 1.1 + (boost || 0), aim = capUp * 0.6; // boost: técnico de seleção (ou campeão com ela) chama atenção de clubes maiores
    const top = !dup && me.tier === 1 && me.rk <= 3;
    const elig = Object.values(s.teams).filter((t) => {
      if (t.id === cid || t.local || isMine(s, t.id) || !LG[t.lkey] || held.has(t.lkey)) return false;
      const L = (lv[t.id] = level(s, t.id));
      if (dup) return L.tier <= myTier && ratings(t).ovr >= myOvr - 4;
      // Clube top do país (3 maiores elencos da 1ª divisão): só recebe convite de clube com OVR maior ou do mesmo nível
      // (também top 3 da 1ª divisão do país dele, com OVR parecido). Ex.: Real Madrid → Barcelona, Atlético, Bayern, City.
      if (top) { const o = ratings(t).ovr; return L.tier === 1 && (o > myOvr || (L.rk <= 3 && o >= myOvr - 4)); }
      const d = P[t.id].score - mp.score;
      return L.tier <= myTier && d > 0.03 && d <= capUp && P[t.id].ovr >= myOvr - 2;
    });
    if (dup) elig.sort((a, b) => Math.abs(ratings(a).ovr - myOvr) - Math.abs(ratings(b).ovr - myOvr));
    else if (top) elig.sort((a, b) => Math.abs(ratings(a).ovr - myOvr) - Math.abs(ratings(b).ovr - myOvr));
    else elig.sort((a, b) => Math.abs(P[a.id].score - mp.score - aim) - Math.abs(P[b.id].score - mp.score - aim));
    // Um convite por país (sorteando os países), para não concentrar tudo no país com mais clubes elegíveis.
    const byC = {};
    elig.slice(0, 60).forEach((t) => { (byC[t.country] = byC[t.country] || []).push(t); });
    const picks = shuffle(Object.keys(byC)).slice(0, 3).map((k) => shuffle(byC[k].slice(0, 5))[0]);
    const mine = picks.map((t) => ({ for: cid, forName: s.teams[cid].name, tid: t.id, name: t.name, league: LG[t.lkey].name, country: COUNTRIES[t.country].name, ovr: Math.round(ratings(t).ovr * 10) / 10, cash: clubCash(t), why: (dup ? "Você tem 2 clubes nesta divisão: aceite para trocar este clube. " : why + " ") + (dup ? `Clube com o ${lv[t.id].rk}º maior elenco da ${LG[t.lkey].name}.` : `OVR ${Math.round(P[t.id].ovr * 10) / 10} (seu clube: ${Math.round(myOvr * 10) / 10}), torcida maior que ${Math.round(P[t.id].pf * 100)}% dos clubes, caixa maior que ${Math.round(P[t.id].pc * 100)}%.`) }));
    s.offers = (s.offers || []).filter((o) => o.for !== cid).concat(mine);
    if (picks.length) res.notes.push(`<span class="warn">Você recebeu ${picks.length} convite(s) de clube. Veja no topo.</span>`);
  }
  // Convite de troca, uma única vez: quando um clube meu passa a ficar na mesma divisão de outro clube meu
  // (subiu/desceu, ou foi adicionado). Só o clube que chegou recebe convites; eu escolho se saio dele.
  function dupOffers(s, res) {
    if (s.free) return;
    const cl = myClubs(s), cnt = {}, first = !s.lk0, prev = s.lk0 || {};
    cl.forEach((id) => { const k = s.teams[id].lkey; cnt[k] = (cnt[k] || 0) + 1; });
    const arrived = cl.filter((id) => prev[id] !== s.teams[id].lkey && cnt[s.teams[id].lkey] > 1);
    s.lk0 = {}; cl.forEach((id) => { s.lk0[id] = s.teams[id].lkey; });
    arrived.forEach((id) => jobOffers(s, "", res, id, true));
  }
  const jobMode = (s, id) => (s.jobModes && s.jobModes[id] != null ? s.jobModes[id] : s.jobMode || "");
  function periodicOffers(s, res, cid) {
    cid = cid != null ? cid : s.user;
    const u = s.teams[cid];
    const c = Object.values(s.comps).find((x) => (x.after === "lg" || x.after === "arG") && !x.done && x.tab && x.ids.includes(cid));
    let diff = 0, why = "Propostas de outros clubes.";
    if (c && c.tab[cid] && c.tab[cid].p > 0) {
      const tab = sortTab(c.ids, c.tab), pos = tab.indexOf(cid) + 1, exp = byStrength(s, c.ids).indexOf(cid) + 1;
      diff = exp - pos;
      why = `Você está em ${pos}º (esperado: ${exp}º).`;
    }
    // demissão agora é pela confiança da diretoria (ver afterMyMatch / boardFire)
    // convites pela confiança da diretoria: a cada 10 jogos, com chance maior quanto maior a confiança (a partir de 60%)
    if (s.free || jobMode(s, cid) === "refuse") return;
    const cf = (s.conf || {})[cid] == null ? 60 : s.conf[cid];
    const nb = ntBoost(s); // treinar uma seleção forte também atrai clubes
    if ((cf >= 60 && Math.random() < (cf - 50) / 50) || (nb > 0.15 && Math.random() < nb * 0.6)) jobOffers(s, nb > 0.15 && cf < 60 ? `Seu trabalho na seleção chamou atenção dos clubes.` : `Seu trabalho no ${u.name} chamou atenção (confiança da diretoria ${Math.round(cf)}%).`, res, cid, false, nb * 0.6);
    // convites de outros clubes só chegam quando sou campeão (ver championOffers)
  }
  // Convite só para campeão: ao ganhar qualquer campeonato, um clube maior convida o técnico daquele clube.
  function championOffers(s, c, res) {
    if (s.free || !c.done) return;
    let ch = c.champion;
    if (ch == null && c.tab && c.ids.every((i) => c.tab[i])) ch = sortTab(c.ids, c.tab)[0];
    if (ch == null || !isMine(s, ch)) return;
    if (s.teams[ch].nt) { // campeão com a seleção: clubes maiores chamam o técnico, e outras seleções também
      const nm = c.name.replace(/ \(mata-mata\)$| \(fase final\)$/, ""), big = /Copa do Mundo|Eurocopa|Copa América/.test(nm) ? 0.9 : /Copa Africana|Copa da Ásia|Copa Ouro/.test(nm) ? 0.6 : 0.5;
      for (const cid of myClubs(s)) if (jobMode(s, cid) !== "refuse") jobOffers(s, `Campeão com a seleção ${s.teams[ch].name}: ${nm}!`, res, cid, false, big);
      ntInvites(s, res, `Campeão: ${nm} com ${s.teams[ch].name}.`);
      return;
    }
    if (jobMode(s, ch) === "refuse") return;
    jobOffers(s, `Campeão: ${c.name}!`, res, ch);
    if (Math.random() < 0.3) ntInvites(s, res, `Campeão: ${c.name}.`);
  }
  function checkRollover(s, country, res, silent) {
    const tiers = LEAGUES.filter((l) => l.country === country).sort((a, b) => a.tier - b.tier);
    if (!tiers.every((l) => s.final[l.key])) return;
    const k = COUNTRIES[country].promo, tabs = tiers.map((l) => s.final[l.key]);
    const before = s.user;
    tiers.forEach((l, i) => {
      const mid = tabs[i].slice(i > 0 ? k : 0, tabs[i].length - (i < tiers.length - 1 ? k : 0));
      const dropped = i > 0 ? tabs[i - 1].slice(tabs[i - 1].length - k) : [];
      const up = i < tiers.length - 1 ? tabs[i + 1].slice(0, k) : [];
      s.lg[l.key] = mid.concat(dropped, up);
    });
    tiers.forEach((l) => s.lg[l.key].forEach((id) => (s.teams[id].lkey = l.key)));
    try { // campeão e vice da liga para a supercopa
      s.prevDom = s.prevDom || {}; const t1 = tabs[0], old = s.prevDom[country], pd = (s.prevDom[country] = old && (old.lgY === s.season[country] || old.cupY === s.season[country]) ? old : {});
      pd.lg = t1[0]; pd.lg2 = t1[1]; pd.rest = t1.slice(2, 6); pd.lgY = s.season[country]; if (pd.cupY != null && pd.cupY !== pd.lgY) { pd.cupW = null; pd.cupF = null; } pd.used = 0;
      trySuperCup(s, country);
    } catch (e) {}
    tiers.forEach((l) => delete s.final[l.key]);
    if (!silent && s.teams[before] && tiers.some((l) => tabs[l.tier - 1].includes(before))) {
      const nk = tiers.find((l) => s.lg[l.key].includes(before));
      if (nk) res.notes.push(`Na próxima temporada seu clube joga a ${nk.name}.`);
    }
    seasonAging(s, tiers.flatMap((l) => s.lg[l.key]));
    if (country === "BRA") createBrazil(s, s.season.BRA + 1);
    else if (country === "ARG") createArgentina(s, s.season.ARG + 1);
    else {
      createEuroLeagues(s, country, s.season[country] + 1);
      s.euDone++;
      if (s.euDone >= EU.length) { s.euDone = 0; s.euPend = s.season.EUCUPS + 1; euroTry(s); }
    }
  }

  function userMatches(s) {
    const out = [];
    for (const rd of s.q) { if (rd.fx.some((m) => m[0] === s.user || m[1] === s.user)) out.push(rd); }
    return out;
  }
  // "Série A - Rodada 10/38": nome da competição sem o ano + rodada atual/total (mata-mata mostra só a fase)
  function rodLabel(c, rd) {
    if (!c) return "";
    if (rd.k === "tab" && c.R) return `${c.name.replace(/\s+\d{4}(\/\d{2})?$/, "")} - Rodada ${Math.min(c.rDone + 1, c.R)}/${c.R}`;
    return rd.n || "";
  }
  function nextUserRound(s) {
    for (const rd of s.q) {
      const m = rd.fx.find((m) => m[0] === s.user || m[1] === s.user);
      if (m) {
        const c = s.comps[rd.c];
        const pos = (id) => { if (rd.k === "ko") { const o = c && c.order ? c.order.indexOf(id) : -1; return o >= 0 ? o + 1 : null; } if (rd.k !== "tab" || !c || !c.tab || !c.tab[id]) return null; const grp = c.groups && c.groups.find((x) => x.includes(id)); return sortTab(grp || c.ids, c.tab).indexOf(id) + 1; };
        return { cid: rd.c, ko: rd.k === "ko", fx: rd.fx.map((x) => [x[0], x[1]]), rodada: rodLabel(c, rd), hp: pos(m[0]), ap: pos(m[1]), T: rd.T, date: dateOf(rd.T), comp: c ? c.name + (rd.n ? " · " + rd.n : "") : "", home: s.teams[m[0]], away: s.teams[m[1]] }; }
    }
    return null;
  }

  // Estádio: capacidade real (stad) entre 10 mil e 100 mil; amplia de 10 em 10 mil por (capacidade atual x 100) reais.
  const STAD_MIN = 10000, STAD_MAX = 100000, STAD_STEP = 10000;
  function getStad(t) {
    const tier = t.lkey && LG[t.lkey] ? LG[t.lkey].tier : 3;
    const raw = t.stad || (tier === 1 ? 30000 : tier === 2 ? 20000 : STAD_MIN);
    return Math.max(STAD_MIN, Math.min(STAD_MAX, Math.round(raw / STAD_STEP) * STAD_STEP));
  }
  // Custo real de ampliar: cerca de € 8.000 por lugar (x 6,13), ou seja, ~R$ 490 milhões por 10 mil lugares: só clube muito rico amplia.
  const SEAT_COST = 8000 * 6.13;
  function stadCost(t) { return STAD_STEP * SEAT_COST; }
  function upgradeStadium(s) {
    const t = s.teams[s.user], cap = getStad(t);
    if (cap >= STAD_MAX) return "O estádio já está no tamanho máximo (100.000 lugares).";
    const cost = stadCost(t);
    if (s.cash < cost) return "Dinheiro insuficiente para ampliar o estádio.";
    led(s, s.user, `Ampliação do estádio para ${Math.min(STAD_MAX, cap + STAD_STEP).toLocaleString("pt-BR")} lugares`, -cost);
    s.cash -= cost; t.stad = Math.min(STAD_MAX, cap + STAD_STEP); t.stadUp = 1;
    return null;
  }
  // Meus clubes ficam com estádio de 100 mil, sem custo; ao deixar o clube, ele volta à capacidade real (stad0).
  function syncStad(s) {
    for (const t of Object.values(s.teams)) {
      if (isMine(s, t.id)) {
        if (t.stad0 === undefined && !t.stadUp) t.stad0 = getStad(t);
        if (t.stad !== STAD_MAX) { t.stad = STAD_MAX; t.stadUp = 1; }
      } else if (t.stad0 !== undefined) { t.stad = t.stad0; t.stadUp = 0; delete t.stad0; }
    }
  }
  // Ampliação automática do clube ativo: só se a procura por ingresso passa da capacidade e a obra custa até 25% do caixa (uma por vez).
  function autoStadium(s) {
    const t = s.teams[s.user]; let n = 0;
    while (n < 1 && getStad(t) < t.fans * 1000 * 0.12 * 1.1 && stadCost(t) <= s.cash * 0.25 && !upgradeStadium(s)) n++;
    return n;
  }
  // Renda do jogo: público x preço do ingresso; mandante fica com 70% e visitante com 30%.
  // O público varia com a torcida, o porte do adversário e o acaso.
  // Preço médio do ingresso (R$) por competição. Série A: ticket médio real do Brasileirão 2026 (R$ 52,64, Trivela/Pluri);
  // demais valores são estimativas de ordem de grandeza a partir do que os campeonatos cobram na vida real.
  const TICKET = { BRA1: 52, BRA2: 28, BRA3: 20, ARG1: 60, ARG2: 25, GER1: 200, GER2: 90, ENG1: 330, ENG2: 120, ESP1: 190, ESP2: 70, POR1: 110, POR2: 40, ITA1: 190, ITA2: 70, FRA1: 160, FRA2: 55,
    UCL: 500, UEL: 300, UECL: 200, LIB: 110, SUL: 70, MUN: 350, CDB: 70, EST: 35 };
  function ticketPrice(c, t) {
    const id = c && c.id ? String(c.id).replace(/_K$/, "") : "";
    if (c && c.key && TICKET[c.key]) return TICKET[c.key];
    if (TICKET[id]) return TICKET[id];
    if (id.indexOf("EST_") === 0) return TICKET.EST;
    if (id.indexOf("ARG1") === 0) return TICKET.ARG1;
    if (id.indexOf("BRA3") === 0) return TICKET.BRA3;
    if (id.indexOf("ARG2") === 0) return TICKET.ARG2;
    const tier = t.lkey && LG[t.lkey] ? LG[t.lkey].tier : 3;
    return [50, 30, 15][tier - 1] || 15;
  }
  // fases decisivas custam mais: quanto mais importante o jogo, mais caro o ingresso
  const stageMult = (n) => (/final/i.test(n || "") && !/semi/i.test(n) ? 2 : /semi/i.test(n || "") ? 1.6 : /quartas/i.test(n || "") ? 1.35 : /oitavas/i.test(n || "") ? 1.15 : 1);
  function gateOf(s, hid, aid, c, stage) {
    const t = s.teams[hid], cap = getStad(t);
    const tier = t.lkey && LG[t.lkey] ? LG[t.lkey].tier : 3;
    const opp = aid != null && s.teams[aid] ? s.teams[aid] : null;
    const oppF = opp ? clamp(0.75 + 0.3 * Math.min(opp.fans / Math.max(t.fans, 1), 2), 0.75, 1.3) : 1;
    const att = Math.round(Math.min(cap, t.fans * 1000 * 0.12 * rnd(0.65, 1.3) * oppF));
    const price = Math.round(ticketPrice(c, t) * stageMult(stage));
    const rev = att * price;
    return { att, cap, price, rev, home: rev, away: 0 }; // toda a renda é do mandante
  }
  // Clubes meus que jogam na próxima rodada que envolve algum deles.
  function nextRoundClubs(s) {
    for (const rd of s.q) {
      const ids = [];
      for (const m of rd.fx) { for (const id of [m[0], m[1]]) if (isMine(s, id) && !ids.includes(id)) ids.push(id); if (ids.length) break; } // só o primeiro jogo meu: cada jogo meu é jogado separado
      if (ids.length) return { T: rd.T, date: dateOf(rd.T), clubs: coachIds(s).filter((id) => ids.includes(id)) };
    }
    return null;
  }
  // Livro-caixa do clube que estou comandando (histórico de dinheiro recebido e pago)
  function led(s, id, d, v) {
    if (!v) return;
    s.ledger = s.ledger || [];
    s.ledger.push({ T: s.T, id, d, v: Math.round(v) });
    if (s.ledger.length > 4000) s.ledger.splice(0, s.ledger.length - 4000);
  }
  const CUP_PRIZE_X = { UCL: 30, UEL: 30, UECL: 30, LIB: 20, SUL: 20, CDB: 15 }; // prêmio por fase vencida (valor-base × fator)
  const STAD_MAINT = 10; // R$ por lugar por mês
  const monthIdx = (T) => { const d = new Date(Date.UTC(START_YEAR, 0, 1) + Math.round(T * 7) * 864e5); return d.getUTCFullYear() * 12 + d.getUTCMonth(); };
  const MESES = ["janeiro","fevereiro","março","abril","maio","junho","julho","agosto","setembro","outubro","novembro","dezembro"];
  // salários são pagos uma vez por mês (soma dos salários por rodada × 52/12)
  function paySalaries(s, T) {
    calibrateWages(s);
    const mi = monthIdx(T);
    if (s.payM == null) s.payM = mi - 1;
    while (s.payM < mi) {
      s.payM++;
      for (const id of myClubs(s)) {
        const tm = s.teams[id], R = clubRev(tm), amt = Math.round(payroll(tm) / 12);
        const tv = Math.round((R * 0.44) / 12), com = Math.round((R * 0.32) / 12), ops = Math.round((R * 0.08) / 12), mes = `${MESES[s.payM % 12]}/${Math.floor(s.payM / 12)}`;
        const net = tv + com - ops - amt;
        if (id === s.user) s.cash += net; else { s.cashes = s.cashes || {}; s.cashes[id] = (s.cashes[id] || 0) + net; }
        s.ledger = s.ledger || [];
        (s.payNote = s.payNote || []).push({ mes, id, amt, tv, com, ops }); // aviso único na tela: salários do mês pagos
        s.ledger.push({ T, id, d: `Direitos de TV de ${mes}`, v: tv }, { T, id, d: `Patrocínio e comercial de ${mes}`, v: com }, { T, id, d: `Custos operacionais de ${mes}`, v: -ops }, { T, id, d: `Salários de ${mes}`, v: -amt });
      }
    }
  }
  // Fecha uma rodada: tabela/copas (processRound) + finanças dos meus clubes.
  function settleRd(s, rd, res, pre) {
    processRound(s, rd, res, false, pre);
    try { ntCallTick(s, res); } catch (e) {}
    try { euroTry(s); } catch (e) {}
    if (!rd.part) paySalaries(s, rd.T);
    const credit = (id, x, wage) => {
      if (id === s.user) { res.gate += x; res.wages += wage; return; }
      s.cashes = s.cashes || {};
      s.cashes[id] = (s.cashes[id] || 0) + x - wage;
    };
    rd.fx.forEach(([h, a], fi) => {
      if (!isMine(s, h) && !isMine(s, a)) return;
      const gt = (pre && pre[fi] && pre[fi].gate) || gateOf(s, h, a, s.comps[rd.c], rd.n);
      res.gates = res.gates || [];
      res.gates.push({ home: s.teams[h].name, away: s.teams[a].name, att: gt.att, cap: gt.cap, rev: gt.rev, homeShare: gt.home, awayShare: gt.away, homeMine: isMine(s, h), awayMine: isMine(s, a) });
      if (isClub(s, h)) { credit(h, gt.home, 0); s.ledger = s.ledger || []; s.ledger.push({ T: rd.T, id: h, d: `Renda: ${s.teams[h].name} x ${s.teams[a].name} (público ${gt.att.toLocaleString("pt-BR")})`, v: Math.round(gt.home) }); }
    });
  }
  function playRound(s) {
    syncStad(s);
    const u = s.teams[s.user];
    const res = { reports: [], notes: [], wages: 0, gate: 0, skipped: 0, fixed: fixLineup(u) };
    const nOffers = s.offers.length;
    let guard = 0;
    while (s.q.length && guard++ < 5000) {
      const rd = s.q.shift();
      s.T = rd.T; ageCheck(s);
      const anyMine = rd.fx.some((m) => isMine(s, m[0]) || isMine(s, m[1]));
      settleRd(s, rd, res, null);
      if (anyMine) break;
      res.skipped++;
      if (s.offers.length > nOffers) break;
    }
    s.cash += res.gate - res.wages;
    res.date = dateOf(s.T);
    return res;
  }

  // ---- Jogo ao vivo: todos os confrontos da rodada avançam minuto a minuto ----
  const SUBS_MAX = 5;
  function liveRates(m) {
    const rh = ratingsL(m.on.h), ra = ratingsL(m.on.a);
    const nh = m.on.h.length, na = m.on.a.length;
    const tf = (t) => (t.tactic === "Ofensiva" ? [1.06, 0.94] : t.tactic === "Defensiva" ? [0.94, 1.06] : [1, 1]);
    const [ah, dh] = tf(m.H), [aa, da] = tf(m.A);
    const S = simS(m.H, m.A);
    const HA = m.neutral ? 0 : HOME_ADV; // campo neutro: sem vantagem de mando
    let xh = clamp((m.neutral ? 1.23 : 1.33) * Math.exp((rh.A * ah - ra.D * da + HA) / S), 0.15, 5);
    let xa = clamp((m.neutral ? 1.23 : 1.125) * Math.exp((ra.A * aa - rh.D * dh - HA) / S), 0.15, 5);
    xh *= Math.pow(nh / 11, 1.3) * Math.pow(11 / Math.max(na, 1), 0.5);
    xa *= Math.pow(na / 11, 1.3) * Math.pow(11 / Math.max(nh, 1), 0.5);
    m.px = { h: xh / 90, a: xa / 90 };
  }
  function createLive(s, rd) {
    const c = s.comps[rd.c];
    const live = { rd, T: rd.T, date: dateOf(rd.T), comp: c ? c.name + (rd.n ? " · " + rd.n : "") : "", rodada: rodLabel(c, rd), minute: 0, pending: [], done: false, matches: [] };
    rd.fx.forEach(([h, a, k], i) => {
      const H = s.teams[h], A = s.teams[a];
      for (const [t, id] of [[H, h], [A, a]]) { if (isMine(s, id)) fixLineup(t); else t.lineup = autoLineup(t); }
      const m = { i, hid: h, aid: a, H, A, gh: 0, ga: 0, sh: [], sa: [], evh: [], eva: [], ev: [], subs: { h: 0, a: 0 }, mine: { h: isMine(s, h), a: isMine(s, a) }, neutral: isNeutral(rd) };
      const tie = rd.k === "ko" && c && c.ties && c.ties[k];
      if (tie && tie.res.length) m.ida = { r: tie.res[0], home: tie.a === h ? 0 : 1 }; // jogo de volta: resultado da ida ([gols do time A, gols do time B]; home=0 se o mandante da volta era o A)
      m.on = { h: lineupPlayers(H).slice(), a: lineupPlayers(A).slice() };
      const bench = (t) => t.players.filter((p) => avail(p) && !t.lineup.includes(p.id)).sort((x, y) => y.ov - x.ov);
      m.bench = { h: bench(H), a: bench(A) };
      m.gate = gateOf(s, h, a, c, rd.n);
      live.matches.push(m);
    });
    if (!rd.dec) { // quem estava fora cumpre mais um jogo de suspensão/lesão
      for (const m of live.matches) for (const t of [m.H, m.A]) for (const p of t.players) { if (p.sus > 0) p.sus--; if (p.inj > 0) p.inj--; }
      rd.dec = 1;
    }
    live.matches.forEach(liveRates);
    // Se mais de um jogo é meu nesta rodada, eles acontecem um de cada vez (como se fossem em horários diferentes);
    // os jogos dos outros times acontecem junto do meu último jogo.
    const my = live.matches.filter((m) => m.mine.h || m.mine.a).map((m) => m.i);
    if (my.length > 1) {
      live.stages = my.slice(0, -1).map((i) => [i]);
      live.stages.push(live.matches.map((m) => m.i).filter((i) => !my.slice(0, -1).includes(i)));
      live.stage = 0;
      live.matches.forEach((m) => { if (!live.stages[0].includes(m.i)) m.hold = true; });
    }
    return live;
  }
  function startRound(s) {
    syncStad(s);
    if (s.fired) return { res: { reports: [], notes: [], wages: 0, gate: 0, skipped: 0 }, live: null, blocked: true };
    const u = s.teams[s.user];
    const res = { reports: [], notes: [], wages: 0, gate: 0, skipped: 0, fixed: fixLineup(u) };
    const nOffers = s.offers.length;
    while (s.q.length) {
      const rd = s.q[0];
      if (rd.fx.some((m) => isMine(s, m[0]) || isMine(s, m[1]))) {
        // Mais de um jogo meu na mesma rodada: cada um vira uma rodada própria (como se fosse em outro dia);
        // os jogos dos outros times acontecem junto do meu último jogo.
        const mi = rd.fx.map((m, i) => (isMine(s, m[0]) || isMine(s, m[1]) ? i : -1)).filter((i) => i >= 0);
        if (mi.length > 1) {
          const first = Object.assign({}, rd, { fx: [rd.fx[mi[0]]], part: true });
          rd.fx = rd.fx.filter((m, i) => i !== mi[0]);
          s.q.unshift(first);
          s.T = first.T; ageCheck(s); return { res, live: createLive(s, first) };
        }
        s.T = rd.T; ageCheck(s); return { res, live: createLive(s, rd) };
      }
      s.q.shift(); s.T = rd.T; ageCheck(s);
      processRound(s, rd, res, false); res.skipped++;
      if (s.offers.length > nOffers) break;
    }
    res.date = dateOf(s.T);
    return { res, live: null };
  }
  function wpickP(list, wf) {
    const tot = list.reduce((x, p) => x + wf(p), 0);
    let r = Math.random() * tot;
    for (const p of list) { r -= wf(p); if (r <= 0) return p; }
    return list[list.length - 1];
  }
  function autoReorg(m, side) { // sem goleiro em campo: o auxiliar troca o pior jogador de linha pelo goleiro reserva
    if (m.on[side].some((p) => p.pos === "GK") || m.subs[side] >= SUBS_MAX) return false;
    const gk = m.bench[side].find((p) => p.pos === "GK");
    if (!gk || !m.on[side].length) return false;
    const out = m.on[side].slice().sort((a, b) => a.ov - b.ov)[0];
    return swapPlayers(m, side, out.id, gk.id, "auto");
  }
  function swapPlayers(m, side, outId, inId, why) {
    const oi = m.on[side].findIndex((p) => p.id === outId), bi = m.bench[side].findIndex((p) => p.id === inId);
    if (oi < 0 || bi < 0 || m.subs[side] >= SUBS_MAX) return false;
    const pout = m.on[side][oi], pin = m.bench[side][bi];
    unrole(pout);
    m.on[side][oi] = pin; m.bench[side].splice(bi, 1); m.subs[side]++;
    m.ev.push({ min: m.min || 0, type: "sub", side, name: pin.name, out: pout.name, club: (side === "h" ? m.H : m.A).name, why });
    liveRates(m);
    return true;
  }
  // Reposicionar um jogador em campo durante a partida (clique no campo). Fora da posição natural ele rende menos até o fim do jogo.
  const SP_GROUP = { GOL: "GK", LD: "DEF", ZAG: "DEF", LE: "DEF", VOL: "MID", ME: "MID", MC: "MID", MEI: "MID", MD: "MID", PD: "ATT", PE: "ATT", SA: "ATT", CA: "ATT" };
  function liveReposition(live, mi, side, pid, newSp) {
    const m = live.matches[mi], p = m.on[side].find((q) => q.id === pid), g = SP_GROUP[newSp];
    if (!p || !g) return false;
    if (!p.rp) p.rp = { pos: p.pos, sp: p.sp, ov: p.ov };
    const nat = p.rp, natSp = nat.sp || ({ GK: "GOL", DEF: "ZAG", MID: "MC", ATT: "CA" })[nat.pos];
    const f = newSp === natSp ? 1 : (ALTS[natSp] || []).includes(newSp) ? 1 : g === nat.pos ? 0.95 : (g === "GK" || nat.pos === "GK") ? 0.6 : 0.85;
    p.pos = g; p.sp = newSp; p.ov = Math.max(1, Math.round(nat.ov * f));
    m.ev.push({ min: live.minute, type: "pos", side, name: p.name, sp: newSp, club: (side === "h" ? m.H : m.A).name });
    liveRates(m);
    return true;
  }
  function unrole(p) { if (p && p.rp) { p.pos = p.rp.pos; p.sp = p.rp.sp; p.ov = p.rp.ov; delete p.rp; } }
  function restoreRoles(live) {
    for (const m of live.matches) for (const side of ["h", "a"]) for (const p of m.on[side].concat(m.bench[side])) unrole(p);
  }
  function liveSub(live, mi, side, outId, inId) {
    const m = live.matches[mi]; m.min = live.minute;
    const ok = swapPlayers(m, side, outId, inId, "user");
    const p = live.pending[0];
    if (ok && p && p.kind === "inj" && p.outId === outId) live.pending.shift();
    return ok;
  }
  // chance de converter um pênalti: qualidade do batedor menos a do goleiro adversário
  function penProb(m, side, k) {
    const gk = m.on[side === "h" ? "a" : "h"].find((q) => q.pos === "GK");
    return clamp(0.76 + (k.ov - 70) * 0.004 - (gk ? (gk.ov - 70) * 0.002 : 0), 0.5, 0.92);
  }
  function penKick(m, side, k, mn) {
    const team = side === "h" ? m.H : m.A, ok = Math.random() < penProb(m, side, k);
    if (ok) { if (side === "h") { m.gh++; m.sh.push(k.name); } else { m.ga++; m.sa.push(k.name); } }
    m.ev.push({ min: mn, type: "pen", side, name: k.name, club: team.name, ok });
    return ok;
  }
  function liveTakePen(live, mi, side, kid) {
    const p = live.pending[0];
    if (!p || p.kind !== "pen" || p.mi !== mi || p.side !== side) return false;
    const m = live.matches[mi], k = m.on[side].find((q) => q.id === kid);
    if (!k) return false;
    live.pending.shift(); penKick(m, side, k, p.min);
    return true;
  }
  function liveMinute(s, live, m) {
    const mn = live.minute; m.min = mn;
    for (const side of ["h", "a"]) {
      const team = side === "h" ? m.H : m.A, evs = side === "h" ? m.evh : m.eva;
      // gols
      if (m.on[side].length && Math.random() < m.px[side]) {
        const p = wpickP(m.on[side], (q) => ({ ATT: 3, MID: 1.5, DEF: 0.4, GK: 0.01 }[q.pos] * q.ov));
        if (side === "h") { m.gh++; m.sh.push(p.name); } else { m.ga++; m.sa.push(p.name); }
        m.ev.push({ min: mn, type: "goal", side, name: p.name, club: team.name, how: (() => { const r = Math.random(); return r < 0.07 ? "fk" : r < 0.17 ? "corner" : undefined; })() }); // how:"fk" = gol de falta (só na animação)
      }
      // pênalti (o técnico escolhe o batedor no próprio time; os outros times usam o melhor batedor)
      if (m.on[side].length > 8 && Math.random() < 0.14 / 90) {
        m.ev.push({ min: mn, type: "penwin", side, name: "", club: team.name });
        if (isMine(s, team.id)) live.pending.push({ kind: "pen", mi: m.i, side, club: team.name, min: mn });
        else { const k = m.on[side].filter((q) => q.pos !== "GK").sort((x, y) => y.ov - x.ov)[0]; if (k) penKick(m, side, k, mn); }
      }
      // expulsão
      if (m.on[side].length > 8 && Math.random() < 0.05 / 90) {
        const p = wpickP(m.on[side], (q) => ({ GK: 0.2, DEF: 1.4, MID: 1, ATT: 0.7 }[q.pos]));
        m.on[side].splice(m.on[side].indexOf(p), 1); unrole(p);
        p.sus = pick([1, 1, 1, 1, 1, 2, 2, 3, 4]); p.yc = 0;
        evs.push({ type: "red", name: p.name, n: p.sus });
        m.ev.push({ min: mn, type: "red", side, name: p.name, n: p.sus, club: team.name });
        liveRates(m);
        if (isMine(s, team.id)) live.pending.push({ mi: m.i, side, name: p.name, club: team.name, sp: p.sp || ({ GK: "GOL", DEF: "ZAG", MID: "MC", ATT: "CA" })[p.pos], ov: p.ov });
        else autoReorg(m, side);
      }
      // lesão (substituição automática por reserva do mesmo setor)
      if (m.on[side].length > 8 && Math.random() < 0.19 / 90) {
        const p = m.on[side][ri(0, m.on[side].length - 1)];
        const r = Math.random();
        p.inj = r < 0.5 ? ri(1, 2) : r < 0.8 ? ri(3, 5) : r < 0.96 ? ri(6, 12) : ri(13, 30);
        evs.push({ type: "inj", name: p.name, n: p.inj });
        m.ev.push({ min: mn, type: "inj", side, name: p.name, n: p.inj, club: team.name });
        if (isMine(s, team.id)) { // o técnico decide a substituição (o lesionado sai de campo ao resolver)
          live.pending.push({ kind: "inj", mi: m.i, side, name: p.name, club: team.name, outId: p.id, n: p.inj });
        } else {
          const b = m.bench[side].find((q) => q.pos === p.pos);
          if (b && m.subs[side] < SUBS_MAX) swapPlayers(m, side, p.id, b.id, "lesao");
          else { m.on[side].splice(m.on[side].indexOf(p), 1); liveRates(m); autoReorg(m, side); }
        }
      }
      // cartão amarelo (3º amarelo = suspenso na próxima rodada)
      if (m.on[side].length && Math.random() < 1.5 / 90) {
        m.ycm = m.ycm || {};
        let p = wpickP(m.on[side], (q) => ({ GK: 0.1, DEF: 1.4, MID: 1.3, ATT: 0.9 }[q.pos]));
        // quem já tem amarelo na partida joga com mais cuidado: 65% das vezes o cartão vai para outro
        if (m.ycm[p.id] >= 1 && Math.random() < 0.65) p = wpickP(m.on[side], (q) => ({ GK: 0.1, DEF: 1.4, MID: 1.3, ATT: 0.9 }[q.pos]) * (m.ycm[q.id] ? 0.2 : 1));
        m.ycm[p.id] = (m.ycm[p.id] || 0) + 1;
        if (m.ycm[p.id] >= 2) { // dois amarelos na mesma partida = expulso
          m.ev.push({ min: mn, type: "yellow", side, name: p.name, club: team.name, second: true });
          m.on[side].splice(m.on[side].indexOf(p), 1); unrole(p);
          p.sus = 1; p.yc = 0;
          evs.push({ type: "red", name: p.name, n: p.sus });
          m.ev.push({ min: mn, type: "red", side, name: p.name, n: p.sus, club: team.name, second: true });
          liveRates(m);
          if (isMine(s, team.id)) live.pending.push({ mi: m.i, side, name: p.name, club: team.name, sp: p.sp || ({ GK: "GOL", DEF: "ZAG", MID: "MC", ATT: "CA" })[p.pos], ov: p.ov });
          else autoReorg(m, side);
        } else {
          p.yc = (p.yc || 0) + 1;
          const third = p.yc >= 3;
          m.ev.push({ min: mn, type: "yellow", side, name: p.name, club: team.name, third });
          if (third) { p.yc = 0; p.sus = 1; evs.push({ type: "yc3", name: p.name, n: 1 }); }
        }
      }
    }
  }
  // Pênaltis ao vivo: se a decisão do meu mata-mata empatar no agregado, a cobrança é sorteada aqui (e revelada cobrança a cobrança na tela).
  function prepShoot(s, live) {
    if (live.rd.k !== "ko") return;
    const c = s.comps[live.rd.c];
    for (const m of live.matches) {
      if (!(m.mine.h || m.mine.a)) continue;
      const t = c && c.ties && c.ties[live.rd.fx[m.i][2]];
      if (!t || t.w !== null || t.res.length !== t.legs - 1) continue;
      let ga = 0, gb = 0;
      t.res.forEach((r, i) => { if (i % 2 === 0) { ga += r[0]; gb += r[1]; } else { ga += r[1]; gb += r[0]; } });
      const li = t.res.length;
      if (li % 2 === 0) { ga += m.gh; gb += m.ga; } else { ga += m.ga; gb += m.gh; }
      if (ga !== gb) continue;
      const order = (tm) => m.on[tm === m.H ? "h" : "a"].filter((p) => p.pos !== "GK").sort((x, y) => y.ov - x.ov).concat(m.on[tm === m.H ? "h" : "a"].filter((p) => p.pos === "GK"));
      const side = { [t.a]: t.a === m.hid ? m.H : m.A, [t.b]: t.b === m.hid ? m.H : m.A };
      const ta = side[t.a], tb = side[t.b], oa = order(ta), ob = order(tb);
      const kicks = [];
      const kick = (tm, list, i) => { const p = list[i % list.length] || { name: "Jogador", ov: 60 }; return { team: tm.id, club: tm.name, name: p.name, ok: Math.random() < clamp(0.76 + ((p.ov || 60) - 70) * 0.004, 0.6, 0.9) }; };
      let fa = 0, fb = 0, ka = 0, kb = 0;
      for (;;) {
        const first = ka === kb;
        const k = first ? kick(ta, oa, ka) : kick(tb, ob, kb);
        kicks.push(k);
        if (first) { ka++; if (k.ok) fa++; } else { kb++; if (k.ok) fb++; }
        if (ka <= 5 && kb <= 5) { if (fa > fb + (5 - kb) || fb > fa + (5 - ka)) break; }
        if (ka === kb && ka >= 5 && fa !== fb) break;
        if (kicks.length > 60) { fa += 1; break; }
      }
      live.shoot = { mi: m.i, a: ta.name, b: tb.name, kicks, shown: 0, pk: [fa, fb], w: fa > fb ? t.a : t.b, tie: live.rd.fx[m.i][2], ids: [t.a, t.b] };
      return;
    }
  }
  function liveStep(s, live, n) {
    for (let k = 0; k < n && !live.done && !live.pending.length && !live.wait; k++) {
      live.minute++;
      for (const m of live.matches) if (!m.hold && !m.fin) liveMinute(s, live, m);
      if (live.minute === 90 && live.added == null) { // acréscimos: crescem com substituições, cartões, lesões e gols
        let n = 0;
        for (const m of live.matches) if (!m.hold && !m.fin) n += m.subs.h + m.subs.a + m.ev.filter((e) => ["yellow", "red", "inj", "goal", "pen"].includes(e.type)).length;
        live.added = clamp(Math.round(0.7 + n * 0.25 + Math.random() * 2), 1, 8);
      }
      if (live.minute >= 90 + (live.added || 0)) {
        if (live.stages && live.stage < live.stages.length - 1) { live.stages[live.stage].forEach((i) => { live.matches[i].fin = true; }); live.wait = true; } // fim de um dos meus jogos; o próximo começa quando o técnico mandar
        else { live.done = true; prepShoot(s, live); }
      }
    }
  }
  function liveNext(live) { // começa o próximo jogo da fila
    if (!live || !live.wait) return false;
    live.stage++; live.stages[live.stage].forEach((i) => { live.matches[i].hold = false; });
    live.wait = false; live.minute = 0; live.added = null;
    return true;
  }
  function liveResolve(live) { // fecha a tela de expulsão/lesão: o lesionado não substituído sai e o auxiliar garante um goleiro em campo
    const p = live.pending.shift();
    if (!p) return;
    const m = live.matches[p.mi];
    if (p.kind === "pen") { const k = m.on[p.side].filter((q) => q.pos !== "GK").sort((x, y) => y.ov - x.ov)[0]; if (k) penKick(m, p.side, k, p.min); return; }
    if (p.kind === "inj") {
      const i = m.on[p.side].findIndex((q) => q.id === p.outId);
      if (i >= 0) { m.on[p.side].splice(i, 1); liveRates(m); }
    }
    autoReorg(m, p.side);
  }
  function liveFinish(s, live, res) {
    restoreRoles(live);
    const pre = live.matches.map((m) => ({ gh: m.gh, ga: m.ga, sh: m.sh, sa: m.sa, evh: m.evh, eva: m.eva, gate: m.gate }));
    const ix = s.q.indexOf(live.rd);
    if (ix >= 0) s.q.splice(ix, 1);
    s.T = live.rd.T; ageCheck(s);
    if (live.shoot) { const t = s.comps[live.rd.c].ties[live.shoot.tie]; t.pre = { w: live.shoot.w, pk: live.shoot.pk }; }
    settleRd(s, live.rd, res, pre);
    s.cash += res.gate - res.wages;
    res.date = dateOf(s.T);
    return res;
  }


  // Listas reais de times por divisão (ligas.json): vale para o save em andamento no dia do primeiro jogo real do campeonato.
  // Meus times continuam na divisão em que estão; se sobrar time numa liga, o pior colocado (que não é meu) cai para a de baixo.
  function applyLeagues(s, data) {
    const report = [];
    if (!data || !data.leagues) return report;
    s.ligasAp = s.ligasAp || {};
    const byName = {}; Object.values(s.teams).forEach((t) => (byName[t.name] = t.id));
    for (const country of Object.keys(data.leagues)) {
      const dl = data.leagues[country];
      if (!dl || !dl.tiers || !COUNTRIES[country] || s.season[country] !== dl.year || s.ligasAp[country] === dl.year) continue;
      const tiers = LEAGUES.filter((l) => l.country === country).sort((a, b) => a.tier - b.tier);
      if (!tiers.every((l) => dl.tiers[l.key] && s.lg[l.key])) continue;
      const comp = {};
      for (const l of tiers) comp[l.key] = Object.values(s.comps).find((c) => c.key === l.key && !c.done && c.tab && c.ids);
      if (!tiers.every((l) => comp[l.key])) continue;
      const cur = {}, n = {}, all = new Set();
      tiers.forEach((l) => { cur[l.key] = s.lg[l.key].slice(); n[l.key] = cur[l.key].length; cur[l.key].forEach((id) => all.add(id)); });
      const curOf = {}; tiers.forEach((l) => cur[l.key].forEach((id) => (curOf[id] = l.key)));
      const D = {}, used = new Set();
      for (const l of tiers) D[l.key] = [];
      for (const l of tiers) for (const nm of dl.tiers[l.key]) { const id = byName[nm]; if (id != null && all.has(id) && !used.has(id)) { used.add(id); D[l.key].push(id); } }
      // meus times ficam onde estão
      for (const id of all) if (isMineG(s, id)) { for (const l of tiers) D[l.key] = D[l.key].filter((x) => x !== id); D[curOf[id]].push(id); used.add(id); }
      const pool = [...all].filter((id) => !used.has(id));
      const str = (id) => ratings(s.teams[id]).ovr;
      // "pior colocado" = pior posição na tabela final REAL da temporada anterior (dl.previous[key] = nomes da 1ª à última posição)
      const pidx = (key, id) => { const p = dl.previous && dl.previous[key]; return p ? p.indexOf(s.teams[id].name) : -1; };
      const worst = (key) => {
        const cand = D[key].filter((id) => !isMineG(s, id));
        const st = cand.filter((id) => pidx(key, id) >= 0);
        if (st.length) return st.sort((a, b) => pidx(key, b) - pidx(key, a))[0];
        return cand.slice().sort((a, b) => str(a) - str(b))[0];
      };
      const best = (arr, key) => {
        const cand = arr.filter((id) => !isMineG(s, id));
        const st = key ? cand.filter((id) => pidx(key, id) >= 0) : [];
        if (st.length) return st.sort((a, b) => pidx(key, a) - pidx(key, b))[0];
        return cand.sort((a, b) => str(b) - str(a))[0];
      };
      tiers.forEach((l, i) => {
        const k = l.key, last = i === tiers.length - 1;
        while (D[k].length > n[k]) { const w = worst(k); if (w == null) break; D[k] = D[k].filter((x) => x !== w); if (!last) D[tiers[i + 1].key].push(w); else pool.push(w); }
        while (D[k].length < n[k]) {
          const src = !last ? best(D[tiers[i + 1].key], tiers[i + 1].key) : null;
          if (src != null) { D[tiers[i + 1].key] = D[tiers[i + 1].key].filter((x) => x !== src); D[k].push(src); continue; }
          const p = best(pool, null); if (p == null) break; pool.splice(pool.indexOf(p), 1); D[k].push(p);
        }
      });
      const flat = tiers.flatMap((l) => D[l.key]);
      if (pool.length || flat.length !== all.size || new Set(flat).size !== flat.length || tiers.some((l) => D[l.key].length !== n[l.key])) { report.push({ country, error: "listas incompatíveis, nada foi alterado" }); continue; }
      const moves = [];
      for (const l of tiers) {
        const k = l.key, c = comp[k];
        const rem = cur[k].filter((id) => !D[k].includes(id)).sort((a, b) => str(b) - str(a));
        const add = D[k].filter((id) => !cur[k].includes(id)).sort((a, b) => str(b) - str(a));
        const map = {}; rem.forEach((r, j) => (map[r] = add[j]));
        if (!rem.length) continue;
        const rp = (id) => (map[id] != null ? map[id] : id);
        c.ids = c.ids.map(rp); if (c.order) c.order = c.order.map(rp);
        const tab = {}; Object.keys(c.tab).forEach((id) => (tab[rp(+id)] = c.tab[id])); c.tab = tab;
        if (c.groups) c.groups = c.groups.map((g) => g.map(rp));
        for (const rd of s.q) if (rd.c === c.id) rd.fx = rd.fx.map((m) => [rp(m[0]), rp(m[1])].concat(m.slice(2)));
        rem.forEach((r, j) => moves.push(`${s.teams[add[j]].name} entra na ${l.name}, ${s.teams[r].name} sai`));
      }
      for (const l of tiers) { s.lg[l.key] = D[l.key]; D[l.key].forEach((id) => (s.teams[id].lkey = l.key)); }
      s.ligasAp[country] = dl.year;
      report.push({ country, moves });
    }
    return report;
  }

  function acceptOffer(s, tid) {
    const o = s.offers.find((x) => x.tid === tid);
    if (!o) return "Convite inválido.";
    if (s.teams[s.user] && s.teams[s.user].nt && myClubs(s).length) switchClub(s, o.for != null && myClubs(s).includes(o.for) ? o.for : myClubs(s)[0]);
    const old = o.for != null && myClubs(s).includes(o.for) ? o.for : s.user;
    s.offers = s.offers.filter((x) => x.for !== o.for && x.tid !== tid);
    if (old === s.user) {
      if (s.clubs && s.clubs.includes(old)) { s.clubs = s.clubs.map((x) => (x === old ? tid : x)); if (s.cashes) delete s.cashes[tid]; }
      s.user = tid; s.cash = o.cash; s.fired = null;
      if (!s.offers.some((x) => x.for === s.user)) { /* ofertas de outros clubes meus continuam */ }
    } else { // troca de outro clube meu (não o ativo): sai do antigo e assume o novo com o caixa dele
      s.clubs = s.clubs.map((x) => (x === old ? tid : x));
      s.cashes = s.cashes || {}; delete s.cashes[old]; s.cashes[tid] = o.cash;
      s.offers = s.offers.map((x) => (x.for === old ? { ...x, for: tid } : x));
    }
    if (s.jobModes && s.jobModes[old] != null) { s.jobModes[tid] = s.jobModes[old]; delete s.jobModes[old]; }
    s.teams[tid].lineup = autoLineup(s.teams[tid]);
    syncStad(s);
    return null;
  }

  function market(s) {
    const out = [];
    for (const t of Object.values(s.teams)) if (!isMine(s, t.id) && !t.nt) for (const p of t.players) out.push({ ...p, team: t.name, tid: t.id });
    for (const p of s.ext || []) out.push({ ...p, team: p.club, tid: -1 }); // jogadores de clubes fora das ligas do jogo (Messi, Cristiano...)
    return out;
  }
  // procura jogador (de outro clube) pelo nome e clube, para o clique "contratar" em qualquer tela
  function lookup(s, name, club) {
    const t = Object.values(s.teams).find((x) => x.name === club && !x.nt);
    if (!t) { const e = (s.ext || []).find((x) => x.name === name && x.club === club); return e ? { id: e.id, name: e.name, pos: e.pos, sp: e.sp, ov: e.ov, age: e.age, team: e.club, price: Math.round(e.value * 1.15) } : null; }
    if (isMine(s, t.id)) return null;
    const p = t.players.find((x) => x.name === name);
    return p ? { id: p.id, name: p.name, pos: p.pos, sp: p.sp, ov: p.ov, age: p.age, inj: p.inj, sus: p.sus, team: t.name, price: Math.round(p.value * 1.15) } : null;
  }
  function findPlayer(s, pid) {
    const xi = (s.ext || []).findIndex((p) => p.id === pid);
    if (xi >= 0) return { t: { id: -1, name: s.ext[xi].club, players: s.ext, ext: true }, i: xi, p: s.ext[xi] };
    for (const t of Object.values(s.teams)) {
      const i = t.players.findIndex((p) => p.id === pid);
      if (i >= 0) return { t, i, p: t.players[i] };
    }
    return null;
  }
  function buy(s, pid) {
    const u = s.teams[s.user];
    if (u && u.nt) return "Seleção não contrata: troque para um dos seus clubes.";
    const f = findPlayer(s, pid);
    if (!f || isMine(s, f.t.id) || f.t.nt) return "Jogador indisponível.";
    const price = Math.round(f.p.value * 1.15);
    if (s.cash < price) return "Dinheiro insuficiente.";
    s.cash -= price; led(s, s.user, `Compra: ${f.p.name} (${f.t.name})`, -price);
    f.t.players.splice(f.i, 1);
    if (f.t.ext) { delete f.p.club; delete f.p.ext; f.p.real = 1; }
    f.p.ct = yearOf(s.T) + ri(3, 5); f.p.mo = 75; delete f.p.wm;
    u.players.push(f.p);
    s.bought = s.bought || []; s.sold = s.sold || [];
    const bn = f.p.name.toLowerCase();
    if (!s.bought.includes(bn)) s.bought.push(bn);
    s.sold = s.sold.filter((x) => x.p.name.toLowerCase() !== bn);
    if (!f.t.ext) {
      f.t.players.push(mkPlayer(f.p.pos, f.p.ov - 4 + rnd(-2, 2), ri(18, 30)));
      f.t.lineup = autoLineup(f.t);
    }
    return null;
  }
  // Elenco mínimo: 22 jogadores, sendo pelo menos 2 goleiros
  function sellBlock(u, p) {
    if (u.players.length <= 22) return "Elenco mínimo de 22 jogadores.";
    if (p && p.pos === "GK" && u.players.filter((q) => q.pos === "GK").length <= 2) return "O elenco precisa ter pelo menos 2 goleiros.";
    return null;
  }
  // Caixa negativo: venda obrigatória. Sugere o jogador de menor valor que, vendido, deixa o caixa positivo.
  function forcedSales(s) {
    const out = [];
    for (const cid of myClubs(s)) {
      const cash = cid === s.user ? s.cash : (s.cashes || {})[cid] || 0; if (cash >= 0) continue;
      const t = s.teams[cid], need = -cash;
      const ok = t.players.filter((p) => !sellBlock(t, p)).sort((a, b) => a.value - b.value);
      const sug = ok.find((p) => p.value >= need) || ok[ok.length - 1] || null;
      out.push({ cid, name: t.name, cash, need, pid: sug ? sug.id : null, pname: sug ? sug.name : null, pval: sug ? sug.value : 0, covers: !!(sug && sug.value >= need) });
    }
    return out;
  }
  function sell(s, pid) {
    const u = s.teams[s.user]; if (u && u.nt) return "Jogador de seleção não é vendido.";
    const i = u.players.findIndex((p) => p.id === pid);
    if (i < 0) return "Jogador não encontrado.";
    { const e = sellBlock(u, u.players[i]); if (e) return e; }
    const p = u.players[i];
    s.cash += Math.round(p.value * 0.85); led(s, s.user, `Venda: ${p.name}`, Math.round(p.value * 0.85));
    u.players.splice(i, 1);
    const ids = Object.keys(s.teams).filter((k) => !isMine(s, +k) && !s.teams[k].local);
    const buyer = s.teams[pick(ids)];
    s.sold = s.sold || [];
    s.sold.push({ p: { ...p }, tid: buyer.id });
    buyer.players.push(p);
    const spare = buyer.players.filter((q) => q.pos === p.pos && q.id !== p.id).sort((a, b) => a.ov - b.ov)[0];
    if (spare && buyer.players.length > 24) buyer.players.splice(buyer.players.indexOf(spare), 1);
    buyer.lineup = autoLineup(buyer);
    return null;
  }

  // Leilão: outros clubes dão lances pelo jogador; o usuário escolhe quem leva.
  function auction(s, pid) {
    const u = s.teams[s.user]; if (u && u.nt) return null;
    const p = u.players.find((q) => q.id === pid);
    if (!p) return { err: "Jogador não encontrado." };
    { const e = sellBlock(u, p); if (e) return { err: e }; }
    // Jogador de outro clube na vida real volta para o clube real dele; se na vida real é do meu time, qualquer clube pode comprar.
    const rc = (typeof globalThis !== "undefined" && globalThis.REALCLUB && globalThis.REALCLUB[String(p.name).toLowerCase()]) || null;
    if (rc && !rc.includes(u.name)) {
      const t = Object.values(s.teams).find((x) => rc.includes(x.name) && !isMine(s, x.id) && !x.local && LG[x.lkey]);
      if (t) {
        const bid = Math.max(10000, Math.round(p.value * (1 + Math.random() * 0.15) / 10000) * 10000);
        return { pid, name: p.name, pos: p.pos, sp: p.sp, ov: p.ov, value: p.value, real: t.name, bids: [{ tid: t.id, name: t.name, league: LG[t.lkey].name, country: COUNTRIES[t.country].name, bid }] };
      }
    }
    const ids = Object.keys(s.teams).filter((k) => !isMine(s, +k) && !s.teams[k].local && LG[s.teams[k].lkey]);
    for (let i = ids.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; }
    const bids = [];
    for (const k of ids.slice(0, 40)) {
      const t = s.teams[k];
      const best = Math.max(0, ...t.players.filter((q) => q.pos === p.pos).map((q) => q.ov));
      if (p.ov < best - 8) continue;
      const f = p.ov > best + 2 ? 1.12 + Math.random() * 0.28 : p.ov >= best - 2 ? 1 + Math.random() * 0.15 : 1 + Math.random() * 0.05;
      const cap = clubCash(t) * 0.7;
      const bid = Math.round(Math.min(p.value * f, cap, p.value * 1.4) / 10000) * 10000;
      if (bid < p.value || bid < 10000) continue; // lance nunca abaixo do valor de mercado
      bids.push({ tid: t.id, name: t.name, league: LG[t.lkey].name, country: COUNTRIES[t.country].name, bid });
    }
    if (!bids.length) { // sempre algum clube paga pelo menos o valor mínimo
      const pool = ids.map((k) => s.teams[k]);
      const rich = pool.filter((x) => clubCash(x) * 0.7 >= p.value), t = rich.length ? shuffle(rich)[0] : shuffle(pool)[0];
      if (t) bids.push({ tid: t.id, name: t.name, league: LG[t.lkey].name, country: COUNTRIES[t.country].name, bid: Math.round(p.value) });
    }
    bids.sort((a, b) => b.bid - a.bid);
    return { pid, name: p.name, pos: p.pos, sp: p.sp, ov: p.ov, value: p.value, bids: bids.slice(0, 8) };
  }
  function sellTo(s, pid, tid, price) {
    const u = s.teams[s.user], buyer = s.teams[tid]; if (u && u.nt) return "Jogador de seleção não é vendido.";
    const i = u.players.findIndex((q) => q.id === pid);
    if (i < 0 || !buyer) return "Negócio inválido.";
    { const e = sellBlock(u, u.players[i]); if (e) return e; }
    const p = u.players[i];
    s.cash += price; led(s, s.user, `Leilão: ${p.name}`, price);
    u.players.splice(i, 1);
    s.sold = s.sold || []; s.bought = s.bought || [];
    s.sold = s.sold.filter((x) => x.p.name.toLowerCase() !== p.name.toLowerCase());
    s.sold.push({ p: { ...p }, tid: +tid });
    s.bought = s.bought.filter((x) => x !== p.name.toLowerCase());
    const li = u.lineup.indexOf(pid); if (li >= 0) u.lineup.splice(li, 1);
    buyer.players.push(p);
    const spare = buyer.players.filter((q) => q.pos === p.pos && q.id !== p.id).sort((a, b) => a.ov - b.ov)[0];
    if (spare && buyer.players.length > 24) buyer.players.splice(buyer.players.indexOf(spare), 1);
    buyer.lineup = autoLineup(buyer);
    return null;
  }

  // Atualização: sobrescreve elencos de TODOS os times, menos o do usuário;
  // remove dos outros qualquer jogador (mesmo nome) que esteja no time do usuário.
  function applyUpdate(s, data, opts) {
    const initial = !!(opts && opts.initial); // novo jogo: o time escolhido também recebe o elenco real
    const isMine = initial ? () => false : isMineG;
    const u = s.teams[s.user];
    const key = (x) => String(x).toLowerCase();
    const NB = (data.notas && data.notas.t) || {}; // bônus de OVR (−3..+3) pelas notas reais do Sofascore
    const nbo = (tname, pname) => (NB[tname] && NB[tname][pname]) || 0;
    // Saves antigos: sem registro de compras, ninguém sai do elenco nesta atualização
    s.sold = s.sold || [];
    const mine = initial ? new Set() : new Set((s.clubs || [s.user]).concat(s.user).filter((id) => s.teams[id] && !s.teams[id].nt).flatMap((id) => s.teams[id].players.map((p) => key(p.name))));
    const bought = mine; // meu elenco nunca é atualizado
    const joined = [];
    const realTeam = {}; // nome do jogador -> time real (no elencos.json), exceto o time do usuário
    for (const dt of data.teams || []) {
      const t = Object.values(s.teams).find((x) => x.name === dt.name);
      if (!t || isMine(s, t.id)) continue;
      for (const q of dt.players || []) realTeam[key(q.name)] = t.id;
    }
    // meu elenco não muda, mas ganha os gols de carreira real (cg) quando existirem
    for (const dt of data.teams || []) {
      const t = Object.values(s.teams).find((x) => x.name === dt.name);
      if (!t || !isMine(s, t.id)) continue;
      if (dt.stad) { if (t.stadUp) t.stad0 = dt.stad; else t.stad = dt.stad; }
      { const sv = (dt.players || []).reduce((x, q) => x + (q.value || 0), 0); if (sv > 0) t.realSV = sv; }
      const cgs = {}; for (const q of dt.players || []) if (q.cg) cgs[key(q.name)] = q.cg;
      // contratação real: quem chegou ao meu clube na vida real desde a última atualização entra no meu elenco
      // (quem saiu na vida real continua comigo; quem eu vendi não volta)
      if (!initial) {
        s.realSeen = s.realSeen || {};
        const prev = s.realSeen[t.id], soldN = new Set(s.sold.map((x) => key(x.p.name)));
        if (prev) {
          const pv = new Set(prev);
          for (const q of dt.players || []) {
            const k = key(q.name);
            if (pv.has(k) || soldN.has(k)) continue;
            if (mine.has(k)) { // já é de um clube meu: se a venda real foi de um clube meu para este, ele fica só neste
              if (t.players.some((p) => key(p.name) === k)) continue;
              const o = myClubs(s).map((id) => s.teams[id]).find((x) => x !== t && x.players.some((p) => key(p.name) === k));
              if (!o) continue;
              const pl = o.players.find((p) => key(p.name) === k);
              o.players.splice(o.players.indexOf(pl), 1);
              const li = (o.lineup || []).indexOf(pl.id); if (li >= 0) { o.lineup.splice(li, 1); o.lineup = autoLineup(o); }
              t.players.push(pl); joined.push(q.name + " → " + t.name + " (saiu do " + o.name + ")");
              continue;
            }
            const age = q.age || 25;
            const ov = q.ov || (q.value ? Math.max(1, ovFromValue(q.value, age, q.sp, t.lkey) + nbo(dt.name, q.name)) : 55);
            const value = q.value || valueOf(ov, age, q.sp, t.lkey);
            t.players.push({ id: PID++, name: q.name, pos: q.pos, sp: q.sp, cg: q.cg || 0, ov, of: ov, age, value, wage: Math.round(value / 900), long: age > 40 ? 1 : 0, real: 1, ...(q.nat ? { nat: q.nat } : {}) });
            mine.add(k); joined.push(q.name + " → " + t.name);
          }
        }
        s.realSeen[t.id] = (dt.players || []).map((q) => key(q.name));
      }
      for (const p of t.players) if (cgs[key(p.name)]) p.cg = cgs[key(p.name)];
    }
    // ovr, valor, idade e salário de TODOS os meus jogadores acompanham o desempenho/valor real (Transfermarkt), mesmo sem mexer no elenco
    if (!initial) {
      const real = {}, realT = {}; // realT: por clube (nomes iguais em clubes diferentes, ex.: Paulo Henrique)
      for (const dt of data.teams || []) for (const q of dt.players || []) { real[key(q.name)] = q; realT[dt.name + "|" + key(q.name)] = q; }
      for (const q of data.outros || []) real[key(q.name)] = q;
      for (const t of Object.values(s.teams)) {
        if (!isMine(s, t.id)) continue;
        for (const p of t.players) {
          const q = realT[t.name + "|" + key(p.name)] || real[key(p.name)];
          if (!q || !(q.value || q.ov)) continue;
          const age = q.age || p.age;
          p.ov = q.ov || Math.max(1, ovFromValue(q.value, age, q.sp || p.sp, t.lkey) + nbo(t.name, q.name));
          if (q.sp) p.sp = q.sp;
          p.of = p.ov; p.age = age; p.value = q.value || valueOf(p.ov, age, q.sp || p.sp, t.lkey); p.wage = wageOf(p, t);
          p.long = age > 40 ? 1 : 0; p.real = 1; // jogador com dado real: o Transfermarkt manda no OVR dele
          if (q.nat) p.nat = q.nat; if (q.nat2) p.nat2 = q.nat2;
        }
        if (isMineG(s, t.id) && t.id === s.user) fixLineup(t);
      }
    }
    let n = 0, removed = 0, left = [], kept = 0;
    for (const dt of data.teams || []) {
      const t = Object.values(s.teams).find((x) => x.name === dt.name);
      if (!t || isMine(s, t.id)) continue;
      const ps = [];
      for (const q of dt.players || []) {
        // jogador comprado por mim continua comigo; os que saíram de verdade vão para o novo clube
        if (mine.has(key(q.name)) && bought.has(key(q.name))) { removed++; continue; }
        const age = q.age || 25;
        const ov = q.ov || (q.value ? Math.max(1, ovFromValue(q.value, age, q.sp, t.lkey) + nbo(dt.name, q.name)) : 55);
        const value = q.value || valueOf(ov, age, q.sp, t.lkey);
        ps.push({ id: PID++, name: q.name, pos: q.pos, sp: q.sp, cg: q.cg || 0, ov, age, value, wage: Math.round(value / 900), long: age > 40 ? 1 : 0, ...(q.nat ? { nat: q.nat } : {}), ...(q.nat2 ? { nat2: q.nat2 } : {}) });
      }
      if (dt.stad) { if (t.stadUp) t.stad0 = dt.stad; else t.stad = dt.stad; }
      t.players = ps; t.lineup = autoLineup(t); n++;
    }
    // jogadores que eu vendi continuam no clube comprador, a menos que o elenco real já os traga em algum clube
    for (const x of s.sold) {
      const nm = key(x.p.name);
      if (realTeam[nm] !== undefined) continue;
      const b = s.teams[x.tid];
      if (!b || isMine(s, b.id) || b.players.some((p) => key(p.name) === nm)) continue;
      b.players.push({ ...x.p, id: PID++ }); kept++;
    }
    // jogadores originais do meu time que, no mundo real, foram para outro clube: transfere também aqui
    for (const p of initial ? [] : u.players.slice()) {
      const nm = key(p.name);
      if (bought.has(nm) || realTeam[nm] === undefined) continue;
      u.players.splice(u.players.indexOf(p), 1);
      const li = u.lineup.indexOf(p.id); if (li >= 0) u.lineup.splice(li, 1);
      left.push(p.name + " → " + s.teams[realTeam[nm]].name);
    }
    for (const t of Object.values(s.teams)) {
      if (isMine(s, t.id)) continue;
      for (const pos of ["GK", "DEF", "MID", "ATT"]) {
        const min = { GK: 2, DEF: 6, MID: 6, ATT: 4 }[pos];
        while (t.players.filter((p) => p.pos === pos).length < min) t.players.push(mkPlayer(pos, t.base - 5, ri(18, 30)));
      }
      t.lineup = autoLineup(t);
    }
    // Jogadores de clubes fora das ligas do jogo: ficam num pool externo, comprados pelo valor de mercado
    if (data.outros) {
      const have = new Set();
      for (const t of Object.values(s.teams)) if (!t.nt) for (const p of t.players) have.add(key(p.name));
      s.ext = [];
      for (const q of data.outros) {
        if (have.has(key(q.name))) continue;
        const age = q.age || 27;
        const ov = q.ov || ovFromValue(q.value, age, q.sp);
        const value = q.value || valueOf(ov, age, q.sp);
        s.ext.push({ id: PID++, name: q.name, pos: q.pos, sp: q.sp, cg: q.cg || 0, ov, age, value, wage: Math.round(value / 900), long: age > 40 ? 1 : 0, club: q.club, ext: 1, ...(q.nat ? { nat: q.nat } : {}) });
      }
    }
    try { setSelecoes(data.selecoes); setTorneios(data.torneios); natCatchup(s); } catch (e) {}
    syncStad(s);
    if (opts && opts.initial) s.wageV = 0;
    calibrateWages(s);
    return { teams: n, removed, kept, left, joined };
  }


  // Vários clubes sob o meu comando: o ativo usa s.cash; os demais guardam o caixa em s.cashes.
  function myClubs(s) { if (s.free) return []; const l = s.clubs && s.clubs.length ? s.clubs : [s.user]; return l.filter((id) => s.teams[id] && !s.teams[id].nt); }
  function coachIds(s) { const l = myClubs(s).slice(); if (!s.free) for (const id of ntJobs(s)) if (!l.includes(id)) l.push(id); return l; } // clubes + seleções
  function addClub(s, id) {
    id = +id;
    if (!s.teams[id]) return "Time inválido.";
    if (myClubs(s).includes(id)) return "Você já comanda este time.";
    if (s.teams[id].local) return "Time indisponível.";
    if (s.free) { // estava sem clube: assume este
      s.free = false; s.fired = null; s.offers = []; s.user = id; s.clubs = [id]; s.cashes = {};
      s.cash = clubCash(s.teams[id]); s.teams[id].lineup = autoLineup(s.teams[id]);
      syncStad(s);
      return null;
    }
    s.clubs = myClubs(s).concat(id);
    s.cashes = s.cashes || {};
    s.cashes[id] = clubCash(s.teams[id]);
    s.teams[id].lineup = autoLineup(s.teams[id]);
    dupOffers(s, { notes: [] });
    syncStad(s);
    return null;
  }
  function switchClub(s, id) {
    id = +id;
    if (id === s.user || !coachIds(s).includes(id)) return "Time inválido.";
    s.cashes = s.cashes || {};
    s.cashes[s.user] = s.cash;
    s.user = id;
    s.cash = s.cashes[id] || 0;
    delete s.cashes[id];
    fixLineup(s.teams[id]);
    return null;
  }
  function dropClub(s, id) {
    id = +id;
    if (!myClubs(s).includes(id)) return "Você não comanda este time.";
    if (id === s.user) {
      const others = myClubs(s).filter((x) => x !== id);
      if (others.length) switchClub(s, others[0]);
      else { // largou o último: fica sem clube até adicionar outro
        s.free = true; s.clubs = []; s.cashes = {}; s.offers = [];
        s.fired = { club: s.teams[id].name, why: "Você deixou o time." };
        return null;
      }
    }
    s.clubs = (s.clubs || []).filter((x) => x !== id);
    if (s.cashes) delete s.cashes[id];
    syncStad(s);
    return null;
  }
  const api = { domRebuild, setCopas, domCatchup, ntBoard, setTorneios, natCatchup, ntCallNext, ntCallWin, ntOfferAnswer, ntInvites, ntPool, ntCallSet, ntLocked, takeNational, ntInfo, ntRefresh, coachIds, setSelecoes, createNatCups, forcedSales, sellBlock, compGoal, boardInfo, acceptBid, rejectBid, renew, renewWage, ensureContracts, championOffers, simMatch, wageOf, calibrateWages, slotMap, liveNext, prestige, syncStad, ALTS, dupOffers, jobOffers, level, liveReposition, applyLeagues, clubCash, yearOf, startRound, liveStep, liveSub, liveTakePen, penProb, liveResolve, liveFinish, autoReorg, getStad, stadCost, upgradeStadium, autoStadium, clubRev, payroll, migrateFin, migrateOvr2, topScorers, topScorersComp, lookup, yearOf, bestFormation, avail, nextRoundClubs, myClubs, addClub, switchClub, dropClub, STATES, CONT, COUNTRIES, LEAGUES, LG, FORMATIONS, TACTICS, newGame, autoLineup, ratings, playRound, acceptOffer, market, buy, sell, auction, sellTo, applyUpdate, resetPid, migrateOvr, lineupPlayers, fixLineup, nextUserRound, sortTab, dateOf, userComps, userMatches };
  if (typeof module !== "undefined") module.exports = api; else root.Game = api;
})(typeof window !== "undefined" ? window : globalThis);
