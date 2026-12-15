/* БиоЛаб — мини-движок WebGL для 3D-моделей (без внешних зависимостей) */
(function (global) {
  'use strict';
  var PI = Math.PI;

  /* ---------- векторы ---------- */
  function norm3(v) { var l = Math.hypot(v[0], v[1], v[2]) || 1; return [v[0] / l, v[1] / l, v[2] / l]; }
  function cross3(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
  function sub3(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
  function dot3(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }

  /* ---------- матрицы (column-major) ---------- */
  function m4Perspective(fovy, aspect, near, far) {
    var f = 1 / Math.tan(fovy / 2), o = new Float32Array(16);
    o[0] = f / aspect; o[5] = f; o[10] = (far + near) / (near - far); o[11] = -1;
    o[14] = 2 * far * near / (near - far);
    return o;
  }
  function m4LookAt(eye, target, up) {
    var z = norm3(sub3(eye, target)), x = norm3(cross3(up, z)), y = cross3(z, x);
    return new Float32Array([
      x[0], y[0], z[0], 0,
      x[1], y[1], z[1], 0,
      x[2], y[2], z[2], 0,
      -dot3(x, eye), -dot3(y, eye), -dot3(z, eye), 1
    ]);
  }
  function m4Mul(a, b) {
    var o = new Float32Array(16);
    for (var c = 0; c < 4; c++) {
      var b0 = b[c * 4], b1 = b[c * 4 + 1], b2 = b[c * 4 + 2], b3 = b[c * 4 + 3];
      for (var r = 0; r < 4; r++) {
        o[c * 4 + r] = a[r] * b0 + a[4 + r] * b1 + a[8 + r] * b2 + a[12 + r] * b3;
      }
    }
    return o;
  }
  function m4Compose(pos, rot, scale) {
    var cx = Math.cos(rot[0] || 0), sx = Math.sin(rot[0] || 0);
    var cy = Math.cos(rot[1] || 0), sy = Math.sin(rot[1] || 0);
    var cz = Math.cos(rot[2] || 0), sz = Math.sin(rot[2] || 0);
    var r00 = cy * cz, r01 = -cy * sz, r02 = sy;
    var r10 = cx * sz + sx * sy * cz, r11 = cx * cz - sx * sy * sz, r12 = -sx * cy;
    var r20 = sx * sz - cx * sy * cz, r21 = sx * cz + cx * sy * sz, r22 = cx * cy;
    var sX = scale[0], sY = scale[1], sZ = scale[2];
    return new Float32Array([
      r00 * sX, r10 * sX, r20 * sX, 0,
      r01 * sY, r11 * sY, r21 * sY, 0,
      r02 * sZ, r12 * sZ, r22 * sZ, 0,
      pos[0], pos[1], pos[2], 1
    ]);
  }
  function normalMat3(m) {
    var a = m[0], b = m[4], c = m[8], d = m[1], e = m[5], f = m[9], g = m[2], h = m[6], i = m[10];
    var det = a * (e * i - f * h) - b * (d * i - f * g) + c * (d * h - e * g) || 1e-8;
    var b00 = (e * i - f * h) / det, b01 = (c * h - b * i) / det, b02 = (b * f - c * e) / det;
    var b10 = (f * g - d * i) / det, b11 = (a * i - c * g) / det, b12 = (c * d - a * f) / det;
    var b20 = (d * h - e * g) / det, b21 = (b * g - a * h) / det, b22 = (a * e - b * d) / det;
    return new Float32Array([b00, b01, b02, b10, b11, b12, b20, b21, b22]);
  }
  function transformPoint(m, p) {
    return [
      m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12],
      m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13],
      m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]
    ];
  }
  function applyMat3(m, v) {
    return [m[0] * v[0] + m[3] * v[1] + m[6] * v[2], m[1] * v[0] + m[4] * v[1] + m[7] * v[2], m[2] * v[0] + m[5] * v[1] + m[8] * v[2]];
  }
  function project(vp, p, w, h) {
    var x = vp[0] * p[0] + vp[4] * p[1] + vp[8] * p[2] + vp[12];
    var y = vp[1] * p[0] + vp[5] * p[1] + vp[9] * p[2] + vp[13];
    var z = vp[2] * p[0] + vp[6] * p[1] + vp[10] * p[2] + vp[14];
    var ww = vp[3] * p[0] + vp[7] * p[1] + vp[11] * p[2] + vp[15];
    if (ww <= 0.0001) return null;
    return { x: (x / ww * 0.5 + 0.5) * w, y: (1 - (y / ww * 0.5 + 0.5)) * h, z: z / ww, w: ww };
  }

  /* ---------- цвета ---------- */
  function C(hex) {
    var s = hex.replace('#', '');
    if (s.length === 3) s = s[0] + s[0] + s[1] + s[1] + s[2] + s[2];
    return [parseInt(s.slice(0, 2), 16) / 255, parseInt(s.slice(2, 4), 16) / 255, parseInt(s.slice(4, 6), 16) / 255];
  }
  function mixC(a, b, t) {
    t = Math.max(0, Math.min(1, t));
    return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  }
  function shadeC(c, f) { return [Math.min(1, c[0] * f), Math.min(1, c[1] * f), Math.min(1, c[2] * f)]; }

  /* ---------- примитивы ---------- */
  function primSphere(radii, seg, rings) {
    if (typeof radii === 'number') radii = [radii, radii, radii];
    seg = seg || 20; rings = rings || 14;
    var rx = radii[0], ry = radii[1], rz = radii[2];
    var pos = [], nor = [], idx = [];
    for (var i = 0; i <= rings; i++) {
      var th = i / rings * PI, st = Math.sin(th), ct = Math.cos(th);
      for (var j = 0; j <= seg; j++) {
        var ph = j / seg * 2 * PI, cp = Math.cos(ph), sp = Math.sin(ph);
        var x = st * cp, y = ct, z = st * sp;
        pos.push(x * rx, y * ry, z * rz);
        var nx = x / rx, ny = y / ry, nz = z / rz, l = Math.hypot(nx, ny, nz) || 1;
        nor.push(nx / l, ny / l, nz / l);
      }
    }
    var row = seg + 1;
    for (var r = 0; r < rings; r++) for (var s = 0; s < seg; s++) {
      var a = r * row + s, b = a + 1, c = a + row, d = c + 1;
      idx.push(a, b, c, b, d, c);
    }
    return { pos: pos, nor: nor, idx: idx };
  }

  function primCylinder(p1, p2, r1, r2, seg, caps) {
    seg = seg || 16; caps = caps !== false;
    var t = norm3(sub3(p2, p1));
    var ref = Math.abs(t[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
    var u = norm3(cross3(t, ref)), v = cross3(t, u);
    var pos = [], nor = [], idx = [], k, ang, cs, sn, dx, dy, dz;
    for (var side = 0; side < 2; side++) {
      var base = side === 0 ? p1 : p2, rad = side === 0 ? r1 : r2;
      for (k = 0; k <= seg; k++) {
        ang = k / seg * 2 * PI; cs = Math.cos(ang); sn = Math.sin(ang);
        dx = u[0] * cs + v[0] * sn; dy = u[1] * cs + v[1] * sn; dz = u[2] * cs + v[2] * sn;
        pos.push(base[0] + dx * rad, base[1] + dy * rad, base[2] + dz * rad);
        nor.push(dx, dy, dz);
      }
    }
    var row = seg + 1;
    for (k = 0; k < seg; k++) {
      var a = k, b = k + 1, c = row + k, d = row + k + 1;
      idx.push(a, b, c, b, d, c);
    }
    if (caps) {
      for (var cap = 0; cap < 2; cap++) {
        var base2 = cap === 0 ? p1 : p2, rad2 = cap === 0 ? r1 : r2;
        var nrm = cap === 0 ? [-t[0], -t[1], -t[2]] : t;
        var cIdx = pos.length / 3;
        pos.push(base2[0], base2[1], base2[2]); nor.push(nrm[0], nrm[1], nrm[2]);
        var ringStart = pos.length / 3;
        for (k = 0; k < seg; k++) {
          ang = k / seg * 2 * PI; cs = Math.cos(ang); sn = Math.sin(ang);
          dx = u[0] * cs + v[0] * sn; dy = u[1] * cs + v[1] * sn; dz = u[2] * cs + v[2] * sn;
          pos.push(base2[0] + dx * rad2, base2[1] + dy * rad2, base2[2] + dz * rad2);
          nor.push(nrm[0], nrm[1], nrm[2]);
        }
        for (k = 0; k < seg; k++) {
          var k2 = (k + 1) % seg;
          if (cap === 0) idx.push(cIdx, ringStart + k2, ringStart + k);
          else idx.push(cIdx, ringStart + k, ringStart + k2);
        }
      }
    }
    return { pos: pos, nor: nor, idx: idx };
  }

  function primTube(points, radius, radial, opts) {
    opts = opts || {};
    radial = radial || 10;
    var closed = !!opts.closed, caps = opts.caps !== false && !closed;
    var n = points.length;
    var tangents = [], i, j;
    for (i = 0; i < n; i++) {
      var prev = points[closed ? (i - 1 + n) % n : Math.max(i - 1, 0)];
      var next = points[closed ? (i + 1) % n : Math.min(i + 1, n - 1)];
      var tv = norm3(sub3(next, prev));
      tangents.push(tv);
    }
    var pos = [], nor = [], col = [], idx = [];
    var prevN = null;
    for (i = 0; i < n; i++) {
      var tt = tangents[i], uu;
      if (!prevN) {
        var rf = Math.abs(tt[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
        prevN = norm3(cross3(tt, rf));
      } else {
        var d = dot3(prevN, tt);
        var cand = [prevN[0] - tt[0] * d, prevN[1] - tt[1] * d, prevN[2] - tt[2] * d];
        if (Math.hypot(cand[0], cand[1], cand[2]) < 1e-5) {
          var rf2 = Math.abs(tt[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0];
          cand = cross3(tt, rf2);
        }
        prevN = norm3(cand);
      }
      uu = prevN;
      var vv = cross3(tt, uu);
      var par = closed ? i / n : (n > 1 ? i / (n - 1) : 0);
      var rr = opts.radiusFn ? opts.radiusFn(par) : radius;
      var cc = opts.colorFn ? opts.colorFn(par) : null;
      for (j = 0; j < radial; j++) {
        var ang = j / radial * 2 * PI, cs = Math.cos(ang), sn = Math.sin(ang);
        var dx = uu[0] * cs + vv[0] * sn, dy = uu[1] * cs + vv[1] * sn, dz = uu[2] * cs + vv[2] * sn;
        pos.push(points[i][0] + dx * rr, points[i][1] + dy * rr, points[i][2] + dz * rr);
        nor.push(dx, dy, dz);
        if (cc) col.push(cc);
      }
    }
    var segCount = closed ? n : n - 1;
    for (i = 0; i < segCount; i++) {
      var i2 = (i + 1) % n;
      for (j = 0; j < radial; j++) {
        var j2 = (j + 1) % radial;
        var a = i * radial + j, b = i * radial + j2, c = i2 * radial + j, d2 = i2 * radial + j2;
        idx.push(a, b, c, b, d2, c);
      }
    }
    if (caps) {
      for (var cap = 0; cap < 2; cap++) {
        var ci = cap === 0 ? 0 : n - 1;
        var nrm = cap === 0 ? [-tangents[0][0], -tangents[0][1], -tangents[0][2]] : tangents[n - 1];
        var cIdx = pos.length / 3;
        pos.push(points[ci][0], points[ci][1], points[ci][2]); nor.push(nrm[0], nrm[1], nrm[2]);
        if (col.length) col.push(opts.colorFn ? opts.colorFn(cap === 0 ? 0 : 1) : [0.5, 0.5, 0.5]);
        for (j = 0; j < radial; j++) {
          var srcI = ci * radial + j;
          pos.push(pos[srcI * 3], pos[srcI * 3 + 1], pos[srcI * 3 + 2]);
          nor.push(nrm[0], nrm[1], nrm[2]);
          if (col.length) col.push(opts.colorFn ? opts.colorFn(cap === 0 ? 0 : 1) : [0.5, 0.5, 0.5]);
        }
        var rs = cIdx + 1;
        for (j = 0; j < radial; j++) {
          var jj = (j + 1) % radial;
          if (cap === 0) idx.push(cIdx, rs + jj, rs + j);
          else idx.push(cIdx, rs + j, rs + jj);
        }
      }
    }
    var out = { pos: pos, nor: nor, idx: idx };
    if (col.length) out.colors = col;
    return out;
  }

  /* ---------- Catmull-Rom сглаживание ---------- */
  function smoothPath(ctrl, steps) {
    steps = steps || 6;
    var pts = [], n = ctrl.length;
    for (var i = 0; i < n - 1; i++) {
      var p0 = ctrl[Math.max(i - 1, 0)], p1 = ctrl[i], p2 = ctrl[i + 1], p3 = ctrl[Math.min(i + 2, n - 1)];
      for (var s = 0; s < steps; s++) {
        var t = s / steps, t2 = t * t, t3 = t2 * t;
        var x = 0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3);
        var y = 0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3);
        var z = 0.5 * ((2 * p1[2]) + (-p0[2] + p2[2]) * t + (2 * p0[2] - 5 * p1[2] + 4 * p2[2] - p3[2]) * t2 + (-p0[2] + 3 * p1[2] - 3 * p2[2] + p3[2]) * t3);
        pts.push([x, y, z]);
      }
    }
    pts.push(ctrl[n - 1].slice());
    return pts;
  }

  /* ---------- конструктор меша ---------- */
  function MeshBuilder() { this.pos = []; this.nor = []; this.col = []; this.idx = []; }
  MeshBuilder.prototype.add = function (prim, color, xform) {
    var base = this.pos.length / 3;
    var m = null, nm = null;
    if (xform) {
      m = m4Compose(xform.position || [0, 0, 0], xform.rotation || [0, 0, 0], xform.scale || [1, 1, 1]);
      nm = normalMat3(m);
    }
    var n = prim.pos.length / 3, i;
    for (i = 0; i < n; i++) {
      var x = prim.pos[3 * i], y = prim.pos[3 * i + 1], z = prim.pos[3 * i + 2];
      var nx = prim.nor[3 * i], ny = prim.nor[3 * i + 1], nz = prim.nor[3 * i + 2];
      if (m) {
        var p = transformPoint(m, [x, y, z]); x = p[0]; y = p[1]; z = p[2];
        var q = applyMat3(nm, [nx, ny, nz]); nx = q[0]; ny = q[1]; nz = q[2];
        var l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      }
      this.pos.push(x, y, z); this.nor.push(nx, ny, nz);
      var c = (color && color.length === 3 && typeof color[0] === 'number') ? color : (prim.colors ? prim.colors[i] : [1, 1, 1]);
      if (prim.colors) c = prim.colors[i];
      this.col.push(c[0], c[1], c[2]);
    }
    for (i = 0; i < prim.idx.length; i++) this.idx.push(base + prim.idx[i]);
    return this;
  };
  MeshBuilder.prototype.append = function (other, xform, color) {
    var base = this.pos.length / 3;
    var m = null, nm = null;
    if (xform) {
      m = m4Compose(xform.position || [0, 0, 0], xform.rotation || [0, 0, 0], xform.scale || [1, 1, 1]);
      nm = normalMat3(m);
    }
    var n = other.pos.length / 3, i;
    for (i = 0; i < n; i++) {
      var x = other.pos[3 * i], y = other.pos[3 * i + 1], z = other.pos[3 * i + 2];
      var nx = other.nor[3 * i], ny = other.nor[3 * i + 1], nz = other.nor[3 * i + 2];
      if (m) {
        var p = transformPoint(m, [x, y, z]); x = p[0]; y = p[1]; z = p[2];
        var q = applyMat3(nm, [nx, ny, nz]); nx = q[0]; ny = q[1]; nz = q[2];
        var l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
      }
      this.pos.push(x, y, z); this.nor.push(nx, ny, nz);
      if (color) this.col.push(color[0], color[1], color[2]);
      else this.col.push(other.col[3 * i], other.col[3 * i + 1], other.col[3 * i + 2]);
    }
    for (i = 0; i < other.idx.length; i++) this.idx.push(base + other.idx[i]);
    return this;
  };

  /* «коробочка» со сглаженными углами — для растительной клетки */
  function primSuperEllipsoid(radii, e1, e2, seg, rings) {
    seg = seg || 30; rings = rings || 22;
    e1 = e1 === undefined ? 0.6 : e1; e2 = e2 === undefined ? 0.6 : e2;
    var rx = radii[0], ry = radii[1], rz = radii[2];
    function spow(v, e) { return (v < 0 ? -1 : 1) * Math.pow(Math.abs(v), e); }
    function P3(th, ph) {
      var ct = spow(Math.cos(th), e1), st = spow(Math.sin(th), e1);
      var cp = spow(Math.cos(ph), e2), sp = spow(Math.sin(ph), e2);
      return [rx * ct * cp, ry * st, rz * ct * sp];
    }
    var pos = [], nor = [], idx = [], eps = 0.004;
    for (var i = 0; i <= rings; i++) {
      var th = -PI / 2 + i / rings * PI;
      for (var j = 0; j <= seg; j++) {
        var ph = j / seg * 2 * PI;
        var p = P3(th, ph);
        var pT = P3(th + eps, ph), pT0 = P3(th - eps, ph), pP = P3(th, ph + eps), pP0 = P3(th, ph - eps);
        var dT = [pT[0] - pT0[0], pT[1] - pT0[1], pT[2] - pT0[2]];
        var dP = [pP[0] - pP0[0], pP[1] - pP0[1], pP[2] - pP0[2]];
        var n = cross3(dP, dT), l = Math.hypot(n[0], n[1], n[2]);
        if (l < 1e-7) { n = [p[0] / (rx * rx), p[1] / (ry * ry), p[2] / (rz * rz)]; l = Math.hypot(n[0], n[1], n[2]) || 1; }
        n = [n[0] / l, n[1] / l, n[2] / l];
        if (n[0] * p[0] + n[1] * p[1] + n[2] * p[2] < 0) n = [-n[0], -n[1], -n[2]];
        pos.push(p[0], p[1], p[2]); nor.push(n[0], n[1], n[2]);
      }
    }
    var row = seg + 1;
    for (i = 0; i < rings; i++) for (j = 0; j < seg; j++) {
      var a = i * row + j, b = a + 1, c = a + row, d = c + 1;
      idx.push(a, c, b, b, c, d);
    }
    return { pos: pos, nor: nor, idx: idx };
  }

  var P = {
    sphere: primSphere,
    cylinder: primCylinder,
    tube: primTube,
    smooth: smoothPath,
    superellipsoid: primSuperEllipsoid
  };

  /* ---------- шейдеры ---------- */
  var VS_MAIN = [
    'attribute vec3 aPos; attribute vec3 aNor; attribute vec3 aCol;',
    'uniform mat4 uModel; uniform mat4 uVP; uniform mat3 uNM;',
    'varying vec3 vNor; varying vec3 vCol; varying vec3 vWorld;',
    'void main(){ vec4 wp = uModel * vec4(aPos, 1.0); vWorld = wp.xyz; vNor = uNM * aNor; vCol = aCol; gl_Position = uVP * wp; }'
  ].join('\n');
  var FS_MAIN = [
    '#ifdef GL_FRAGMENT_PRECISION_HIGH',
    'precision highp float;',
    '#else',
    'precision mediump float;',
    '#endif',
    'varying vec3 vNor; varying vec3 vCol; varying vec3 vWorld;',
    'uniform vec3 uCam; uniform float uHi; uniform float uDim; uniform float uOpacity; uniform float uGlow; uniform float uTime;',
    'uniform vec3 uHiColor;',
    /* трёхточечная схема: key (тёплый основной), fill (холодный заполняющий), rim (контровой в цвет части) */
    'vec3 keyDir = normalize(vec3(0.5, 0.9, 0.55));',
    'vec3 fillDir = normalize(vec3(-0.65, 0.1, 0.4));',
    'vec3 rimDir = normalize(vec3(-0.3, 0.25, -0.9));',
    'void main(){',
    '  vec3 N = normalize(vNor);',
    '  vec3 V = normalize(uCam - vWorld);',
    '  float dKey = max(dot(N, keyDir), 0.0);',
    '  float dFill = max(dot(N, fillDir), 0.0);',
    '  float dRim = max(dot(N, rimDir), 0.0);',
    '  vec3 base = vCol;',
    '  vec3 col = base * (0.26 + 0.62 * dKey + 0.22 * dFill);',
    '  /* сглаженный спекуляр: широкий и тихий, не пластиковый */',
    '  vec3 H = normalize(keyDir + V);',
    '  float spec = pow(max(dot(N, H), 0.0), 18.0) * 0.14;',
    '  vec3 H2 = normalize(fillDir + V);',
    '  spec += pow(max(dot(N, H2), 0.0), 10.0) * 0.06;',
    '  col += vec3(1.0, 0.98, 0.94) * spec;',
    '  float rim = pow(1.0 - abs(dot(N, V)), 2.4);',
    '  col += rim * mix(base, vec3(0.55, 0.85, 1.0), 0.35) * (0.30 + 0.30 * dRim);',
    '  float pulse = 0.72 + 0.28 * sin(uTime * 3.2);',
    '  col += mix(base, uHiColor, 0.55) * uHi * pulse;',
    '  col += uHiColor * uHi * rim * 0.85;',
    '  col += base * uGlow;',
    '  col *= uDim;',
    '  gl_FragColor = vec4(col, uOpacity);',
    '}'
  ].join('\n');
  var VS_PICK = [
    'attribute vec3 aPos; uniform mat4 uModel; uniform mat4 uVP;',
    'void main(){ gl_Position = uVP * uModel * vec4(aPos, 1.0); }'
  ].join('\n');
  var FS_PICK = [
    'precision mediump float; uniform vec3 uId;',
    'void main(){ gl_FragColor = vec4(uId, 1.0); }'
  ].join('\n');

  function compileShader(gl, type, src) {
    var sh = gl.createShader(type);
    gl.shaderSource(sh, src); gl.compileShader(sh);
    if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) {
      console.warn('BioEngine shader error:', gl.getShaderInfoLog(sh));
      gl.deleteShader(sh); return null;
    }
    return sh;
  }
  function makeProgram(gl, vsSrc, fsSrc) {
    var vs = compileShader(gl, gl.VERTEX_SHADER, vsSrc);
    var fs = compileShader(gl, gl.FRAGMENT_SHADER, fsSrc);
    if (!vs || !fs) return null;
    var pr = gl.createProgram();
    gl.attachShader(pr, vs); gl.attachShader(pr, fs); gl.linkProgram(pr);
    gl.deleteShader(vs); gl.deleteShader(fs);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) {
      console.warn('BioEngine link error:', gl.getProgramInfoLog(pr));
      return null;
    }
    return pr;
  }

  function createPartBuffers(gl, b) {
    function buf(data, target) {
      var o = gl.createBuffer(); gl.bindBuffer(target, o); gl.bufferData(target, data, gl.STATIC_DRAW); return o;
    }
    var maxI = 0;
    for (var i = 0; i < b.idx.length; i++) if (b.idx[i] > maxI) maxI = b.idx[i];
    var idxArr = maxI > 65535 ? new Uint32Array(b.idx) : new Uint16Array(b.idx);
    return {
      pos: buf(new Float32Array(b.pos), gl.ARRAY_BUFFER),
      nor: buf(new Float32Array(b.nor), gl.ARRAY_BUFFER),
      col: buf(new Float32Array(b.col), gl.ARRAY_BUFFER),
      idx: buf(idxArr, gl.ELEMENT_ARRAY_BUFFER),
      count: b.idx.length,
      big: maxI > 65535
    };
  }

  /* ---------- рендерер ---------- */
  function Renderer(canvas, opts) {
    opts = opts || {};
    this.canvas = canvas;
    this.opts = opts;
    this.labelsEl = opts.labelsEl || null;
    var attrs = { antialias: true, alpha: true, premultipliedAlpha: false, preserveDrawingBuffer: false, powerPreference: 'high-performance' };
    var gl = null;
    try { gl = canvas.getContext('webgl', attrs) || canvas.getContext('experimental-webgl', attrs); } catch (e) { gl = null; }
    this.gl = gl;
    if (!gl) { if (opts.onError) opts.onError('WebGL недоступен в этом браузере'); return; }
    if (!gl.getExtension('OES_element_index_uint')) { /* крупных мешей нет — не страшно */ }

    var pm = makeProgram(gl, VS_MAIN, FS_MAIN), pp = makeProgram(gl, VS_PICK, FS_PICK);
    this.pMain = pm ? {
      prog: pm, aPos: gl.getAttribLocation(pm, 'aPos'), aNor: gl.getAttribLocation(pm, 'aNor'), aCol: gl.getAttribLocation(pm, 'aCol'),
      uModel: gl.getUniformLocation(pm, 'uModel'), uVP: gl.getUniformLocation(pm, 'uVP'), uNM: gl.getUniformLocation(pm, 'uNM'),
      uCam: gl.getUniformLocation(pm, 'uCam'), uHi: gl.getUniformLocation(pm, 'uHi'), uDim: gl.getUniformLocation(pm, 'uDim'),
      uHiColor: gl.getUniformLocation(pm, 'uHiColor'),
      uOpacity: gl.getUniformLocation(pm, 'uOpacity'), uGlow: gl.getUniformLocation(pm, 'uGlow'), uTime: gl.getUniformLocation(pm, 'uTime')
    } : null;
    this.pPick = pp ? {
      prog: pp, aPos: gl.getAttribLocation(pp, 'aPos'), uModel: gl.getUniformLocation(pp, 'uModel'),
      uVP: gl.getUniformLocation(pp, 'uVP'), uId: gl.getUniformLocation(pp, 'uId')
    } : null;
    if (!this.pMain || !this.pPick) { if (opts.onError) opts.onError('Не удалось запустить WebGL'); return; }

    this.model = null; this.parts = []; this.selected = -1; this.labels = [];
    this.labelsHidden = false;
    this.time = 0; this.last = 0; this.raf = null;
    this.explode = 0; this.explodeGoal = 0;
    this.autoRotate = true; this.dragging = false;
    this.fov = 38 * PI / 180;
    this.view = { yaw: 0, pitch: 0.2, zoom: 1 };
    this.goal = { yaw: 0, pitch: 0.2, zoom: 1 };
    this.defGoal = { yaw: 0, pitch: 0.2, zoom: 1 };
    this.target = [0, 0, 0];
    this.baseDist = 10; this.aspect = 1; this.cssW = 300; this.cssH = 300; this.dpr = 1;
    this.pointers = new Map(); this.gesture = null;
    this.fbo = null; this.fboTex = null; this.fboDepth = null; this.fboW = 0; this.fboH = 0;
    this.viewMat = null; this.projMat = null; this.vp = null; this.eye = [0, 0, 10];
    /* пауза рендера: канвас вне вьюпорта или вкладка скрыта */
    this.inView = true; this.pageVisible = !document.hidden; this.bobPhase = Math.random() * Math.PI * 2;
    this._bindVisibility();

    this._bindEvents();
    var self = this;
    this.resize();
    if (window.ResizeObserver) {
      this._ro = new ResizeObserver(function () { self.resize(); });
      this._ro.observe(canvas);
    }
    window.addEventListener('resize', function () { self.resize(); });
    /* рендер стартует только когда канвас в зоне видимости и вкладка активна */
    if (this.inView && this.pageVisible) this.start();
  }

  Renderer.prototype._bindEvents = function () {
    var c = this.canvas, self = this;
    c.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      try { c.setPointerCapture(e.pointerId); } catch (err) {}
      self.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (self.pointers.size === 1) {
        self.gesture = { type: 'drag', x: e.clientX, y: e.clientY, moved: 0, startT: performance.now() };
        self.dragging = true;
      } else if (self.pointers.size === 2) {
        self.gesture = { type: 'pinch', dist: self._pinchDist() || 1, moved: 99 };
      }
    });
    c.addEventListener('pointermove', function (e) {
      var p = self.pointers.get(e.pointerId); if (!p) return;
      var dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.x = e.clientX; p.y = e.clientY;
      if (self.gesture && self.gesture.type === 'pinch' && self.pointers.size >= 2) {
        var nd = self._pinchDist();
        if (nd > 4 && self.gesture.dist > 0) {
          self.goal.zoom *= self.gesture.dist / nd;
          self._clampZoom();
        }
        self.gesture.dist = nd;
        return;
      }
      if (self.pointers.size === 1 && self.gesture && self.gesture.type === 'drag') {
        self.goal.yaw -= dx * 0.008;
        self.goal.pitch += dy * 0.006;
        self.goal.pitch = Math.max(-1.15, Math.min(1.15, self.goal.pitch));
        self.gesture.moved += Math.abs(dx) + Math.abs(dy);
      }
    });
    function end(e) {
      if (!self.pointers.has(e.pointerId)) return;
      self.pointers.delete(e.pointerId);
      if (self.pointers.size === 0) {
        var g = self.gesture;
        self.gesture = null; self.dragging = false;
        if (g && g.type === 'drag' && g.moved < 9 && performance.now() - g.startT < 700) {
          var rect = c.getBoundingClientRect();
          self.pickAt(e.clientX - rect.left, e.clientY - rect.top);
        }
      } else if (self.pointers.size === 1) {
        var rem = self.pointers.values().next().value;
        self.gesture = { type: 'drag', x: rem.x, y: rem.y, moved: 99, startT: 0 };
      }
    }
    c.addEventListener('pointerup', end);
    c.addEventListener('pointercancel', end);
    c.addEventListener('wheel', function (e) {
      e.preventDefault();
      self.goal.zoom *= Math.exp(e.deltaY * 0.0012);
      self._clampZoom();
    }, { passive: false });
    c.addEventListener('contextmenu', function (e) { e.preventDefault(); });
  };

  Renderer.prototype._pinchDist = function () {
    var vals = Array.from(this.pointers.values());
    if (vals.length < 2) return 0;
    return Math.hypot(vals[0].x - vals[1].x, vals[0].y - vals[1].y);
  };

  /* пауза/возобновление рендера: IntersectionObserver по канвасу + visibilitychange */
  Renderer.prototype._bindVisibility = function () {
    var self = this;
    if ('IntersectionObserver' in window) {
      this._io = new IntersectionObserver(function (entries) {
        self.inView = entries[0].isIntersecting;
        self._syncRunning();
      }, { rootMargin: '80px 0px' });
      this._io.observe(this.canvas);
    }
    document.addEventListener('visibilitychange', function () {
      self.pageVisible = !document.hidden;
      self._syncRunning();
    });
  };
  Renderer.prototype._syncRunning = function () {
    var shouldRun = this.inView && this.pageVisible;
    if (shouldRun && !this.raf) this.start();
    if (!shouldRun && this.raf) { cancelAnimationFrame(this.raf); this.raf = null; }
  };
  Renderer.prototype._clampZoom = function () {
    this.goal.zoom = Math.max(0.45, Math.min(2.2, this.goal.zoom));
  };

  Renderer.prototype.resize = function () {
    var rect = this.canvas.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) return;
    /* ограничиваем DPR до 1.5: картинка почти та же, заполнение пикселей заметно меньше */
    var dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    var w = Math.round(rect.width * dpr), h = Math.round(rect.height * dpr);
    this.cssW = rect.width; this.cssH = rect.height; this.aspect = rect.width / rect.height; this.dpr = dpr;
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w; this.canvas.height = h;
    }
    this.updateBaseDist();
  };

  Renderer.prototype.updateBaseDist = function () {
    var cam = (this.model && this.model.camera) || {};
    var fitV = cam.fitV || 3, fitH = cam.fitH || 3;
    var t = Math.tan(this.fov / 2);
    var aspect = this.aspect || 1;
    this.baseDist = Math.max(fitV / t, fitH / (t * aspect)) * (cam.margin || 1.08);
  };

  Renderer.prototype.disposeParts = function () {
    var gl = this.gl;
    for (var i = 0; i < this.parts.length; i++) {
      var b = this.parts[i].buf;
      if (!b) continue;
      gl.deleteBuffer(b.pos); gl.deleteBuffer(b.nor); gl.deleteBuffer(b.col); gl.deleteBuffer(b.idx);
    }
    this.parts = [];
  };

  Renderer.prototype.setModel = function (model, partDefs) {
    if (!this.gl || !this.pMain) return;
    var gl = this.gl, self = this;
    this.disposeParts();
    this.model = model;
    this.parts = partDefs.map(function (def, i) {
      var rt = {
        def: def, index: i,
        pos: (def.position || [0, 0, 0]).slice(),
        rot: (def.rotation || [0, 0, 0]).slice(),
        scale: (def.scale || [1, 1, 1]).slice(),
        explode: def.explode || [0, 0, 0],
        anchor: def.anchor || [0, 0, 0],
        opacity: def.opacity === undefined ? 1 : def.opacity,
        transparent: !!def.transparent,
        pickable: def.pickable !== false,
        buf: createPartBuffers(gl, def.builder),
        mat: new Float32Array(16), nm: new Float32Array(9), anchorWorld: [0, 0, 0]
      };
      return rt;
    });
    var cam = model.camera || {};
    this.target = (cam.target || [0, 0, 0]).slice();
    this.defGoal = { yaw: cam.yaw || 0, pitch: cam.pitch === undefined ? 0.2 : cam.pitch, zoom: cam.zoom || 1 };
    this.goal.yaw = this.defGoal.yaw; this.goal.pitch = this.defGoal.pitch; this.goal.zoom = this.defGoal.zoom;
    this.view.yaw = this.defGoal.yaw; this.view.pitch = this.defGoal.pitch; this.view.zoom = this.defGoal.zoom;
    this.explode = 0; this.explodeGoal = 0;
    this.selected = -1;
    this.updateBaseDist();
    this.updateCamera(0.016);
    this.updateMatrices();
    if (model.animate) model.animate(this.parts, this.time, 0);
    this.updateMatrices();
    this._rebuildLabels();
  };

  Renderer.prototype._rebuildLabels = function () {
    if (!this.labelsEl) { this.labels = []; return; }
    this.labelsEl.innerHTML = '';
    this.labels = [];
    var self = this;
    this.parts.forEach(function (rt) {
      if (rt.def.hotspots === false || !rt.def.label) return;
      var btn = document.createElement('button');
      btn.type = 'button'; btn.className = 'hotspot';
      btn.style.setProperty('--dot', rt.def.color || '#7dd3fc');
      var dot = document.createElement('span'); dot.className = 'hotspot-dot';
      var nm = document.createElement('span'); nm.className = 'hotspot-name'; nm.textContent = rt.def.label;
      btn.appendChild(dot); btn.appendChild(nm);
      btn.addEventListener('click', function (e) { e.stopPropagation(); self.select(rt.index, true); });
      self.labelsEl.appendChild(btn);
      self.labels.push({ rt: rt, el: btn });
    });
  };

  Renderer.prototype.select = function (index, notify) {
    if (index < 0 || index >= this.parts.length) index = -1;
    this.selected = index;
    for (var i = 0; i < this.labels.length; i++) {
      if (this.labels[i].rt.index === index) this.labels[i].el.classList.add('is-active');
      else this.labels[i].el.classList.remove('is-active');
    }
    if (notify && this.opts.onSelect) {
      this.opts.onSelect(index >= 0 ? this.parts[index].def : null, index);
    }
  };

  Renderer.prototype.setLabelsVisible = function (v) {
    this.labelsHidden = !v;
    if (this.labelsEl) this.labelsEl.classList.toggle('labels-hidden', !v);
  };
  /* экранные координаты якоря части (CSS px внутри канваса) — для привязки карточки */
  Renderer.prototype.getAnchorScreen = function (index) {
    if (index < 0 || index >= this.parts.length || !this.vp) return null;
    var rt = this.parts[index];
    var pr = project(this.vp, rt.anchorWorld, this.cssW, this.cssH);
    if (!pr) return null;
    return { x: pr.x, y: pr.y, behind: pr.z > 1 };
  };
  Renderer.prototype.setAutoRotate = function (v) { this.autoRotate = !!v; };
  Renderer.prototype.setExplode = function (v) { this.explodeGoal = Math.max(0, Math.min(1, v)); };
  Renderer.prototype.zoomBy = function (factor) { this.goal.zoom = Math.max(0.45, Math.min(2.2, this.goal.zoom * factor)); };
  Renderer.prototype.resetView = function () {
    var g = this.defGoal, yaw = g.yaw;
    while (yaw - this.view.yaw > PI) yaw -= 2 * PI;
    while (yaw - this.view.yaw < -PI) yaw += 2 * PI;
    this.goal.yaw = yaw; this.goal.pitch = g.pitch; this.goal.zoom = g.zoom;
  };

  Renderer.prototype.updateCamera = function (dt) {
    if (this.autoRotate && !this.dragging && this.pointers.size === 0) this.goal.yaw += dt * 0.22;
    var k = 1 - Math.exp(-dt * 9);
    this.view.yaw += (this.goal.yaw - this.view.yaw) * k;
    this.view.pitch += (this.goal.pitch - this.view.pitch) * k;
    this.view.zoom += (this.goal.zoom - this.view.zoom) * k;
    this.explode += (this.explodeGoal - this.explode) * (1 - Math.exp(-dt * 8));
    var cam = (this.model && this.model.camera) || {};
    var ez = cam.explodeZoom === undefined ? 0.30 : cam.explodeZoom;
    var dist = this.baseDist * this.view.zoom * (1 + this.explode * ez);
    var cp = Math.cos(this.view.pitch), sp = Math.sin(this.view.pitch);
    this.eye = [
      this.target[0] + dist * cp * Math.sin(this.view.yaw),
      this.target[1] + dist * sp,
      this.target[2] + dist * cp * Math.cos(this.view.yaw)
    ];
  };

  Renderer.prototype.updateMatrices = function () {
    var ex = this.explode;
    var bob = this.bobY || 0;
    for (var i = 0; i < this.parts.length; i++) {
      var rt = this.parts[i];
      rt.mat = m4Compose(
        [rt.pos[0] + rt.explode[0] * ex, rt.pos[1] + rt.explode[1] * ex + (rt.bobY || 0), rt.pos[2] + rt.explode[2] * ex],
        rt.rot, rt.scale
      );
      rt.nm = normalMat3(rt.mat);
      rt.anchorWorld = transformPoint(rt.mat, rt.anchor);
    }
  };

  Renderer.prototype.start = function () {
    var self = this;
    if (this.raf) return;
    this.last = performance.now();
    function tick(now) {
      self.raf = requestAnimationFrame(tick);
      var dt = Math.min((now - self.last) / 1000, 0.05);
      if (dt < 0) dt = 0;
      self.last = now; self.time += dt;
      if (!self.model) return;
      self.updateCamera(dt);
      if (self.model.animate) self.model.animate(self.parts, self.time, self.explode);
      /* лёгкое парение: медленный bob всей модели по Y (3-4px на экране) */
      var bob = Math.sin(self.time * 0.9 + self.bobPhase) * 0.022;
      for (var bi = 0; bi < self.parts.length; bi++) self.parts[bi].bobY = bob;
      self.updateMatrices();
      self.render();
    }
    this.raf = requestAnimationFrame(tick);
  };

  Renderer.prototype._bindPart = function (rt, isPick) {
    var gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, rt.buf.pos);
    gl.vertexAttribPointer(this._curPos, 3, gl.FLOAT, false, 0, 0);
    gl.enableVertexAttribArray(this._curPos);
    if (!isPick) {
      var p = this.pMain;
      gl.bindBuffer(gl.ARRAY_BUFFER, rt.buf.nor);
      gl.vertexAttribPointer(p.aNor, 3, gl.FLOAT, false, 0, 0); gl.enableVertexAttribArray(p.aNor);
      gl.bindBuffer(gl.ARRAY_BUFFER, rt.buf.col);
      gl.vertexAttribPointer(p.aCol, 3, gl.FLOAT, false, 0, 0); gl.enableVertexAttribArray(p.aCol);
    }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, rt.buf.idx);
  };

  Renderer.prototype.render = function () {
    var gl = this.gl, p = this.pMain, self = this;
    if (!gl || !this.model) return;
    var aspect = this.aspect || 1;
    this.viewMat = m4LookAt(this.eye, this.target, [0, 1, 0]);
    this.projMat = m4Perspective(this.fov, aspect, 0.1, 120);
    this.vp = m4Mul(this.projMat, this.viewMat);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND);

    gl.useProgram(p.prog); this._curPos = p.aPos;
    gl.uniformMatrix4fv(p.uVP, false, this.vp);
    gl.uniform3f(p.uCam, this.eye[0], this.eye[1], this.eye[2]);
    gl.uniform1f(p.uTime, this.time);

    var i, rt;
    for (i = 0; i < this.parts.length; i++) {
      rt = this.parts[i];
      if (!rt.transparent) { this._drawPart(rt, false); }
    }
    var trans = this.parts.filter(function (r) { return r.transparent; });
    trans.sort(function (a, b) {
      var da = Math.hypot(a.anchorWorld[0] - self.eye[0], a.anchorWorld[1] - self.eye[1], a.anchorWorld[2] - self.eye[2]);
      var db = Math.hypot(b.anchorWorld[0] - self.eye[0], b.anchorWorld[1] - self.eye[1], b.anchorWorld[2] - self.eye[2]);
      return db - da;
    });
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    for (i = 0; i < trans.length; i++) this._drawPart(trans[i], true);
    gl.depthMask(true); gl.disable(gl.BLEND);
    gl.disableVertexAttribArray(p.aNor); gl.disableVertexAttribArray(p.aCol);

    this._updateLabels();
  };

  Renderer.prototype._drawPart = function (rt, transparent) {
    var gl = this.gl, p = this.pMain, def = rt.def;
    gl.uniformMatrix4fv(p.uModel, false, rt.mat);
    gl.uniformMatrix3fv(p.uNM, false, rt.nm);
    var hi = 0, dim = 1, glow = def.glow || 0;
    if (def.glow) { hi = 0.2; dim = 1; }
    else if (this.selected === -1) { hi = 0; dim = 1; }
    else if (this.selected === rt.index) { hi = 0.62; dim = 1; }
    else { hi = 0; dim = 0.5; }
    /* подсветка — цветом самой части, не белым */
    var hc = C(def.color || '#7cf29b');
    gl.uniform3f(p.uHiColor, hc[0], hc[1], hc[2]);
    gl.uniform1f(p.uHi, hi); gl.uniform1f(p.uDim, dim);
    gl.uniform1f(p.uOpacity, rt.opacity); gl.uniform1f(p.uGlow, glow);
    var size = rt.buf.big ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT;
    this._bindPart(rt, false);
    gl.drawElements(gl.TRIANGLES, rt.buf.count, size, 0);
  };

  Renderer.prototype.ensureFBO = function () {
    var gl = this.gl, w = this.canvas.width, h = this.canvas.height;
    if (this.fbo && this.fboW === w && this.fboH === h) return;
    if (this.fbo) { gl.deleteFramebuffer(this.fbo); gl.deleteTexture(this.fboTex); gl.deleteRenderbuffer(this.fboDepth); }
    var tex = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    var fbo = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, fbo);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
    var rb = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, rb);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT16, w, h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    this.fbo = fbo; this.fboTex = tex; this.fboDepth = rb; this.fboW = w; this.fboH = h;
  };

  Renderer.prototype._drawPick = function (rt) {
    var gl = this.gl, p = this.pPick;
    gl.uniformMatrix4fv(p.uModel, false, rt.mat);
    var id = rt.index + 1;
    gl.uniform3f(p.uId, (id & 255) / 255, ((id >> 8) & 255) / 255, ((id >> 16) & 255) / 255);
    gl.bindBuffer(gl.ARRAY_BUFFER, rt.buf.pos);
    gl.vertexAttribPointer(p.aPos, 3, gl.FLOAT, false, 0, 0); gl.enableVertexAttribArray(p.aPos);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, rt.buf.idx);
    gl.drawElements(gl.TRIANGLES, rt.buf.count, rt.buf.big ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, 0);
  };

  Renderer.prototype.pickAt = function (cssX, cssY) {
    var gl = this.gl, p = this.pPick;
    if (!gl || !p || !this.model) return;
    this.resize();
    if (this.canvas.width < 2 || this.canvas.height < 2) return;
    this.ensureFBO();
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.fbo);
    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.disable(gl.BLEND); gl.disable(gl.CULL_FACE);
    gl.depthMask(true);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(p.prog);
    gl.uniformMatrix4fv(p.uVP, false, this.vp);
    var pMain = this.pMain;
    gl.disableVertexAttribArray(pMain.aNor); gl.disableVertexAttribArray(pMain.aCol);
    var i, rt;
    gl.disable(gl.DEPTH_TEST); gl.depthMask(false);
    for (i = 0; i < this.parts.length; i++) {
      rt = this.parts[i];
      if (rt.transparent && rt.pickable) this._drawPick(rt);
    }
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
    for (i = 0; i < this.parts.length; i++) {
      rt = this.parts[i];
      if (!rt.transparent && rt.pickable) this._drawPick(rt);
    }
    var px = Math.max(0, Math.min(this.canvas.width - 1, Math.floor(cssX * this.dpr)));
    var py = Math.max(0, Math.min(this.canvas.height - 1, Math.floor(cssY * this.dpr)));
    var buf = new Uint8Array(4);
    gl.readPixels(px, this.canvas.height - 1 - py, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, buf);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.disableVertexAttribArray(p.aPos);
    var id = buf[0] + (buf[1] << 8) + (buf[2] << 16);
    var idx = id - 1;
    if (idx >= 0 && idx < this.parts.length) this.select(idx, true);
    else this.select(-1, true);
  };

  /* подписи: сдвигаем от центра модели к краю детали, чтобы не перекрывать её */
  Renderer.prototype._updateLabels = function () {
    if (!this.labelsEl || this.labelsHidden) return;
    var w = this.cssW, h = this.cssH;
    var cx = w / 2, cy = h / 2;
    for (var i = 0; i < this.labels.length; i++) {
      var lb = this.labels[i], rt = lb.rt;
      var pr = project(this.vp, rt.anchorWorld, w, h);
      if (!pr || pr.x < -40 || pr.x > w + 40 || pr.y < -20 || pr.y > h + 20) {
        lb.el.style.display = 'none';
      } else {
        lb.el.style.display = '';
        /* отталкиваем бейдж от центра: если точка близко к центру, уводим наружу по радиусу */
        var dx = pr.x - cx, dy = pr.y - cy;
        var dist = Math.hypot(dx, dy) || 1;
        var minR = Math.min(w, h) * 0.18;
        var push = Math.max(0, minR - dist);
        var lx = pr.x + (dx / dist) * push;
        var ly = pr.y + (dy / dist) * push;
        lb.el.style.transform = 'translate3d(' + lx.toFixed(1) + 'px,' + ly.toFixed(1) + 'px,0) translate(-50%,-50%)';
      }
    }
  };

  global.BioEngine = {
    P: P, MeshBuilder: MeshBuilder, C: C, mixC: mixC, shadeC: shadeC, Renderer: Renderer,
    math: { norm3: norm3, cross3: cross3, sub3: sub3, dot3: dot3, m4Compose: m4Compose, m4Mul: m4Mul, m4LookAt: m4LookAt, m4Perspective: m4Perspective, normalMat3: normalMat3, transformPoint: transformPoint, applyMat3: applyMat3, project: project }
  };
})(window);
