// 天文计算：行星黄经、上升点、宫头。行星用 astronomy-engine，小行星用 asteroids.json 插值。
const Sky = (() => {
  const A = globalThis.Astronomy, D = Math.PI / 180;
  const mod = (x, m = 360) => ((x % m) + m) % m;
  const sin = x => Math.sin(x * D), cos = x => Math.cos(x * D), tan = x => Math.tan(x * D);
  const atan2 = (y, x) => mod(Math.atan2(y, x) / D);
  const asin = x => Math.asin(Math.max(-1, Math.min(1, x))) / D;
  const MINOR = { Vesta: 0, Juno: 1, Ceres: 2, Pallas: 3, Chiron: 4 }; // asteroids.json 每行的列顺序
  const T0 = 2425916.5, STEP = 40; // 第一行的儒略日、行距（天）
  let table = null;

  function minorHelio(k, jd) {
    const x = (jd - T0) / STEP, i = Math.floor(x) - 1, f = x - i;
    if (!table || i < 0 || i + 3 >= table.length) return null;
    const out = [0, 0, 0];
    for (let a = 0; a < 4; a++) { // 四点拉格朗日插值
      let w = 1;
      for (let b = 0; b < 4; b++) if (b !== a) w *= (f - b) / (a - b);
      for (let c = 0; c < 3; c++) out[c] += w * table[i + a][k * 3 + c] / 1e5;
    }
    return out;
  }
  // 地心矢量（J2000 赤道坐标，天文单位）
  function vector(body, date) {
    const t = A.MakeTime(date);
    if (!(body in MINOR)) return A.GeoVector(body, t, true);
    const p = minorHelio(MINOR[body], t.tt + 2451545);
    if (!p) return null;
    const e = A.HelioVector('Earth', t);
    return new A.Vector(p[0] - e.x, p[1] - e.y, p[2] - e.z, t);
  }
  const longitude = (body, date) => { const v = vector(body, date); return v && A.Ecliptic(v).elon; };
  // 返回 {asc, mc, cusps[12], used}
  function houses(date, lat, lon, system) {
    const t = A.MakeTime(date), eps = A.e_tilt(t).tobl, ramc = mod(A.SiderealTime(date) * 15 + lon);
    const mc = atan2(sin(ramc), cos(ramc) * cos(eps));
    let asc = atan2(cos(ramc), -(sin(ramc) * cos(eps) + tan(lat) * sin(eps)));
    if (mod(asc - mc) > 180) asc = mod(asc + 180);
    let used = system, cusps;
    if (system === 'placidus' && Math.abs(lat) > 65) used = 'equal'; // 极圈附近普拉西度宫位无定义
    if (used === 'placidus') {
      const cusp = (off, k, f) => {
        let L = mod(ramc + off);
        for (let n = 0; n < 40; n++) {
          const ad = asin(tan(lat) * tan(asin(sin(eps) * sin(L)))), ra = ramc + off + (k + 0) * f * ad;
          L = atan2(sin(ra), cos(ra) * cos(eps));
        }
        return L;
      };
      const c11 = cusp(30, 1, 1 / 3), c12 = cusp(60, 1, 2 / 3), c2 = cusp(120, 1, 2 / 3), c3 = cusp(150, 1, 1 / 3);
      cusps = [asc, c2, c3, mod(mc + 180), mod(c11 + 180), mod(c12 + 180), mod(asc + 180), mod(c2 + 180), mod(c3 + 180), mc, c11, c12];
    } else {
      const s = used === 'whole' ? Math.floor(asc / 30) * 30 : asc;
      cusps = Array.from({ length: 12 }, (_, i) => mod(s + i * 30));
    }
    return { asc, mc, cusps, used };
  }
  // 黄经 -> 宫位角（每宫 30°，宫内线性）
  function houseAngle(L, cusps) {
    for (let i = 0; i < 12; i++) {
      const w = mod(cusps[(i + 1) % 12] - cusps[i]), d = mod(L - cusps[i]);
      if (d < w) return i * 30 + d / w * 30;
    }
    return 0;
  }
  return { mod, vector, longitude, houses, houseAngle, load: t => { table = t; }, MINOR };
})();
if (typeof module !== 'undefined') module.exports = Sky;
