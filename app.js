{
const $ = id => document.getElementById(id), T = THREE, TAU = Math.PI * 2, D = Math.PI / 180;
const FIRE = '#ff7a59', EARTH = '#d8b46a', AIR = '#9be0e4', WATER = '#6fa3ff', EL = [FIRE, EARTH, AIR, WATER];
const SIGNS = ['白羊', '金牛', '双子', '巨蟹', '狮子', '处女', '天秤', '天蝎', '射手', '摩羯', '水瓶', '双鱼'].map(n => [n]);
const HOUSES = Array.from({ length: 12 }, (_, i) => i + 1), NUM = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二'];
// 由内到外：传统的快慢顺序；m = 小行星/凯龙
const PL = [['Moon', '月亮', '#e9e6da'], ['Mercury', '水星', '#b9c7c9'], ['Venus', '金星', '#f4c9a8'], ['Sun', '太阳', '#ffd257'], ['Mars', '火星', '#f0573a'], ['Vesta', '灶神星', '#d99a8b', 1], ['Juno', '婚神星', '#d3a3c4', 1], ['Ceres', '谷神星', '#c5cf92', 1], ['Pallas', '智神星', '#a8bfe0', 1], ['Jupiter', '木星', '#e3a873'], ['Saturn', '土星', '#d9c48c'], ['Chiron', '凯龙星', '#b48f7a', 1], ['Uranus', '天王星', '#8fe3dc'], ['Neptune', '海王星', '#5f8bff'], ['Pluto', '冥王星', '#b98a9b']].map(([id, name, color, m]) => ({ id, name, color, m: !!m, u: .1, k: m ? 0 : 1, L: 0, h: 0, v: 0 }));
const ASP = [[0, 8, '合', '#f3ecdc'], [60, 5, '六合', '#7fc8e8'], [90, 7, '四分', '#ff7a59'], [120, 7, '三分', '#7fc8e8'], [180, 8, '对分', '#ff7a59']];
const CAPS = { disc: '外圈是黄道十二星座，内圈是十二宫，中心是地球。箭头是运动方向，橙色为逆行；细线是行星间的特殊夹角。', torus: '大圈 φ 是星座，小圈 θ 是宫位，r 是行星。小点是全部可能的格子，亮块是这一刻占到的格子。', sky: '' };
const slow = matchMedia('(prefers-reduced-motion:reduce)').matches;

/* ---------- 状态 ---------- */
let S = { v: 'sky', t: Date.now(), place: { n: '柏林', lat: 52.524, lon: 13.411, z: 'Europe/Berlin' }, sys: 'placidus', ast: false, asp: true, grid: true, trail: true, under: false, rule: 'modern', fix: true, sel: 'Moon', speed: '0.0416667', play: false, keep: true, set: false };
// 只写进这台设备的浏览器存储；全程没有任何上传代码
const KEY = 'that-sky-1';
try { Object.assign(S, JSON.parse(localStorage.getItem(KEY) || '{}'), { play: false }); } catch (e) {}
const save = () => { try { S.keep && S.set ? localStorage.setItem(KEY, JSON.stringify(S)) : localStorage.removeItem(KEY); } catch (e) {} };

/* ---------- 当地时间 <-> UTC ---------- */
const place = () => S.place;
const fmts = {};
function offset(ms) { // 该地此刻与 UTC 的差（毫秒），含历史夏令时
  if (!S.place.z) return S.place.off * 36e5;
  const z = S.place.z, f = fmts[z] ||= new Intl.DateTimeFormat('en-US', { timeZone: z, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric', second: 'numeric' });
  const p = {}; for (const x of f.formatToParts(ms)) p[x.type] = +x.value;
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - Math.floor(ms / 1000) * 1000;
}
const toLocal = ms => new Date(ms + offset(ms)).toISOString().slice(0, 16);
function fromLocal(s) { const w = Date.parse(s + 'Z'); let u = w - offset(w); return w - offset(u); }

/* ---------- 三种坐标映射（可连续混合） ---------- */
const W = { disc: 0, sphere: 0, torus: 0 }, RT = 6.1, V = new T.Vector3();
let turn = 0; // 平面星盘的整体转角
function at(L, h, u, out = new T.Vector3()) { // L 黄经°，h 宫位角°，u 层 0..1
  const a = L * D; let x = 0, y = 0, z = 0;
  if (W.disc > 0) { const r = 1.2 + u * 7, b = a + turn * D; x += W.disc * r * Math.cos(b); z -= W.disc * r * Math.sin(b); }
  if (W.sphere > 0) { const th = h / 2 * D, r = u * 8.2; x += W.sphere * r * Math.sin(th) * Math.cos(a); z -= W.sphere * r * Math.sin(th) * Math.sin(a); y += W.sphere * r * Math.cos(th); }
  if (W.torus > 0) { const th = h * D, r = u * 3.9, q = RT + r * Math.cos(th); x += W.torus * q * Math.cos(a); z -= W.torus * q * Math.sin(a); y += W.torus * r * Math.sin(th); }
  return out.set(x, y, z);
}

/* ---------- 场景 ---------- */
const stage = $('stage'), labels = $('labels');
let R; try { R = new T.WebGLRenderer({ antialias: true, alpha: true }); } catch (e) { $('wait').textContent = '这个浏览器没有开启 WebGL，无法显示三维模型。右侧的位置列表仍然可用。'; }
if (R) { R.setPixelRatio(Math.min(devicePixelRatio, 2)); stage.insertBefore(R.domElement, labels); }
const scene = new T.Scene(), cam = new T.PerspectiveCamera(38, 1, .1, 200);
scene.add(new T.AmbientLight('#ffffff', 1.5)); const sun = new T.DirectionalLight('#fff3dc', 2.6); sun.position.set(-6, 12, 8); scene.add(sun);
const lineMat = (color, opacity) => new T.LineBasicMaterial({ color, transparent: true, opacity, depthWrite: false });
const dyn = (n, mat, Kind = T.Line) => { const g = new T.BufferGeometry(); g.setAttribute('position', new T.BufferAttribute(new Float32Array(n * 3), 3).setUsage(T.DynamicDrawUsage)); const o = new Kind(g, mat); o.frustumCulled = false; scene.add(o); return o; };
const put = (o, i, v) => o.geometry.attributes.position.setXYZ(i, v.x, v.y, v.z), done = o => { o.geometry.attributes.position.needsUpdate = true; };

// 外壳：每个星座一片彩色半透明面 + 经纬网
const NL = 72, NH = 48, shell = SIGNS.map((_, s) => { const g = new T.PlaneGeometry(1, 1, NL / 12, NH), m = new T.Mesh(g, new T.MeshBasicMaterial({ color: EL[s % 4], transparent: true, opacity: .1, side: T.DoubleSide, depthWrite: false })); m.frustumCulled = false; scene.add(m); return m; });
const gridL = SIGNS.map((_, s) => dyn(NH + 1, lineMat(EL[s % 4], .5))), gridH = HOUSES.map(() => dyn(145, lineMat('#f3ecdc', .22)));
// 带子：此刻所有可能的位置（h 由 L 决定）
const NB = 180, ribbon = (() => { const g = new T.PlaneGeometry(1, 1, NB, 1), c = new Float32Array((NB + 1) * 6), col = new T.Color(); for (let j = 0; j < 2; j++) for (let i = 0; i <= NB; i++) { col.set(EL[Math.floor(Math.min(i, NB - 1) / 15) % 4]); col.toArray(c, (j * (NB + 1) + i) * 3); } g.setAttribute('color', new T.BufferAttribute(c, 3)); const m = new T.Mesh(g, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: .26, side: T.DoubleSide, depthWrite: false })); m.frustumCulled = false; scene.add(m); return m; })();
const ribEdge = dyn(NB + 1, lineMat('#f3ecdc', .8));
const selL = dyn(97, lineMat('#ffffff', 1)), selH = dyn(145, lineMat(FIRE, 1)), spoke = dyn(2, lineMat('#ffffff', .8));
const orbit = PL.map(p => dyn(NB + 1, lineMat(p.color, .3)));
const cuspLines = dyn(24, lineMat('#f3ecdc', .4), T.LineSegments), axis = dyn(4, lineMat(FIRE, 1), T.LineSegments);
// 平面星盘的星座环与宫位环
const ring = new T.Group(); scene.add(ring);
const sector = (r0, r1, color, op) => { const m = new T.Mesh(new T.RingGeometry(r0, r1, 24, 1, 0, 30 * D), new T.MeshBasicMaterial({ color, transparent: true, opacity: op, side: T.DoubleSide, depthWrite: false })); m.rotation.x = -Math.PI / 2; m.userData.op = op; return m; };
const signSec = SIGNS.map((_, i) => { const p = new T.Group(), m = sector(9.5, 11, EL[i % 4], .42); p.add(m); p.userData.m = m; ring.add(p); return p; });
const HN = 16, houseSec = HOUSES.map((_, i) => dyn((HN + 1) * 2, new T.MeshBasicMaterial({ color: '#f3ecdc', transparent: true, side: T.DoubleSide, depthWrite: false }), T.Mesh));
houseSec.forEach(m => { const ix = []; for (let k = 0; k < HN; k++) ix.push(k * 2, k * 2 + 1, k * 2 + 2, k * 2 + 1, k * 2 + 3, k * 2 + 2); m.geometry.setIndex(ix); });
const earth = new T.Mesh(new T.SphereGeometry(.42, 24, 16), new T.MeshStandardMaterial({ color: '#4f9fb0', roughness: .7, transparent: true })); scene.add(earth);
for (const p of PL) { p.mesh = new T.Mesh(new T.SphereGeometry(p.id === 'Sun' ? .34 : .25, 24, 16), new T.MeshStandardMaterial({ color: p.color, roughness: .55, emissive: p.color, emissiveIntensity: p.id === 'Sun' ? .5 : .15 })); p.mesh.userData.p = p; scene.add(p.mesh); }
{ const g = new T.RingGeometry(.34, .5, 40), m = new T.Mesh(g, new T.MeshBasicMaterial({ color: '#d9c48c', side: T.DoubleSide })); m.rotation.x = -1.2; PL.find(p => p.id === 'Saturn').mesh.add(m); }

// 全部可能性：每颗行星一层，每层 12 星座 × 12 宫
const dots = dyn(PL.length * 144, new T.PointsMaterial({ size: 2.4 * Math.min(devicePixelRatio, 2), sizeAttenuation: false, vertexColors: true, transparent: true, depthWrite: false }), T.Points);
dots.geometry.setAttribute('color', new T.BufferAttribute(new Float32Array(PL.length * 432), 3));
// 实际点亮的格子
const CN = 6; for (const p of PL) { p.cell = new T.Mesh(new T.PlaneGeometry(1, 1, CN, CN), new T.MeshBasicMaterial({ color: p.color, transparent: true, side: T.DoubleSide, depthWrite: false })); p.cell.frustumCulled = false; scene.add(p.cell); p.arrow = new T.Mesh(new T.ConeGeometry(.13, .4, 12), new T.MeshBasicMaterial()); scene.add(p.arrow); }
// 相位连线
const aspLines = dyn(300, new T.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false }), T.LineSegments); aspLines.geometry.setAttribute('color', new T.BufferAttribute(new Float32Array(900), 3));
// 所选行星前后一段时间的轨迹：里侧是过去，外侧是将来
const TN = 160, trail = dyn((TN + 1) * 2, new T.MeshBasicMaterial({ vertexColors: true, transparent: true, side: T.DoubleSide, depthWrite: false }), T.Mesh); trail.geometry.setAttribute('color', new T.BufferAttribute(new Float32Array((TN + 1) * 6), 3)); { const ix = []; for (let k = 0; k < TN; k++) ix.push(k * 2, k * 2 + 1, k * 2 + 2, k * 2 + 1, k * 2 + 3, k * 2 + 2); trail.geometry.setIndex(ix); }
const UP = new T.Vector3(0, 1, 0), BGC = new T.Color('#0e333c'), HOT = new T.Color(FIRE), PALE = new T.Color('#f3ecdc'), TC = new T.Color();

const lab = (cls, text, color) => { const e = document.createElement('span'); e.className = cls; e.textContent = text; if (color) e.style.color = color; labels.append(e); return e; };
const LS = SIGNS.map((s, i) => lab('s', s[0], EL[i % 4])), LH = HOUSES.map((_, i) => lab('h', i + 1 + '宫')), LP = PL.map(p => lab('p', p.name, p.color)), LX = [lab('x', '上升'), lab('x', '中天'), lab('x', '地球')];
let VW = 1, VH = 1;
function label(e, v, op, dx = 0, dy = 0) {
  V.copy(v).project(cam);
  if (op < .03 || V.z > 1) { e.style.opacity = 0; return; }
  const w = e._w ||= {}, x = (V.x + 1) / 2 * VW + dx, y = (1 - V.y) / 2 * VH + dy;
  const dist = cam.position.distanceTo(v), base = cam.position.length(), f = Math.max(.3, Math.min(1, 1.05 - (dist - base) / 14));
  e.style.opacity = (op * f).toFixed(2); e.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px) translate(${dx ? '0' : '-50%'},-50%)`;
}

/* ---------- 相机 ---------- */
const VIEW = { disc: [0, 1.08, 35], sphere: [.5, .3, 31], torus: [.35, .72, 34], sky: [0, 0, 0] }, SK = { z: 1, x: 0, y: 0, hit: [] };
let C = { yaw: 0, pitch: 1, dist: 31 }, G = null;
// 三维视图里把所选行星转到侧前方，这样宫位小圈能看成一个圆
const face = v => { if (v === 'disc') return Math.round(C.yaw / TAU) * TAU; const y = (cur().L + (v === 'torus' ? 148 : 125)) * D; return y + Math.round((C.yaw - y) / TAU) * TAU; };
function view(v, jump) { S.v = v; const sky = v === 'sky'; if (!sky) { G = { yaw: face(v), pitch: VIEW[v][1], dist: VIEW[v][2] }; if (jump) { Object.assign(C, G); G = null; for (const k in W) W[k] = +(k === v); } }
  else { G = null; SK.z = 1; SK.x = SK.y = 0; if (W.disc + W.sphere + W.torus < .5) W.torus = 1; }
  $('sky').hidden = $('under').hidden = !sky; labels.hidden = sky; if (R) R.domElement.style.visibility = sky ? 'hidden' : '';
  document.body.dataset.v = v; document.querySelectorAll('#tabs button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v)); $('cap').textContent = CAPS[v]; save(); }
const zoom = k => { if (S.v === 'sky') { SK.z = Math.max(1, Math.min(6, SK.z / k)); if (SK.z === 1) SK.x = SK.y = 0; return; } G = null; C.dist = Math.max(12, Math.min(60, C.dist * k)); };
const pts = new Map(); let moved = 0, pinch = 0;
stage.addEventListener('pointerdown', e => { if (e.target.closest('button')) return; pts.set(e.pointerId, [e.clientX, e.clientY]); moved = 0; pinch = 0; stage.setPointerCapture(e.pointerId); });
stage.addEventListener('pointermove', e => { const p = pts.get(e.pointerId); if (!p) return; const dx = e.clientX - p[0], dy = e.clientY - p[1]; pts.set(e.pointerId, [e.clientX, e.clientY]); moved += Math.abs(dx) + Math.abs(dy);
  if (pts.size === 2) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); if (pinch) zoom(pinch / d); pinch = d; return; }
  if (moved < 4) return; if (S.v === 'sky') { if (SK.z > 1) { SK.x += dx; SK.y += dy; } return; } G = null; C.yaw -= dx * .007; C.pitch = Math.max(-1.55, Math.min(1.55, C.pitch + dy * .007)); });
const up = e => { if (pts.delete(e.pointerId) && moved < 5 && e.type === 'pointerup') pick(e); pinch = 0; };
stage.addEventListener('pointerup', up); stage.addEventListener('pointercancel', up);
stage.addEventListener('wheel', e => { if (e.ctrlKey || e.metaKey) { e.preventDefault(); zoom(Math.exp(e.deltaY * .01)); } }, { passive: false });
function pick(e) { const b = stage.getBoundingClientRect(), x = e.clientX - b.left, y = e.clientY - b.top; let best = null, bd = 34;
  if (S.v === 'sky') { for (const [id, a, c] of SK.hit) { const d = Math.hypot(a - x, c - y); if (d < bd) { bd = d; best = id; } } if (best) select(best); return; }
  for (const p of PL) if (p.k > .5) { V.copy(p.mesh.position).project(cam); const d = Math.hypot((V.x + 1) / 2 * VW - x, (1 - V.y) / 2 * VH - y); if (d < bd) { bd = d; best = p; } } if (best) select(best.id); }
function select(id) { S.sel = id; mySign = null; myKey = ''; setTimeout(drawMotion); save(); panel(true); if (S.v === 'torus') G = { yaw: face(S.v), pitch: C.pitch, dist: C.dist }; }

/* ---------- 天文状态 ---------- */
let H = null, ready = false, anchor = 0;
const shown = p => (!p.m || S.ast) && p.L !== null;
let NOW = 0, AS = [];
const gap = (a, b) => 180 - Math.abs(Sky.mod(a - b) - 180);
function aspects() { AS = []; const v = PL.filter(shown);
  v.forEach((a, i) => v.slice(i + 1).forEach(b => { const g = gap(a.L, b.L); for (const k of ASP) { const o = Math.abs(g - k[0]); if (o <= k[1]) AS.push({ a, b, k, o, near: Math.abs(gap(a.L + a.v / 24, b.L + b.v / 24) - k[0]) < o }); } })); AS.sort((x, y) => x.o - y.o); }
function compute() {
  const { lat, lon } = place();
  const day = S.play && +S.speed >= 30, t = day ? anchor + Math.round((S.t - anchor) / 864e5) * 864e5 : S.t; // 高速时只取每天同一时刻
  const d = new Date(t), d2 = new Date(t + 36e5 * 6); H = Sky.houses(d, lat, lon, S.sys);
  for (const p of PL) { if (p.m && (!S.ast || !ready)) continue; p.L = Sky.longitude(p.id, d); if (p.L === null) continue; p.h = Sky.houseAngle(p.L, H.cusps); p.v = (Sky.mod(Sky.longitude(p.id, d2) - p.L + 180) - 180) * 4; p.rx = p.id !== 'Sun' && p.id !== 'Moon' && p.v < 0; }
  NOW = t; aspects();
  if (!shown(cur())) S.sel = 'Sun';
}
const cur = () => PL.find(p => p.id === S.sel) || PL[3];
const deg = L => { const m = Math.floor(L % 30 * 60 + 1e-6); return `${Math.floor(m / 60)}°${String(m % 60).padStart(2, '0')}′`; };
const esc = t => String(t).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`), sgn = (x, n = 1) => (x < 0 ? '−' : '') + Math.abs(x).toFixed(n);
const DIR = ['北', '东北', '东', '东南', '南', '西南', '西', '西北'], CON = { Ari: '白羊', Tau: '金牛', Gem: '双子', Cnc: '巨蟹', Leo: '狮子', Vir: '处女', Lib: '天秤', Sco: '天蝎', Oph: '蛇夫', Sgr: '人马', Cap: '摩羯', Aqr: '宝瓶', Psc: '双鱼', Cet: '鲸鱼', Ori: '猎户' };
function look(date) { // 每个天体的地平坐标、赤道坐标、黄纬、距离
  const A = Astronomy, t = A.MakeTime(date), { lat, lon } = place(), ob = new A.Observer(lat, lon, 0), M = A.Rotation_EQJ_HOR(t, ob).rot, ov = A.ObserverVector(t, ob, false), o = {};
  for (const p of PL) { if (!shown(p)) continue; const g = Sky.vector(p.id, date); if (!g) continue; const w = [g.x - ov.x, g.y - ov.y, g.z - ov.z], n = Math.hypot(...w), h = mul(M, w.map(c => c / n)), r = Math.hypot(g.x, g.y, g.z), ra = Sky.mod(Math.atan2(g.y, g.x) / D), de = Math.asin(g.z / r) / D, c = A.Constellation(ra / 15, de);
    o[p.id] = { alt: Math.asin(h[2]) / D, az: Sky.mod(Math.atan2(-h[1], h[0]) / D), ra, de, b: A.Ecliptic(g).elat, r, con: STARS?.zh[c.symbol] || CON[c.symbol] || c.name }; }
  return o;
}
const PH = ['新月', '蛾眉月', '上弦月', '盈凸月', '满月', '亏凸月', '下弦月', '残月'];
function facts(date, o) { // 太阳、月亮和当天日出日落
  const A = Astronomy, { lat, lon } = place(), ob = new A.Observer(lat, lon, 0), ph = A.MoonPhase(date), day0 = fromLocal(toLocal(+date).slice(0, 10) + 'T00:00');
  const ev = (b, d) => { const e = A.SearchRiseSet(b, ob, d, new Date(day0), 1); return e ? toLocal(+e.date).slice(11) : '无'; }, a = o.Sun.alt;
  return [['天色', a > 0 ? '白天' : a > -6 ? '民用曙暮光' : a > -12 ? '航海曙暮光' : a > -18 ? '天文曙暮光' : '黑夜', `太阳高度 ${sgn(a)}°`], ['月相', PH[Math.round(ph / 45) % 8], `照亮 ${Math.round(A.Illumination('Moon', date).phase_fraction * 100)}%`], ['日出日落', `${ev('Sun', 1)}，${ev('Sun', -1)}`, '当地时间'], ['月出月落', `${ev('Moon', 1)}，${ev('Moon', -1)}`, '当地时间']];
}
let lastT = 0, dayKey = '', dayFacts = [], O = {};
const zone = () => { const h = offset(S.t) / 36e5, m = Math.round(Math.abs(h) * 60); return `UTC${h < 0 ? '−' : '+'}${Math.floor(m / 60)}${m % 60 ? ':' + String(m % 60).padStart(2, '0') : ''}`; };
function panel(force) {
  const n = performance.now(); if (!force && n - lastT < 200) return; lastT = n;
  const date = new Date(NOW), vis = PL.filter(shown), p = cur(); O = look(date); const w = O[p.id]; if (!w) return;
  $('sum').innerHTML = `<b>${toLocal(S.t).replace('T', ' ')}</b><span>${esc(S.place.n)}，${zone()}</span>`;
  const s = Math.floor(p.L / 30), h = Math.floor(p.h / 30);
  $('pick').innerHTML = `<h2>${p.name}${p.rx ? '<mark>逆行</mark>' : ''}</h2><dl><dt>星盘位置</dt><dd>${SIGNS[s][0]} ${deg(p.L)}，第${NUM[h]}宫</dd><dt>真实星座</dt><dd>${esc(w.con)}${w.con.endsWith('座') ? '' : '座'}</dd><dt>天上方位</dt><dd>${w.alt < 0 ? '地平线下' : DIR[Math.round(w.az / 45) % 8] + '方天空'}，高度 ${sgn(w.alt)}°，方位 ${w.az.toFixed(1)}°</dd><dt>视运动</dt><dd>每天 ${sgn(p.v, 2)}°</dd><dt>离地球</dt><dd>${p.id === 'Moon' ? Math.round(w.r * 149597870.7).toLocaleString('zh-CN') + ' 公里' : w.r.toFixed(3) + ' 天文单位'}</dd><dt>环面坐标</dt><dd>φ ${p.L.toFixed(1)}°，θ ${p.h.toFixed(1)}°，第 ${vis.indexOf(p) + 1} 层</dd></dl>`;
  const k = Math.floor(NOW / 6e5) + JSON.stringify(S.place); if (k !== dayKey && (!S.play || force)) { dayKey = k; dayFacts = facts(date, O); }
  $('facts').innerHTML = dayFacts.map(f => `<div><span>${f[0]}</span><b>${f[1]}</b><span>${f[2]}</span></div>`).join('');
  $('axes').textContent = `上升点 ${SIGNS[Math.floor(H.asc / 30)][0]} ${deg(H.asc)}，中天 ${SIGNS[Math.floor(H.mc / 30)][0]} ${deg(H.mc)}${H.used !== S.sys ? '。这个纬度已自动改用等宫制' : ''}`;
  if (!document.activeElement?.closest?.('#rows') || force) $('rows').innerHTML = vis.map(q => { const x = O[q.id]; return x ? `<tr data-p="${q.id}"${q === p ? ' class="on"' : ''}><th><button data-p="${q.id}"><i style="background:${q.color}"></i>${q.name}</button></th><td>${SIGNS[Math.floor(q.L / 30)][0]} ${deg(q.L)}</td><td>${Math.floor(q.h / 30) + 1}</td><td${q.rx ? ' class="rx"' : ''}>${sgn(q.v, 2)}°</td><td>${sgn(x.b)}°</td><td>${sgn(x.alt)}°</td><td>${x.az.toFixed(1)}°</td><td>${esc(x.con)}</td></tr>` : ''; }).join('');
  $('asps').innerHTML = AS.map(x => `<li${x.a === p || x.b === p ? ' class="on"' : ''}><i style="background:${x.k[3]}"></i><span>${x.a.name}与${x.b.name}</span><b>${x.k[2]} ${x.k[0]}°</b><em>差 ${x.o.toFixed(1)}°，${x.near ? '趋近' : '远离'}</em></li>`).join('') || '<li>此刻没有落在容许度内的夹角</li>';
  order(vis); myth(); motion();
}

/* ---------- 主次：只讲结构，不作解读 ---------- */
const RULE = { modern: ['Mars', 'Venus', 'Mercury', 'Moon', 'Sun', 'Mercury', 'Venus', 'Pluto', 'Jupiter', 'Saturn', 'Uranus', 'Neptune'], classic: ['Mars', 'Venus', 'Mercury', 'Moon', 'Sun', 'Mercury', 'Venus', 'Mars', 'Jupiter', 'Saturn', 'Saturn', 'Jupiter'] };
const get = id => PL.find(p => p.id === id), so = p => Math.floor(p.L / 30), ho = p => Math.floor(p.h / 30), ruler = s => get(RULE[S.rule][s]);
const tag = p => `<button class="pl" data-p="${p.id}"><i style="background:${p.color}"></i>${p.name}</button>`, at2 = p => `${SIGNS[so(p)][0]} ${deg(p.L)}，第${NUM[ho(p)]}宫${p.rx ? '，逆行' : ''}`;
let ordKey = '';
function order(vis) {
  const sun = get('Sun'), moon = get('Moon'), as = Math.floor(H.asc / 30), lord = ruler(as), key = [S.rule, S.sys, S.ast, Math.floor(NOW / 6e4), JSON.stringify(S.place)].join(); if (key === ordKey) return; ordKey = key;
  const row = (a, b) => `<div class="ln"><span>${a}</span><b>${b}</b></div>`, rul = (n, p) => { const q = p === sun ? ruler(so(sun)) : ruler(so(moon)); return row(`${n}在${SIGNS[so(p)][0]}，守护星是`, `${tag(q)} ${q === p ? '就在自己守护的星座' : at2(q)}`); };
  // 靠近四轴
  const ax = [['上升', H.asc], ['下降', H.asc + 180], ['中天', H.mc], ['天底', H.mc + 180]], near = []; for (const p of vis) for (const [n, L] of ax) { const g = gap(p.L, L); if (g <= 8) near.push([g, p, n]); } near.sort((a, b) => a[0] - b[0]);
  const main = vis.filter(p => !p.m), group = (f, name) => { const m = {}; main.forEach(p => (m[f(p)] ||= []).push(p)); return Object.entries(m).filter(x => x[1].length > 2).map(([k, v]) => row(`${name(+k)}聚集 ${v.length} 颗`, v.map(tag).join(' '))).join(''); };
  // 守护链：一直追到终点或循环
  const chain = p => { const c = [p]; for (;;) { const n = ruler(so(c.at(-1))); if (n === c.at(-1)) return [c, `停在${n.name}，它在自己守护的星座`]; if (c.includes(n)) { const l = c.slice(c.indexOf(n)); return [c, l.length === 2 ? `${l[0].name}与${l[1].name}互相守护（互容）` : `${l.map(x => x.name).join('、')}形成循环`]; } c.push(n); } };
  const [c, end] = chain(sun), key3 = [sun, moon, lord], tight = AS.filter(x => key3.includes(x.a) || key3.includes(x.b)).slice(0, 4);
  $('steps').innerHTML = [
    ['先看三个基点', '太阳约一个月换一个星座，月亮约两天半，上升点平均约两小时。变得越快，越能区分同一天的不同时刻。', row(tag(sun), at2(sun)) + row(tag(moon), at2(moon)) + row('上升点', `${SIGNS[as][0]} ${deg(H.asc)}`)],
    ['再看它们的守护星', '每个星座对应一颗守护星。顺着它找到落在哪一宫，基点就和星盘的另一处连上了。上升星座的守护星又叫命主星。', row(`上升在${SIGNS[as][0]}，命主星是`, `${tag(lord)} ${at2(lord)}`) + rul('太阳', sun) + rul('月亮', moon)],
    ['找出位置突出的行星', '距离上升、下降、中天、天底四个轴点 8° 以内，或三颗以上聚在同一星座、同一宫。', (near.map(([g, p, n]) => row(`靠近${n}`, `${tag(p)} 差 ${g.toFixed(1)}°`)).join('') + group(so, k => SIGNS[k][0] + '座') + group(ho, k => `第${NUM[k]}宫`)) || row('这一刻', '没有特别突出的位置')],
    ['看与主线相连的夹角', '只取涉及太阳、月亮和命主星的，误差越小越靠前。', tight.map(x => row(`${x.k[2]} ${x.k[0]}°，差 ${x.o.toFixed(1)}°`, `${tag(x.a)} ${tag(x.b)}`)).join('') || row('这一刻', '主线行星没有落在容许度内的夹角')],
    ['顺着守护链走到底', '从太阳出发，一颗接一颗找守护星，看最后停在哪里。', `<div class="ch">${c.map(p => `${tag(p)}<span>在${SIGNS[so(p)][0]}</span>`).join('<em>→</em>')}</div>${row('终点', end)}`],
    ['最后看慢行星', '天王星约 7 年、海王星约 14 年、冥王星 12 到 31 年才换一个星座。同一代人星座相同，差别主要在宫位。', ['Uranus', 'Neptune', 'Pluto'].map(i => row(tag(get(i)), at2(get(i)))).join('')]
  ].map(([t, w, b], i) => `<li><h3>${t}</h3><p>${w}</p>${b}</li>`).join('');
}
let mySign = null, myKey = '';
function myth() { const p = cur(), s = mySign ?? so(p), key = p.id + s + mySign; if (key === myKey) return; myKey = key; const a = MYTH.planet[p.id], b = MYTH.sign[s];
  $('mp').innerHTML = `<span>${p.name}</span><h3>${a[0]}</h3><p>${a[1]}</p>`; $('ms').innerHTML = `<span>${SIGNS[s][0]}座${mySign === null ? `，${p.name}此刻所在` : ''}</span><h3>${b[0]}</h3><p>${b[1]}</p>`;
  $('mps').innerHTML = PL.map(q => shown(q) ? `<button data-p="${q.id}" aria-pressed="${q === p}">${q.name}</button>` : '').join(''); $('mss').innerHTML = SIGNS.map((x, i) => `<button data-s="${i}" aria-pressed="${i === s}">${x[0]}</button>`).join(''); }

/* ---------- 前后一年的运动：顺行、逆行 ---------- */
const HALF = 366, STEP = 3, MN = HALF * 2 / STEP; let SR = { t: 0, d: {}, key: '' }, job = 0;
function series(force) { const t = NOW, key = S.ast && ready ? 'a' : 'b'; if (!force && key === SR.key && Math.abs(t - SR.t) < (S.play ? 200 : 1) * 864e5) return;
  const id = ++job, d = {}, q = PL.filter(p => p.id !== 'Moon' && shown(p) && (!p.m || ready)); SR.key = key; SR.t = t;
  (function next() { if (id !== job) return; const p = q.shift(); if (!p) { SR.d = d; SR.at = t; drawMotion(); return; }
    const a = []; for (let i = 0; i <= MN; i++) { const L = Sky.longitude(p.id, new Date(t + (i * STEP - HALF) * 864e5)); if (L === null) break; a.push(i ? a[i - 1] + Sky.mod(L - a[i - 1] + 180) - 180 : L); } if (a.length > MN) d[p.id] = a; setTimeout(next); })(); }
let mt = 0; function motion() { clearTimeout(mt); if (S.play) { if (Math.abs(NOW - SR.t) > 200 * 864e5 || !SR.at) series(); } else mt = setTimeout(series, 200); marker(); }
const runs = a => { const o = []; for (let i = 0; i < a.length - 1; i++) if (a[i + 1] < a[i]) { if (o.length && o.at(-1)[1] === i) o.at(-1)[1] = i + 1; else o.push([i, i + 1]); } return o; };
const ymd = i => toLocal(SR.at + (i * STEP - HALF) * 864e5).slice(0, 10);
function drawMotion() { if (!SR.at) return; const vis = PL.filter(p => SR.d[p.id] && p.id !== 'Sun');
  $('retro').innerHTML = vis.map(p => `<button data-p="${p.id}" aria-pressed="${p.id === S.sel}"><span>${p.name}</span><u>${runs(SR.d[p.id]).map(([a, b]) => `<s style="left:${a / MN * 100}%;width:${(b - a) / MN * 100}%" title="${p.name}逆行 ${ymd(a)} 至 ${ymd(b)}"></s>`).join('')}</u></button>`).join('');
  $('ax0').textContent = ymd(0).slice(0, 7); $('ax1').textContent = ymd(MN).slice(0, 7); curve(); marker(); }
function curve() { const p = cur(), a = SR.d[p.id], el = $('curve'); if (!a) { el.innerHTML = ''; $('ct').textContent = p.id === 'Moon' ? '月亮从不逆行，约 27 天走完一圈。' : ''; return; }
  const lo = Math.min(...a), hi = Math.max(...a), y = L => 118 - (L - lo) / (hi - lo || 1) * 106; let g = ''; for (let s = Math.ceil(lo / 30); s * 30 < hi; s++) g += `<path d="M0 ${y(s * 30)}H400" stroke="#2d5a63"/>`;
  let h = ''; const pt = i => `${(i / MN * 400).toFixed(1)} ${y(a[i]).toFixed(1)}`; for (const [b, c] of runs(a)) h += 'M' + Array.from({ length: c - b + 1 }, (_, k) => pt(b + k)).join('L');
  el.innerHTML = `${g}<path d="M${a.map((_, i) => pt(i)).join('L')}" fill="none" stroke="#f3ecdc" stroke-width="2" vector-effect="non-scaling-stroke"/><path d="${h}" fill="none" stroke="${FIRE}" stroke-width="4" vector-effect="non-scaling-stroke"/>`;
  const now = runs(a).filter(([b, c]) => SR.at && ymd(c) >= toLocal(NOW).slice(0, 10)), n = now[0];
  $('ct').textContent = p.id === 'Sun' ? '太阳从不逆行，一年走完一圈。' : n ? `${p.name}${ymd(n[0]) <= toLocal(NOW).slice(0, 10) ? '正在逆行' : '下一次逆行'}：${n[0] ? ymd(n[0]) : '更早'} 至 ${n[1] < MN ? ymd(n[1]) : '更晚'}（误差约 3 天）` : `${p.name}在这段时间里之后没有逆行。`; }
function marker() { if (SR.at) $('mark').style.setProperty('--x', Math.max(0, Math.min(1, ((NOW - SR.at) / 864e5 + HALF) / HALF / 2))); }
const SPAN = { Sun: 45, Mercury: 50, Venus: 70, Mars: 110 };
function lonAt(a, days) { const x = Math.max(0, Math.min(MN - .001, ((NOW - SR.at) / 864e5 + days + HALF) / STEP)), i = Math.floor(x); return a[i] + (a[i + 1] - a[i]) * (x - i); }

/* ---------- 每帧 ---------- */
// 天文：把 J2000 单位向量转到地平坐标（北、西、天顶）
let STARS = null; const unit = (a, d) => [Math.cos(d * D) * Math.cos(a * D), Math.cos(d * D) * Math.sin(a * D), Math.sin(d * D)];
const mul = (m, v) => [0, 1, 2].map(j => m[0][j] * v[0] + m[1][j] * v[1] + m[2][j] * v[2]);
function drawSky() {
  const A = Astronomy, cv = $('sky'), dpr = Math.min(devicePixelRatio, 2); if (cv.width !== Math.round(VW * dpr) || cv.height !== Math.round(VH * dpr)) { cv.width = VW * dpr; cv.height = VH * dpr; }
  const x = cv.getContext('2d'); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, VW, VH);
  const small = VW < 520, foot = small ? 96 : 66, Q = (Math.min(VW, VH - foot) / 2 - 24) * SK.z, cx = VW / 2 + SK.x, cy = (VH - foot) / 2 + 8 + SK.y, sg = S.under ? -1 : 1;
  const { lat, lon } = place(), t = A.MakeTime(new Date(NOW)), ob = new A.Observer(lat, lon, 0), M = A.Rotation_EQJ_HOR(t, ob).rot, E = A.CombineRotation(A.Rotation_ECT_EQJ(t), A.Rotation_EQJ_HOR(t, ob)).rot;
  const pr = v => { const z = v[2] * sg, k = Q / (1 + Math.max(z, -.6)); return [cx + sg * v[1] * k, cy - v[0] * k, z]; }; // 仰望：北上东左；俯视：北上东右
  const ov = A.ObserverVector(t, ob, false), body = id => { const g = Sky.vector(id, new Date(NOW)); if (!g) return null; const a = [g.x - ov.x, g.y - ov.y, g.z - ov.z], n = Math.hypot(...a); return mul(M, a.map(c => c / n)); };
  const sunAlt = Math.asin(body('Sun')[2]) / D, day = Math.max(0, Math.min(1, (sunAlt + 14) / 20));
  const font = (n, b) => { x.font = `${b ? 700 : 400} ${n}px "Noto Sans SC","PingFang SC","Microsoft YaHei",sans-serif`; };
  const text = (s, a, b, c, al = 'center') => { x.textAlign = al; x.textBaseline = 'middle'; x.lineWidth = 3; x.strokeStyle = 'rgba(4,20,28,.8)'; x.strokeText(s, a, b); x.fillStyle = c; x.fillText(s, a, b); };
  // 文字最后统一放：按优先级排，挤不下的次要名字就不写
  const LB = [], box = [], say = (pri, s, a, b, c, n, bold, must) => LB.push({ pri, s, a, b, c, n, bold, must });
  const hits = q => box.some(o => q[0] < o[2] && q[2] > o[0] && q[1] < o[3] && q[3] > o[1]);
  const flush = () => { LB.sort((a, b) => a.pri - b.pri); for (const l of LB) { font(l.n, l.bold); const w = x.measureText(l.s).width, h = l.n / 2 + 2; let done = 0;
    for (const [dx, dy, al] of [[13, 0, 'left'], [-13, 0, 'right'], [0, -19, 'center'], [0, 19, 'center'], [13, -17, 'left'], [-13, 17, 'right'], [13, 34, 'left'], [-13, -34, 'right']]) { const X = l.a + dx, Y = l.b + dy, l0 = al === 'left' ? X : al === 'right' ? X - w : X - w / 2, q = [l0, Y - h, l0 + w, Y + h]; if (hits(q) || l0 < 4 || l0 + w > VW - 4) continue; box.push(q); text(l.s, X, Y, l.c, al); done = 1; break; }
    if (!done && l.must) text(l.s, l.a + 13, l.b, l.c, 'left'); } };
  x.save(); x.beginPath(); x.arc(cx, cy, Q, 0, TAU); x.fillStyle = TC.set('#04141c').lerp(new T.Color('#1f6480'), S.under ? 0 : day).getStyle(); x.fill(); x.clip();
  const path = l => { x.beginPath(); l.forEach((v, i) => { const p = pr(v); i ? x.lineTo(p[0], p[1]) : x.moveTo(p[0], p[1]); }); };
  x.strokeStyle = 'rgba(243,236,220,.14)'; x.lineWidth = 1; for (const al of [30, 60]) { x.beginPath(); x.arc(cx, cy, Q * Math.cos(al * D) / (1 + Math.sin(al * D)), 0, TAU); x.stroke(); }
  if (STARS) {
    for (const c of STARS.c) { x.strokeStyle = c.z < 0 ? 'rgba(169,192,192,.32)' : EL[c.z % 4]; x.lineWidth = c.z < 0 ? 1 : 1.6; for (const l of c.l) { const q = l.map(v => mul(M, v)); if (q.some(v => v[2] * sg > -.3)) { path(q); x.stroke(); } } }
    for (const s of STARS.s) { const p = pr(mul(M, s.v)); if (p[2] < 0) continue; x.fillStyle = s.b < .1 ? '#cfe2ff' : s.b < .9 ? '#fffaf0' : '#ffd9b0'; x.beginPath(); x.arc(p[0], p[1], Math.max(.5, (5.4 - s.m) * .52) * Math.sqrt(SK.z) * (small ? .75 : 1), 0, TAU); x.fill(); if (s.n && (!small || SK.z > 1.5)) say(5, s.n, p[0], p[1], 'rgba(243,236,220,.8)', 13); }
  }
  // 黄道：按占星的十二星座分色
  for (let s = 0; s < 12; s++) { const seg = Array.from({ length: 11 }, (_, i) => mul(E, unit(s * 30 + i * 3, 0))); if (!seg.some(v => v[2] * sg > -.2)) continue; path(seg); x.strokeStyle = EL[s % 4]; x.globalAlpha = .55; x.lineWidth = 9; x.stroke(); x.globalAlpha = 1; const p = pr(mul(E, unit(s * 30, 0))); x.fillStyle = '#f3ecdc'; x.beginPath(); x.arc(p[0], p[1], 3, 0, TAU); x.fill(); }
  if (STARS) for (const c of STARS.c) { const p = pr(mul(M, c.v)); if (p[2] < .06) continue; if (c.z >= 0) say(3, c.n, p[0], p[1], EL[c.z % 4], 14, 1); else if (c.r < (SK.z > 1.8 ? 4 : small ? 0 : 2)) say(6, c.n, p[0], p[1], 'rgba(169,192,192,.85)', 13); }
  font(13, 1); for (let s = 0; s < 12; s++) { const v = mul(E, unit(s * 30 + 15, 0)), p = pr(v); if (p[2] > .03) { x.fillStyle = EL[s % 4]; const w = 34; x.beginPath(); x.roundRect(p[0] - w / 2, p[1] - 10, w, 20, 6); box.push([p[0] - w / 2, p[1] - 10, p[0] + w / 2, p[1] + 10]); x.fill(); x.fillStyle = '#071e24'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(SIGNS[s][0], p[0], p[1] + 1); } }
  x.restore(); x.strokeStyle = '#f3ecdc'; x.lineWidth = 2; x.beginPath(); x.arc(cx, cy, Q, 0, TAU); x.stroke();
  font(15, 1); for (const [n, a, b] of [['北', 0, -1], ['南', 0, 1], ['东', -sg, 0], ['西', sg, 0]]) text(n, cx + a * (Q + 13), cy + b * (Q + 13), '#f3ecdc');
  for (const [n, L] of [['上升', H.asc], ['下降', H.asc + 180], ['中天', H.mc]]) { const v = mul(E, unit(L, 0)), p = pr(v); if (p[2] < -.02) continue; x.fillStyle = FIRE; x.beginPath(); x.arc(p[0], p[1], 5, 0, TAU); x.fill(); say(2, n, p[0], p[1], FIRE, 14, 1, 1); }
  SK.hit = []; const low = [];
  for (const p of PL) { if (!shown(p)) continue; const v = body(p.id), q = pr(v); if (q[2] < 0) { low.push(p.name); continue; } SK.hit.push([p.id, q[0], q[1]]); const on = p.id === S.sel, r = p.id === 'Sun' || p.id === 'Moon' ? 9 : 6; x.fillStyle = p.color; x.beginPath(); x.arc(q[0], q[1], r, 0, TAU); x.fill(); x.strokeStyle = on ? '#fff' : '#071e24'; x.lineWidth = on ? 3 : 1.5; x.stroke(); box.push([q[0] - r, q[1] - r, q[0] + r, q[1] + r]); say(on ? 0 : 1, p.name + (p.rx ? ' 逆' : ''), q[0], q[1], p.color, on ? 17 : 14, 1, 1); }
  flush();
  const cap = `${S.under ? '脚下那半边天，隔着地球看' : '躺在地上仰望：圆心是头顶，圆周是地平线，北在上、东在左'}。${!S.under && sunAlt > -6 ? '此时天还亮，肉眼看不到这些星。' : ''}彩色带是黄道十二等分，连线是真实星座。${low.length ? (S.under ? '在地平线上：' : '在地平线下：') + low.join('、') + '。' : ''}`; if ($('cap').textContent !== cap) $('cap').textContent = cap;
}
const ease = (a, b, k) => Math.abs(a - b) < 1e-4 ? b : a + (b - a) * k;
function draw(k) {
  if (S.v === 'sky') return drawSky();
  for (const m in W) W[m] = ease(W[m], +(m === S.v), k); const tot = W.disc + W.sphere + W.torus; for (const m in W) W[m] /= tot;
  if (G) { for (const x in G) C[x] = ease(C[x], G[x], k); if (C.yaw === G.yaw && C.pitch === G.pitch && C.dist === G.dist) G = null; }
  let n = 0; for (const p of PL) { p.k = ease(p.k, +shown(p), k); n += p.k; } let c = 0; for (const p of PL) { c += p.k; p.u = (c + .4) / (n + .4); }
  const fit = Math.max(1, 1.12 / cam.aspect), q = Math.cos(C.pitch), dist = C.dist * fit; cam.position.set(Math.sin(C.yaw) * q, Math.sin(C.pitch), Math.cos(C.yaw) * q).multiplyScalar(dist); cam.lookAt(0, S.v === 'disc' ? -.4 : 0, 0); cam.updateMatrixWorld();
  turn = S.fix ? 180 - H.asc : 0;
  const o3 = 1 - W.disc, p = cur(), sg = Math.floor(p.L / 30), hs = Math.floor(p.h / 30), U = 1.04, v = new T.Vector3();
  // 外壳与网格
  shell.forEach((m, s) => { m.visible = o3 > .02; if (!m.visible) return; m.material.opacity = o3 * (s === sg ? .3 : .07) * (S.grid ? .45 : 1); const a = m.geometry.attributes.position, w = NL / 12; for (let j = 0; j <= NH; j++) for (let i = 0; i <= w; i++) { at(s * 30 + i / w * 30, j / NH * 360, U, v); a.setXYZ(j * (w + 1) + i, v.x, v.y, v.z); } a.needsUpdate = true; });
  gridL.forEach((l, s) => { l.visible = o3 > .02; l.material.opacity = .5 * o3; for (let j = 0; j <= NH; j++) put(l, j, at(s * 30, j / NH * 360, U, v)); done(l); });
  gridH.forEach((l, s) => { l.visible = o3 > .02; l.material.opacity = (s === hs || s === (hs + 1) % 12 ? .75 : .2) * o3; l.material.color.set(s === hs || s === (hs + 1) % 12 ? FIRE : '#f3ecdc'); for (let i = 0; i <= 144; i++) put(l, i, at(i * 2.5, s * 30, U, v)); done(l); });
  // 带子从上升点起、到上升点止，避免跨过断口
  const hOf = i => i === 0 ? 0 : i === NB ? 360 : Sky.houseAngle(bL(i), H.cusps), start = H.cusps[0], bL = i => start + i / NB * 360;
  const rp = ribbon.geometry.attributes.position, rc = ribbon.geometry.attributes.color, col = new T.Color(); ribbon.material.opacity = .06 + .24 * o3;
  for (let i = 0; i <= NB; i++) { const L = bL(i), h = hOf(i); col.set(EL[Math.floor(Sky.mod(L) / 30) % 4]); for (let j = 0; j < 2; j++) { at(L, h, j ? U : 0, v); const x = j * (NB + 1) + i; rp.setXYZ(x, v.x, v.y, v.z); rc.setXYZ(x, col.r, col.g, col.b); if (j) put(ribEdge, i, v); } }
  rp.needsUpdate = rc.needsUpdate = true; done(ribEdge); ribEdge.material.opacity = .3 + .5 * o3;
  orbit.forEach((l, x) => { const q = PL[x]; l.visible = q.k > .02; if (!l.visible) return; l.material.opacity = q.k * (q === p ? .95 : .28); for (let i = 0; i <= NB; i++) put(l, i, at(bL(i), hOf(i), q.u, v)); done(l); });
  selL.material.opacity = selH.material.opacity = o3; selL.visible = selH.visible = o3 > .02;
  for (let j = 0; j <= 96; j++) put(selL, j, at(p.L, j * 3.75, p.u, v)); done(selL); for (let i = 0; i <= 144; i++) put(selH, i, at(i * 2.5, p.h, p.u, v)); done(selH);
  put(spoke, 0, at(p.L, p.h, 0, v)); put(spoke, 1, at(p.L, p.h, W.disc > .5 ? 1.18 : U, v)); done(spoke);
  // 平面星盘
  const d = W.disc, y0 = 0; ring.visible = d > .02; cuspLines.visible = axis.visible = d > .02;
  signSec.forEach((g, i) => { g.rotation.y = (i * 30 + turn) * D; g.userData.m.material.opacity = d * (i === sg ? .95 : .4); });
  const P = (L, r, out = v) => { const a = (L + turn) * D; return out.set(r * Math.cos(a), y0, -r * Math.sin(a)); };
  houseSec.forEach((m, i) => { m.visible = d > .02; if (!m.visible) return; m.material.color.set(i === hs ? FIRE : '#f3ecdc'); m.material.opacity = d * (i === hs ? .85 : i % 2 ? .1 : .2); const w = Sky.mod(H.cusps[(i + 1) % 12] - H.cusps[i]); for (let k = 0; k <= HN; k++) { const L = H.cusps[i] + w * k / HN; put(m, k * 2, P(L, 8.45)); put(m, k * 2 + 1, P(L, 9.4)); } done(m); });
  H.cusps.forEach((L, i) => { put(cuspLines, i * 2, P(L, 1.2)); put(cuspLines, i * 2 + 1, P(L, 9.4)); }); done(cuspLines); cuspLines.material.opacity = .3 * d;
  put(axis, 0, P(H.asc, 1.2)); put(axis, 1, P(H.asc, 11.4)); put(axis, 2, P(H.mc, 1.2)); put(axis, 3, P(H.mc, 11.4)); done(axis); axis.material.opacity = d;
  earth.material.opacity = 1 - W.torus; earth.visible = W.torus < .97;
  for (const q of PL) { at(q.L ?? 0, q.h, q.u, q.mesh.position); q.mesh.scale.setScalar(Math.max(.001, q.k * (q === p ? 1.5 : 1))); q.mesh.visible = q.k > .02; }
  // 可能性格子
  dots.visible = S.grid && o3 > .02; dots.material.opacity = o3 * .8;
  if (dots.visible) { let i = 0; const ca = dots.geometry.attributes.color; for (const q of PL) { if (q.k < .3) continue; for (let s = 0; s < 12; s++) { TC.set(EL[s % 4]).lerp(BGC, q === p ? 0 : .55); for (let h = 0; h < 12; h++) { put(dots, i, at(s * 30 + 15, h * 30 + 15, q.u, v)); ca.setXYZ(i++, TC.r, TC.g, TC.b); } } } dots.geometry.setDrawRange(0, i); done(dots); ca.needsUpdate = true; }
  for (const q of PL) { q.cell.visible = S.grid && o3 > .02 && q.k > .3; if (q.cell.visible) { q.cell.material.opacity = o3 * q.k * (q === p ? .85 : .5); const s0 = Math.floor(q.L / 30) * 30, h0 = Math.floor(q.h / 30) * 30; for (let j = 0; j <= CN; j++) for (let i = 0; i <= CN; i++) put(q.cell, j * (CN + 1) + i, at(s0 + 30 * i / CN, h0 + 30 * j / CN, q.u, v)); done(q.cell); }
    q.arrow.visible = q.k > .5; if (q.arrow.visible) { const e = q.rx ? -.5 : .5, L2 = q.L + e; at(L2, q.h + e, q.u, v).sub(q.mesh.position).normalize(); q.arrow.quaternion.setFromUnitVectors(UP, v); q.arrow.position.copy(q.mesh.position).addScaledVector(v, q === p ? .78 : .55); q.arrow.material.color.copy(q.rx ? HOT : PALE); } }
  // 相位线：平面星盘画全部，三维视图只画所选行星的
  { let i = 0; const ca = aspLines.geometry.attributes.color; if (S.asp) for (const x of AS) { const own = x.a === p || x.b === p; if (!own && W.disc < .5) continue; TC.set(x.k[3]).lerp(BGC, own ? 0 : .55); for (const q of [x.a, x.b]) { put(aspLines, i, q.mesh.position); ca.setXYZ(i++, TC.r, TC.g, TC.b); } } aspLines.geometry.setDrawRange(0, i); done(aspLines); ca.needsUpdate = true; }
  const a = SR.at && Math.abs(NOW - SR.at) < 366 * 864e5 && SR.d[p.id]; trail.visible = !!(S.trail && a);
  if (trail.visible) { const w = SPAN[p.id] || 170, ca = trail.geometry.attributes.color; let pv = lonAt(a, -w - 1); trail.material.opacity = .95; for (let i = 0; i <= TN; i++) { const dt = (i / TN * 2 - 1) * w, L = lonAt(a, dt), h = Sky.houseAngle(L, H.cusps); TC.copy(L < pv ? HOT : PALE); pv = L; for (let j = 0; j < 2; j++) { put(trail, i * 2 + j, at(L, h, p.u + dt / w * .18 + (j ? .012 : -.012), v)); ca.setXYZ(i * 2 + j, TC.r, TC.g, TC.b); } } done(trail); ca.needsUpdate = true; }
  if (R) R.render(scene, cam);
  // 文字
  const w2 = d > .5, a3 = Math.abs(2 * d - 1);
  LS.forEach((e, i) => { e.classList.toggle('on', i === sg); e.style.color = w2 && i === sg ? '#071e24' : EL[i % 4]; e.style.textShadow = w2 && i === sg ? 'none' : ''; label(e, w2 ? P(i * 30 + 15, 10.25) : at(i * 30 + 15, W.sphere > .5 ? 180 : 0, W.sphere > .5 ? 1.16 : 1.36, v), a3); });
  LH.forEach((e, i) => { e.classList.toggle('on', i === hs); e.textContent = w2 && !(i === hs) ? i + 1 : i + 1 + '宫'; e.style.color = w2 && i === hs ? '#071e24' : ''; e.style.textShadow = w2 && i === hs ? 'none' : ''; label(e, w2 ? P(H.cusps[i] + Sky.mod(H.cusps[(i + 1) % 12] - H.cusps[i]) / 2, 8.92) : at(p.L, i * 30 + 15, W.sphere > .5 ? 1.12 : 1.2, v), a3); });
  LP.forEach((e, i) => { const q = PL[i]; e.classList.toggle('on', q === p); const nm = q.name + (q.rx ? ' 逆' : ''); if (e.textContent !== nm) e.textContent = nm; label(e, q.mesh.position, q.k, q === p ? 16 : 11); });
  label(LX[0], P(H.asc, 12), d); label(LX[1], P(H.mc, 12), d); label(LX[2], v.set(0, 0, 0), earth.visible ? 1 - W.torus : 0, 0, 18);
}

/* ---------- 出生信息表单 ---------- */
let CT = null, choice = null; const norm = t => t.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f\s'’.-]/g, '').replace(/ß/g, 'ss');
let rn; try { rn = new Intl.DisplayNames(['zh-CN'], { type: 'region' }); } catch (e) {}
const loadCities = () => CT ? Promise.resolve() : fetch('cities.json').then(r => r.json()).then(j => { CT = j.map(c => ({ c, k: [norm(c[0]), ...c[1]] })); }).catch(() => { $('hint').textContent = '城市列表没有载入，请展开下面直接填经纬度。'; });
function find() { const q = norm($('q').value); choice = null; $('hint').textContent = ''; if (!CT || !q) { $('res').innerHTML = ''; return; }
  const a = CT.filter(x => x.k.some(k => k.startsWith(q))), b = a.length < 6 ? CT.filter(x => !a.includes(x) && x.k.some(k => k.includes(q))) : [];
  const r = a.concat(b).slice(0, 6); $('res').innerHTML = r.map(x => `<button type="button" data-i="${CT.indexOf(x)}"><b>${esc(x.c[1][0] || x.c[0])}</b><span>${esc(x.c[1][0] ? x.c[0] + '，' : '')}${esc(rn ? rn.of(x.c[2]) : x.c[2])}</span></button>`).join('') || '<p>没找到。可以填附近较大的城市，或展开下面直接填经纬度。</p>'; }
$('q').oninput = find;
$('res').onclick = e => { const b = e.target.closest('button'); if (!b) return; const c = CT[+b.dataset.i].c; choice = { n: c[1][0] || c[0], lat: c[3], lon: c[4], z: c[5] }; $('q').value = choice.n; $('res').innerHTML = ''; };
function openForm() { play(false); loadCities(); const l = toLocal(S.t); $('day').value = l.slice(0, 10); $('clock').value = l.slice(11); $('q').value = S.place.n; choice = S.place; $('keep').checked = S.keep; $('own').open = !S.place.z; for (const k of ['lat', 'lon', 'off']) $(k).value = S.place.z ? '' : S.place[k]; $('hint').textContent = $('res').textContent = ''; $('wipe').hidden = !S.set; $('back').hidden = !S.set && !first; $('ask').showModal(); }
$('go').onclick = e => { e.preventDefault(); const bad = t => { $('hint').textContent = t; };
  let p = choice; const v = ['lat', 'lon', 'off'].map(k => $(k).value.trim());
  if ($('own').open && v.some(x => x)) { const [a, b, c] = v.map(Number); if (v.some(x => !x) || !(Math.abs(a) <= 89 && Math.abs(b) <= 180 && c >= -12 && c <= 14)) return bad('纬度、经度和 UTC 时差要一起填，并在有效范围内。'); p = { n: `${a}°, ${b}°`, lat: a, lon: b, off: c }; }
  if (!p) return bad('请从列表里点选一个地点。');
  if (!$('day').value || !$('clock').value) return bad('请填日期和时间。');
  const old = S.place; S.place = p; const t = fromLocal(`${$('day').value}T${$('clock').value.slice(0, 5)}`); if (!(t >= LO && t <= HI)) { S.place = old; return bad('目前支持 1930 年到 2050 年。'); }
  S.t = t; S.keep = $('keep').checked; S.set = true; first = false; $('ask').close(); again(); };
$('back').onclick = () => { first = false; $('ask').close(); };
$('wipe').onclick = () => { S.set = false; first = true; S.t = Date.now(); S.place = { n: '柏林', lat: 52.524, lon: 13.411, z: 'Europe/Berlin' }; save(); $('ask').close(); again(); openForm(); $('hint').textContent = '已从这台设备上清除。'; };
$('sum').onclick = openForm;

/* ---------- 控件 ---------- */
const LO = Date.UTC(1930, 0, 1), HI = Date.UTC(2050, 11, 31); let first = !S.set, born = S.t;
const TG = ['ast', 'asp', 'grid', 'trail', 'fix'];
function sync() { $('sys').value = S.sys; $('rule').value = S.rule; $('speed').value = S.speed; for (const k of TG) $(k).checked = S[k]; }
const again = () => { born = S.t; compute(); sync(); panel(true); save(); };
const play = on => { S.play = on; anchor = S.t; $('play').textContent = on ? '暂停' : '让时间流动'; };
$('play').onclick = () => play(!S.play);
$('reset').onclick = () => { play(false); S.t = born; compute(); panel(true); };
$('speed').onchange = e => { S.speed = e.target.value; anchor = S.t; save(); };
$('rule').onchange = e => { S.rule = e.target.value; panel(true); save(); };
$('sys').onchange = e => { S.sys = e.target.value; compute(); panel(true); save(); };
for (const k of TG) $(k).onchange = e => { S[k] = e.target.checked; compute(); panel(true); save(); };
const under = () => { $('under').textContent = S.under ? '看地平线上' : '看地平线下'; }; $('under').onclick = () => { S.under = !S.under; under(); save(); };
document.addEventListener('click', e => { const b = e.target.closest('#rows [data-p],#retro [data-p],#steps [data-p],#mps [data-p]'); if (b) return select(b.dataset.p); const c = e.target.closest('#mss [data-s]'); if (c) { mySign = +c.dataset.s; myth(); } });
$('zin').onclick = () => zoom(.85); $('zout').onclick = () => zoom(1.18);
$('copy').onclick = async () => { const vis = PL.filter(q => O[q.id]), txt = [['天体', '黄经', '黄纬', '宫位', '每日运动', '赤经J2000', '赤纬J2000', '高度', '方位', '距离AU'], ...vis.map(q => { const x = O[q.id]; return [q.name, q.L.toFixed(4), x.b.toFixed(4), Math.floor(q.h / 30) + 1, q.v.toFixed(4), x.ra.toFixed(4), x.de.toFixed(4), x.alt.toFixed(2), x.az.toFixed(2), x.r.toFixed(5)]; })].map(r => r.join('\t')).join('\n'); try { await navigator.clipboard.writeText(txt); $('copy').textContent = '已复制'; } catch (e) { $('copy').textContent = '浏览器不允许复制'; } setTimeout(() => { $('copy').textContent = '复制数据表'; }, 1800); };
const go = v => { if (v === 'data' || v === 'main') return $(v === 'data' ? 'more' : 'order').scrollIntoView({ behavior: slow ? 'auto' : 'smooth' }); if (location.hash !== '#' + v) history.replaceState(null, '', '#' + v); view(v, slow); if (matchMedia('(max-width:860px)').matches) $('top').scrollIntoView({ behavior: slow ? 'auto' : 'smooth' }); };
// 手机上滚到哪一段，底部就亮哪一个
const where = new IntersectionObserver(es => { if (!matchMedia('(max-width:860px)').matches) return; for (const e of es) if (e.isIntersecting) { const v = e.target.id === 'order' || e.target.id === 'myth' ? 'main' : e.target.id === 'more' ? 'data' : S.v; document.querySelectorAll('#tabs button').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === v)); } }, { rootMargin: '-45% 0px -50% 0px' });
document.querySelectorAll('main,#order,#myth,#more').forEach(e => where.observe(e));
$('tabs').onclick = e => { const b = e.target.closest('button'); if (b) go(b.dataset.v); };

/* ---------- 启动 ---------- */
const size = () => { VW = stage.clientWidth; VH = stage.clientHeight; cam.aspect = VW / VH; cam.setViewOffset(VW, VH, 0, 26, VW, VH); if (R) R.setSize(VW, VH); };
const sizeWatch = new ResizeObserver(size); sizeWatch.observe(stage);
let last = 0, on = true; const seen = new IntersectionObserver(x => { on = x[0].isIntersecting; last = 0; }); seen.observe(stage);
function frame(n) {
  requestAnimationFrame(frame); if (!on && !S.play) return;
  const dt = last ? Math.min(.1, (n - last) / 1000) : 0; last = n;
  if (S.play) { S.t += dt * S.speed * 864e5; if (S.t > HI) { S.t = HI; play(false); } compute(); panel(); }
  draw(slow ? 1 : 1 - Math.exp(-dt * 5));
}
{ const h = location.hash.slice(1); if (['sky', 'disc', 'torus'].includes(h)) S.v = h; if (!VIEW[S.v]) S.v = 'sky'; if (!(S.t >= LO && S.t <= HI)) S.t = Date.now(); }
anchor = S.t; size(); compute(); sync(); under(); view(S.v, true); panel(true); $('wait').remove(); requestAnimationFrame(frame);
if (first) openForm();
fetch('sky.json').then(r => r.json()).then(j => { STARS = { zh: Object.fromEntries(j.filter(x => x[0] === 'c').map(x => [x[7], x[1].replace(/座$/, '')])), s: j.filter(x => x[0] === 's').map(x => ({ v: unit(x[1], x[2]), m: x[3], b: x[4], n: x[5] })), c: j.filter(x => x[0] === 'c').map(x => ({ n: x[1], z: x[2], r: x[3], v: unit(x[4], x[5]), l: x[6].map(l => l.map(p => unit(...p))) })) }; panel(true); }).catch(() => {});
fetch('asteroids.json').then(r => r.json()).then(t => { Sky.load(t); ready = true; compute(); panel(true); }).catch(() => { $('ast').disabled = true; });
// 离线可用：只在自己的网站上注册
if ('serviceWorker' in navigator && document.querySelector('link[rel=manifest]')) navigator.serviceWorker.register('sw.js').catch(() => {});
}
