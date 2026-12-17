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
  function m4Invert(m) {
    var a00 = m[0], a01 = m[1], a02 = m[2], a03 = m[3],
        a10 = m[4], a11 = m[5], a12 = m[6], a13 = m[7],
        a20 = m[8], a21 = m[9], a22 = m[10], a23 = m[11],
        a30 = m[12], a31 = m[13], a32 = m[14], a33 = m[15];
    var b00 = a00 * a11 - a01 * a10, b01 = a00 * a12 - a02 * a10, b02 = a00 * a13 - a03 * a10,
        b03 = a01 * a12 - a02 * a11, b04 = a01 * a13 - a03 * a11, b05 = a02 * a13 - a03 * a12,
        b06 = a20 * a31 - a21 * a30, b07 = a20 * a32 - a22 * a30, b08 = a20 * a33 - a23 * a30,
        b09 = a21 * a32 - a22 * a31, b10 = a21 * a33 - a23 * a31, b11 = a22 * a33 - a23 * a32;
    var det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
    if (!det) return null;
    det = 1 / det;
    return new Float32Array([
      (a11 * b11 - a12 * b10 + a13 * b09) * det, (a02 * b10 - a01 * b11 - a03 * b09) * det,
      (a31 * b05 - a32 * b04 + a33 * b03) * det, (a22 * b04 - a21 * b05 - a23 * b03) * det,
      (a12 * b08 - a10 * b11 - a13 * b07) * det, (a00 * b11 - a02 * b08 + a03 * b07) * det,
      (a32 * b02 - a30 * b05 - a33 * b01) * det, (a20 * b05 - a22 * b02 + a23 * b01) * det,
      (a10 * b10 - a11 * b08 + a13 * b06) * det, (a01 * b08 - a00 * b10 - a03 * b06) * det,
      (a30 * b04 - a31 * b02 + a33 * b00) * det, (a21 * b02 - a20 * b04 - a23 * b00) * det,
      (a11 * b07 - a10 * b09 - a12 * b06) * det, (a00 * b09 - a01 * b07 + a02 * b06) * det,
      (a31 * b01 - a30 * b03 - a32 * b00) * det, (a20 * b03 - a21 * b01 + a22 * b00) * det
    ]);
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

  /* ---------- шейдеры ----------
     П.231: вершинный шейдер простой — модельная матрица, нормаль и цвет идут во фрагментный.
     Фрагментный: точечное освещение считается на ПИКСЕЛЕ (а не на вершине), чтобы гранёные
     процедурные модели (цилиндры, суперэллипсоиды из models.js) выглядели круглыми даже
     на низкополигональных сетках. Точность — highp там, где GPU умеет (иначе дешёвые
     мобильные чипы дают полосы на градиентах освещения). */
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
    /* волна 3: uClipOn/uClipX — разрез по вертикальной плоскости (WebGL1: discard), uFlat — плоский цвет для каркасных линий */
    'uniform float uClipOn; uniform float uClipX; uniform float uFlat;',
    /* трёхточечная схема: key (тёплый основной), fill (холодный заполняющий), rim (контровой в цвет части) */
    'vec3 keyDir = normalize(vec3(0.5, 0.9, 0.55));',
    'vec3 fillDir = normalize(vec3(-0.65, 0.1, 0.4));',
    'vec3 rimDir = normalize(vec3(-0.3, 0.25, -0.9));',
    'void main(){',
    '  if (uClipOn > 0.5 && vWorld.x > uClipX) discard;',
    '  vec3 N = normalize(vNor);',
    '  vec3 V = normalize(uCam - vWorld);',
    '  float dKey = max(dot(N, keyDir), 0.0);',
    '  float dFill = max(dot(N, fillDir), 0.0);',
    '  float dRim = max(dot(N, rimDir), 0.0);',
    '  vec3 base = vCol;',
    '  vec3 col = base * (0.34 + 0.56 * dKey + 0.24 * dFill);',
    /* п.159: каркасные линии и плоские декоративные элементы не считают спекуляр/рим/пульс —
       однородная ветка по uniform бесплатна для конвейера и экономит три pow() на пиксель */
    '  if (uFlat < 0.5) {',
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
    '  }',
    '  col += base * uGlow;',
    '  /* каркасный режим: линии — плоский цвет без полного освещения */',
    '  col = mix(col, base * (0.72 + 0.5 * dKey), uFlat);',
    '  col *= uDim;',
    '  gl_FragColor = vec4(col, uOpacity);',
    '}'
  ].join('\n');
  var VS_PICK = [
    'attribute vec3 aPos; uniform mat4 uModel; uniform mat4 uVP; varying vec3 vWorld;',
    'void main(){ vec4 wp = uModel * vec4(aPos, 1.0); vWorld = wp.xyz; gl_Position = uVP * wp; }'
  ].join('\n');
  var FS_PICK = [
    'precision mediump float; varying vec3 vWorld; uniform vec3 uId; uniform float uClipOn; uniform float uClipX;',
    'void main(){ if (uClipOn > 0.5 && vWorld.x > uClipX) discard; gl_FragColor = vec4(uId, 1.0); }'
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
      uOpacity: gl.getUniformLocation(pm, 'uOpacity'), uGlow: gl.getUniformLocation(pm, 'uGlow'), uTime: gl.getUniformLocation(pm, 'uTime'),
      uClipOn: gl.getUniformLocation(pm, 'uClipOn'), uClipX: gl.getUniformLocation(pm, 'uClipX'), uFlat: gl.getUniformLocation(pm, 'uFlat')
    } : null;
    this.pPick = pp ? {
      prog: pp, aPos: gl.getAttribLocation(pp, 'aPos'), uModel: gl.getUniformLocation(pp, 'uModel'),
      uVP: gl.getUniformLocation(pp, 'uVP'), uId: gl.getUniformLocation(pp, 'uId'),
      uClipOn: gl.getUniformLocation(pp, 'uClipOn'), uClipX: gl.getUniformLocation(pp, 'uClipX')
    } : null;
    if (!this.pMain || !this.pPick) { if (opts.onError) opts.onError('Не удалось запустить WebGL'); return; }

    this.model = null; this.parts = []; this.selected = -1; this.labels = [];
    this.labelsHidden = false;
    /* точка вращения: «дом» (центр модели) и цель для плавного pivot-зума */
    this.homeTarget = [0, 0, 0]; this.goalTarget = [0, 0, 0]; this.minCamR = 1;
    this.time = 0; this.last = 0; this.raf = null;
    this.explode = 0; this.explodeGoal = 0;
    this.autoRotate = true; this.dragging = false;
    /* волна 3: скорость/пауза, инерция и двойной тап, каркас, разрез, подсветка наведением */
    this.speed = 1; this.paused = false;
    this.idleAmt = 0; this.lastInteract = performance.now();
    this.spinVel = 0; this._dragVel = 0; this._lastMoveT = 0;
    this._lastTap = 0; this._lastTapX = 0; this._lastTapY = 0;
    this.wireframe = false;
    this.clipOn = 0; this.clipX = 0; this.clipRange = [0, 0];
    this.hoverIndex = -1; this.hoverAlpha = 0; this._hoverT = 0;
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
    /* п.150: resize — passive-слушатель с rAF-батчингом (не чаще одного раза на кадр) */
    window.addEventListener('resize', function () {
      if (self._resizeRaf) return;
      self._resizeRaf = requestAnimationFrame(function () { self._resizeRaf = null; self.resize(); });
    }, { passive: true });
    /* рендер стартует только когда канвас в зоне видимости и вкладка активна */
    if (this.inView && this.pageVisible) this.start();
  }

  Renderer.prototype._bindEvents = function () {
    var c = this.canvas, self = this;
    c.addEventListener('pointerdown', function (e) {
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      try { c.setPointerCapture(e.pointerId); } catch (err) {}
      self.pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
      self._touch();
      self.hoverIndex = -1;
      /* три пальца — сброс вида (п.61) */
      if (self.pointers.size === 3) {
        self.resetView();
        self.gesture = { type: 'drag', moved: 99, startT: 0 };
        return;
      }
      if (self.pointers.size === 1) {
        self.gesture = { type: 'drag', x: e.clientX, y: e.clientY, moved: 0, startT: performance.now() };
        self.dragging = true;
      } else if (self.pointers.size === 2) {
        self.gesture = { type: 'pinch', dist: self._pinchDist() || 1, moved: 99 };
      }
    });
    c.addEventListener('pointermove', function (e) {
      var p = self.pointers.get(e.pointerId);
      if (!p) {
        /* курсор без кнопки — мягкая подсветка части под ним (п.55) */
        if (e.pointerType === 'mouse' && !self.dragging) self._hoverMove(e);
        return;
      }
      var dx = e.clientX - p.x, dy = e.clientY - p.y;
      p.x = e.clientX; p.y = e.clientY;
      if (self.gesture && self.gesture.type === 'pinch' && self.pointers.size >= 2) {
        var nd = self._pinchDist();
        if (nd > 4 && self.gesture.dist > 0) {
          /* pivot-зум щипком: точка между пальцами остаётся на месте */
          var vals = Array.from(self.pointers.values());
          var rct = c.getBoundingClientRect();
          var mx = (vals[0].x + vals[1].x) / 2 - rct.left;
          var my = (vals[0].y + vals[1].y) / 2 - rct.top;
          self.zoomAt(mx, my, self.gesture.dist / nd);
        }
        self.gesture.dist = nd;
        return;
      }
      if (self.pointers.size === 1 && self.gesture && self.gesture.type === 'drag') {
        self.goal.yaw -= dx * 0.008;
        self.goal.pitch += dy * 0.006;
        self.goal.pitch = Math.max(-1.15, Math.min(1.15, self.goal.pitch));
        self.gesture.moved += Math.abs(dx) + Math.abs(dy);
        /* скорость перетаскивания — для инерции после отпускания (п.59) */
        var nowT = e.timeStamp || performance.now();
        if (self._lastMoveT && nowT - self._lastMoveT > 2) {
          var inst = (-dx * 0.008) / (nowT - self._lastMoveT) * 16.7;
          self._dragVel = self._dragVel * 0.35 + inst * 0.65;
        }
        self._lastMoveT = nowT;
      }
    });
    function end(e) {
      if (!self.pointers.has(e.pointerId)) return;
      self.pointers.delete(e.pointerId);
      if (self.pointers.size === 0) {
        var g = self.gesture;
        self.gesture = null; self.dragging = false;
        /* инерция: после заметного перетаскивания вращение затухает (п.59) */
        self.spinVel = (g && g.type === 'drag' && g.moved >= 9)
          ? Math.max(-0.3, Math.min(0.3, self._dragVel || 0)) : 0;
        self._dragVel = 0; self._lastMoveT = 0;
        if (g && g.type === 'drag' && g.moved < 9 && performance.now() - g.startT < 700) {
          var rect = c.getBoundingClientRect();
          var tx = e.clientX - rect.left, ty = e.clientY - rect.top;
          var nowMs = performance.now();
          /* двойной тап — зум к точке, без выбора части (п.60) */
          if (self._lastTap && nowMs - self._lastTap < 320 && Math.hypot(tx - self._lastTapX, ty - self._lastTapY) < 32) {
            self._lastTap = 0;
            self.zoomAt(tx, ty, 1 / 1.6);
          } else {
            self._lastTap = nowMs; self._lastTapX = tx; self._lastTapY = ty;
            self.pickAt(tx, ty);
          }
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
      self._touch();
      /* pivot-зум колесом: точка под курсором остаётся на месте */
      var rect = c.getBoundingClientRect();
      self.zoomAt(e.clientX - rect.left, e.clientY - rect.top, Math.exp(e.deltaY * 0.0012));
    }, { passive: false });
    c.addEventListener('contextmenu', function (e) { e.preventDefault(); });
    c.addEventListener('pointerleave', function () { self.hoverIndex = -1; });
  };

  /* отметка взаимодействия: сбрасывает таймер автовращения (п.43) */
  Renderer.prototype._touch = function () { this.lastInteract = performance.now(); };

  /* подсветка наведения — не чаще раза в 120мс, только мышь (п.55) */
  Renderer.prototype._hoverMove = function (e) {
    var now = performance.now();
    if (now - this._hoverT < 120) return;
    this._hoverT = now;
    var rect = this.canvas.getBoundingClientRect();
    this.pickAt(e.clientX - rect.left, e.clientY - rect.top, true);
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
    this.goal.zoom = Math.max(0.32, Math.min(2.4, this.goal.zoom));
  };

  /* pivot-зум: точка под курсором/пальцами остаётся на месте —
     считаем луч через пиксель и двигаем цель пропорционально смене дистанции */
  Renderer.prototype._pivotAt = function (cssX, cssY) {
    if (!this.vp || !this.cssW || !this.cssH) return null;
    var nx = (cssX / this.cssW) * 2 - 1, ny = 1 - (cssY / this.cssH) * 2;
    var inv = m4Invert(this.vp);
    if (!inv) return null;
    function unproj(z) {
      var v = [
        nx * inv[0] + ny * inv[4] + z * inv[8] + inv[12],
        nx * inv[1] + ny * inv[5] + z * inv[9] + inv[13],
        nx * inv[2] + ny * inv[6] + z * inv[10] + inv[14],
        nx * inv[3] + ny * inv[7] + z * inv[11] + inv[15]
      ];
      var w = v[3] || 1e-6;
      return [v[0] / w, v[1] / w, v[2] / w];
    }
    var p0 = unproj(-1), p1 = unproj(1);
    var d = norm3(sub3(p1, p0));
    var n = norm3(sub3(this.eye, this.target));
    var den = dot3(d, n);
    if (Math.abs(den) < 1e-6) return null;
    var t = dot3(sub3(this.target, p0), n) / den;
    if (t < 0 || t > 400) return null;
    return [p0[0] + d[0] * t, p0[1] + d[1] * t, p0[2] + d[2] * t];
  };
  Renderer.prototype.zoomAt = function (cssX, cssY, factor) {
    var oz = this.goal.zoom;
    var nz = Math.max(0.32, Math.min(2.4, oz * factor));
    if (nz === oz) return;
    var s = nz / oz;
    var q = this._pivotAt(cssX, cssY);
    if (q) {
      this.goalTarget = [
        this.goalTarget[0] + (q[0] - this.goalTarget[0]) * (1 - s),
        this.goalTarget[1] + (q[1] - this.goalTarget[1]) * (1 - s),
        this.goalTarget[2] + (q[2] - this.goalTarget[2]) * (1 - s)
      ];
    }
    this.goal.zoom = nz;
  };

  Renderer.prototype.resize = function () {
    var rect = this.canvas.getBoundingClientRect();
    if (rect.width < 2 || rect.height < 2) return;
    /* п.156: при включённом режиме производительности DPR снижен до 1.0 (см. tick).
       п.231: DPR ограничен 1.5, а не натуральным значением (на телефонах бывает 3–4):
       выше 1.5 разрешение буфера растёт квадратично (w*dpr × h*dpr фрагментов),
       а заметной глазу разницы на маленьких моделях нет — зато филлрейт экономится
       в 2–7 раз на слабых устройствах. */
    var dpr = this.dprOverride || Math.min(window.devicePixelRatio || 1, 1.5);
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
    /* радиус модели (примерно): ближе этого к центру камеру не пускаем */
    this.minCamR = Math.max(0.4, this.baseDist * t * 0.92);
  };

  Renderer.prototype.disposeParts = function () {
    var gl = this.gl;
    for (var i = 0; i < this.parts.length; i++) {
      var b = this.parts[i].buf;
      if (!b) continue;
      gl.deleteBuffer(b.pos); gl.deleteBuffer(b.nor); gl.deleteBuffer(b.col); gl.deleteBuffer(b.idx);
      if (b.edges) gl.deleteBuffer(b.edges);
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
        /* видимость (изоляция/пресеты): плавный fade через visAlpha */
        visGoal: 1, visAlpha: 1, bounds: null,
        /* п.72: плавная прозрачность (рентген кожи) — цель, к которой тянется opacity */
        opacityGoal: def.opacity === undefined ? 1 : def.opacity,
        buf: createPartBuffers(gl, def.builder),
        mat: new Float32Array(16), nm: new Float32Array(9), anchorWorld: [0, 0, 0]
      };
      return rt;
    });
    var cam = model.camera || {};
    this.target = (cam.target || [0, 0, 0]).slice();
    this.homeTarget = this.target.slice();
    this.goalTarget = this.target.slice();
    this.defGoal = { yaw: cam.yaw || 0, pitch: cam.pitch === undefined ? 0.2 : cam.pitch, zoom: cam.zoom || 1 };
    this.goal.yaw = this.defGoal.yaw; this.goal.pitch = this.defGoal.pitch; this.goal.zoom = this.defGoal.zoom;
    this.view.yaw = this.defGoal.yaw; this.view.pitch = this.defGoal.pitch; this.view.zoom = this.defGoal.zoom;
    this.explode = 0; this.explodeGoal = 0;
    /* диапазон по X для разреза (п.47) + сброс временных состояний наведения/инерции */
    var minX = Infinity, maxX = -Infinity, vk, bp;
    for (vk = 0; vk < partDefs.length; vk++) {
      bp = partDefs[vk].builder && partDefs[vk].builder.pos;
      if (!bp) continue;
      for (var pk = 0; pk < bp.length; pk += 9) {
        if (bp[pk] < minX) minX = bp[pk];
        if (bp[pk] > maxX) maxX = bp[pk];
      }
    }
    this.clipRange = minX < maxX ? [minX, maxX] : [0, 0];
    this.clipOn = 0; this.hoverIndex = -1; this.hoverAlpha = 0; this.spinVel = 0;
    this._visDirty = true;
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
  /* п.171: шаг вращения с клавиатуры — тот же clamp, что у перетаскивания */
  Renderer.prototype.nudgeYaw = function (d) { this.goal.yaw += d; this.lastInteract = performance.now(); };
  Renderer.prototype.nudgePitch = function (d) {
    this.goal.pitch = Math.max(-1.15, Math.min(1.15, this.goal.pitch + d));
    this.lastInteract = performance.now();
  };
  Renderer.prototype.setExplode = function (v) { this.explodeGoal = Math.max(0, Math.min(1, v)); };

  /* ---------- видимость частей: изоляция и пресеты-фильтры ---------- */
  Renderer.prototype.setPartVisible = function (index, visible) {
    var rt = this.parts[index];
    if (!rt) return;
    rt.visGoal = visible ? 1 : 0;
    this._visDirty = true;
  };
  /* п.72: целевая прозрачность части — рендер плавно тянется к ней каждый кадр */
  Renderer.prototype.setPartOpacityGoal = function (id, v) {
    for (var i = 0; i < this.parts.length; i++) {
      if (this.parts[i].def.id === id) { this.parts[i].opacityGoal = Math.max(0, Math.min(1, v)); }
    }
  };
  Renderer.prototype.showAllParts = function () {
    for (var i = 0; i < this.parts.length; i++) this.setPartVisible(i, true);
  };
  Renderer.prototype.showOnlyParts = function (indices) {
    var set = {};
    for (var s = 0; s < (indices || []).length; s++) set[indices[s]] = 1;
    for (var i = 0; i < this.parts.length; i++) this.setPartVisible(i, !!set[i]);
  };
  Renderer.prototype.showOnlyPartIds = function (ids) {
    var set = {};
    for (var s = 0; s < (ids || []).length; s++) set[ids[s]] = 1;
    for (var i = 0; i < this.parts.length; i++) this.setPartVisible(i, !!set[this.parts[i].def.id]);
  };
  /* радиус видимой области модели вокруг «дома» — для запрета въезда камеры в меши */
  Renderer.prototype._updateVisRadius = function () {
    var r = 0, i, rt;
    for (i = 0; i < this.parts.length; i++) {
      rt = this.parts[i];
      if (rt.visGoal < 0.5) continue;
      var b = this._partBounds(rt);
      if (!b) continue;
      var m = m4Compose(rt.pos, rt.rot, rt.scale);
      var cc = transformPoint(m, b.center);
      var d = Math.hypot(cc[0] - this.homeTarget[0], cc[1] - this.homeTarget[1], cc[2] - this.homeTarget[2]) + b.radius;
      if (d > r) r = d;
    }
    this.visRadius = r || this.minCamR;
    this._visDirty = false;
  };

  /* bounding box части — лениво, по вершинам меша (каждый 4-й) */
  Renderer.prototype._partBounds = function (rt) {
    if (rt.bounds) return rt.bounds;
    var posA = rt.def && rt.def.builder && rt.def.builder.pos;
    if (!posA || !posA.length) return null;
    var min = [1e9, 1e9, 1e9], max = [-1e9, -1e9, -1e9], i, k;
    for (i = 0; i < posA.length; i += 12) {
      for (k = 0; k < 3; k++) {
        var v = posA[i + k];
        if (v < min[k]) min[k] = v;
        if (v > max[k]) max[k] = v;
      }
    }
    var center = [(min[0] + max[0]) / 2, (min[1] + max[1]) / 2, (min[2] + max[2]) / 2];
    var radius = 0;
    for (i = 0; i < 8; i++) {
      var cx = (i & 1) ? max[0] : min[0], cy = (i & 2) ? max[1] : min[1], cz = (i & 4) ? max[2] : min[2];
      var d = Math.hypot(cx - center[0], cy - center[1], cz - center[2]);
      if (d > radius) radius = d;
    }
    rt.bounds = { center: center, radius: Math.max(radius, 0.05) };
    return rt.bounds;
  };
  /* плавный подлёт камеры к выбранной части (fit-to-bounds) */
  Renderer.prototype.fitToPart = function (index) {
    var rt = this.parts[index];
    if (!rt) return;
    var b = this._partBounds(rt);
    if (!b) return;
    var m = m4Compose(rt.pos, rt.rot, rt.scale);
    var c = transformPoint(m, b.center);
    c[0] += rt.explode[0] * this.explodeGoal;
    c[1] += rt.explode[1] * this.explodeGoal;
    c[2] += rt.explode[2] * this.explodeGoal;
    this.goalTarget = c;
    var cam = (this.model && this.model.camera) || {};
    var ez = cam.explodeZoom === undefined ? 0.30 : cam.explodeZoom;
    var need = (b.radius / Math.tan(this.fov / 2)) * 1.3 * (1 + this.explodeGoal * ez);
    this.goal.zoom = Math.max(0.32, Math.min(2.4, need / (this.baseDist || 1)));
    /* на широком канвасе уводим часть влево от центра, чтобы карточка её не закрывала */
    var dist = this.baseDist * this.goal.zoom;
    if (this.cssW > 560 && dist > 0) {
      var yaw = this.goal.yaw, pitch = this.goal.pitch;
      var dir = [Math.cos(pitch) * Math.sin(yaw), Math.sin(pitch), Math.cos(pitch) * Math.cos(yaw)];
      var rl = Math.hypot(dir[2], -dir[0]) || 1;
      var visW = 2 * Math.tan(this.fov / 2) * this.aspect * dist;
      var shift = visW * 0.28;
      c[0] += (dir[2] / rl) * shift;
      c[2] += (-dir[0] / rl) * shift;
    }
  };
  Renderer.prototype.zoomBy = function (factor) { this.goal.zoom = Math.max(0.32, Math.min(2.4, this.goal.zoom * factor)); };
  Renderer.prototype.resetView = function () {
    var g = this.defGoal, yaw = g.yaw;
    this.spinVel = 0;
    while (yaw - this.view.yaw > PI) yaw -= 2 * PI;
    while (yaw - this.view.yaw < -PI) yaw += 2 * PI;
    this.goal.yaw = yaw; this.goal.pitch = g.pitch; this.goal.zoom = g.zoom;
    this.goalTarget = this.homeTarget.slice();
  };

  /* ---------- волна 3: пресеты ракурса, скриншот, пауза/скорость/шаг, каркас, разрез ---------- */
  /* плавный перелёт камеры (п.41): голы по кратчайшей дуге, ease — штатная экспонента updateCamera */
  Renderer.prototype.flyTo = function (opts) {
    opts = opts || {};
    var d = this.defGoal;
    var yaw = opts.yaw !== undefined ? opts.yaw : d.yaw;
    while (yaw - this.view.yaw > PI) yaw -= 2 * PI;
    while (yaw - this.view.yaw < -PI) yaw += 2 * PI;
    this.goal.yaw = yaw;
    this.goal.pitch = Math.max(-1.15, Math.min(1.15, opts.pitch !== undefined ? opts.pitch : d.pitch));
    this.goal.zoom = Math.max(0.32, Math.min(2.4, opts.zoom !== undefined ? opts.zoom : d.zoom));
    if (opts.target) this.goalTarget = opts.target.slice();
    else this.goalTarget = this.homeTarget.slice();
    this.spinVel = 0;
    this._touch();
  };
  /* скриншот кадра (п.44): принудительный рендер перед снятием — буфер не затирается */
  Renderer.prototype.snapshot = function (cb) {
    if (!this.gl || !this.model) { cb(null); return; }
    this.updateCamera(0);
    this.updateMatrices();
    this.render();
    this.canvas.toBlob(cb, 'image/png');
  };
  Renderer.prototype.setSpeed = function (v) { this.speed = Math.max(0.1, Math.min(4, v || 1)); };
  Renderer.prototype.setPaused = function (v) { this.paused = !!v; };
  /* шаг по времени анимации (п.53) — при паузе */
  Renderer.prototype.stepTime = function (sec) { this.time += sec; };
  Renderer.prototype.setWireframe = function (v) { this.wireframe = !!v; };
  /* разрез по вертикальной плоскости (п.47): t 0..1, 0 — выкл */
  Renderer.prototype.setClip = function (t01) {
    if (!t01 || t01 <= 0 || this.clipRange[1] - this.clipRange[0] < 1e-6) { this.clipOn = 0; return; }
    this.clipOn = 1;
    this.clipX = this.clipRange[0] + t01 * (this.clipRange[1] - this.clipRange[0]);
  };

  Renderer.prototype.updateCamera = function (dt) {
    /* автовращение по бездействию (п.43): после 8с покоя — плавный разгон, касание — затухание ~1с */
    var idleGoal = (this.autoRotate && !this.dragging && this.pointers.size === 0 && performance.now() - this.lastInteract > 8000) ? 1 : 0;
    this.idleAmt += (idleGoal - this.idleAmt) * (1 - Math.exp(-dt));
    if (this.idleAmt > 0.004) this.goal.yaw += dt * 0.22 * this.idleAmt;
    /* инерция после отпускания (п.59): затухание ~0.95 за кадр (60fps) */
    if (!this.dragging && Math.abs(this.spinVel) > 1e-4) {
      this.goal.yaw += this.spinVel;
      this.spinVel *= Math.pow(0.95, dt * 60);
    }
    var k = 1 - Math.exp(-dt * 9);
    this.view.yaw += (this.goal.yaw - this.view.yaw) * k;
    this.view.pitch += (this.goal.pitch - this.view.pitch) * k;
    this.view.zoom += (this.goal.zoom - this.view.zoom) * k;
    this.explode += (this.explodeGoal - this.explode) * (1 - Math.exp(-dt * 8));
    /* точка вращения плавно догоняет цель pivot-зума */
    this.target[0] += (this.goalTarget[0] - this.target[0]) * k;
    this.target[1] += (this.goalTarget[1] - this.target[1]) * k;
    this.target[2] += (this.goalTarget[2] - this.target[2]) * k;
    var cam = (this.model && this.model.camera) || {};
    var ez = cam.explodeZoom === undefined ? 0.30 : cam.explodeZoom;
    var dist = this.baseDist * this.view.zoom * (1 + this.explode * ez);
    /* не пускаем камеру внутрь видимой модели: цель не дальше dist - visRadius*0.85 от «дома» */
    if (this._visDirty || this.visRadius === undefined) this._updateVisRadius();
    var maxOff = Math.max(0, dist - Math.max(this.visRadius * 0.85, 0.3));
    this._clampTarget(this.target, maxOff);
    this._clampTarget(this.goalTarget, maxOff);
    var cp = Math.cos(this.view.pitch), sp = Math.sin(this.view.pitch);
    this.eye = [
      this.target[0] + dist * cp * Math.sin(this.view.yaw),
      this.target[1] + dist * sp,
      this.target[2] + dist * cp * Math.cos(this.view.yaw)
    ];
  };

  /* цель вращения не дальше maxOff от «дома» — иначе камера заезжает внутрь мешей */
  Renderer.prototype._clampTarget = function (t, maxOff) {
    var dx = t[0] - this.homeTarget[0], dy = t[1] - this.homeTarget[1], dz = t[2] - this.homeTarget[2];
    var l = Math.hypot(dx, dy, dz);
    if (l > maxOff && l > 0) {
      var f = maxOff / l;
      t[0] = this.homeTarget[0] + dx * f;
      t[1] = this.homeTarget[1] + dy * f;
      t[2] = this.homeTarget[2] + dz * f;
    }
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
    /* п.156: окно наблюдения FPS — первые 5 с активного рендера */
    if (this._fpsRealMs === undefined) {
      this._fpsFrames = 0; this._fpsRealMs = 0; this._fpsDone = false;
      this.dprOverride = 0; this._perfMode = false;
      this.debugPerf = location.search.indexOf('debug=perf') >= 0;
    }
    function tick(now) {
      self.raf = requestAnimationFrame(tick);
      var realMs = now - self.last;
      var dt = Math.min(realMs / 1000, 0.05);
      if (dt < 0) dt = 0;
      self.last = now;
      /* п.156: FPS-адаптация. Считаем реальные дельты кадров, пока модель реально рендерится.
         Срабатывание — только на настоящем железе: headless/автоматизированные браузеры
         (navigator.webdriver) исключены, там ритм rAF отражает не скорость GPU. */
      if (self.model && !self.paused && !self._fpsDone) {
        /* паузы > 1 с (сворачивание вкладки, остановка рендера) — не рендер: не портим среднее */
        if (realMs < 1000) {
          self._fpsFrames++;
          self._fpsRealMs += realMs;
        }
        if (self._fpsRealMs >= 5000) {
          self._fpsDone = true;
          var avgFps = self._fpsFrames / (self._fpsRealMs / 1000);
          if (self.debugPerf) console.log('[perf] средний FPS за первые 5 с рендера: ' + avgFps.toFixed(1) + ' (webdriver: ' + !!navigator.webdriver + ')');
          if (avgFps < 30 && avgFps > 0 && !navigator.webdriver) {
            self._perfMode = true;
            self.dprOverride = 1.0;
            self.resize();
            try { window.dispatchEvent(new CustomEvent('biolab:perfmode', { detail: { fps: Math.round(avgFps) } })); } catch (err) {}
          }
        }
      }
      /* пауза (п.52) и множитель скорости (п.51): камера живёт, время анимаций — нет */
      if (!self.paused) self.time += dt * (self.speed || 1);
      if (!self.model) return;
      self.updateCamera(dt);
      if (self.model.animate) self.model.animate(self.parts, self.time, self.explode);
      /* лёгкое парение: медленный bob всей модели по Y (3-4px на экране) */
      var bob = Math.sin(self.time * 0.9 + self.bobPhase) * 0.022;
      for (var bi = 0; bi < self.parts.length; bi++) self.parts[bi].bobY = bob;
      /* плавный fade видимости частей (~200 мс) — для изоляции и пресетов */
      var fadeK = 1 - Math.exp(-dt * 16);
      for (var fi = 0; fi < self.parts.length; fi++) {
        var frt = self.parts[fi];
        frt.visAlpha += (frt.visGoal - frt.visAlpha) * fadeK;
        /* плавная прозрачность (п.72) */
        if (frt.opacityGoal !== undefined && frt.opacityGoal !== frt.opacity) {
          frt.opacity += (frt.opacityGoal - frt.opacity) * fadeK;
        }
      }
      /* мягкое затухание подсветки наведения (п.55) */
      self.hoverAlpha += ((self.hoverIndex >= 0 ? 1 : 0) - self.hoverAlpha) * (1 - Math.exp(-dt * 8));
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
    gl.uniform1f(p.uClipOn, this.clipOn); gl.uniform1f(p.uClipX, this.clipX); gl.uniform1f(p.uFlat, 0);

    var i, rt;
    var blend = [];
    for (i = 0; i < this.parts.length; i++) {
      rt = this.parts[i];
      if (rt.visAlpha <= 0.01) continue; /* полностью скрытая часть */
      if (!rt.transparent && rt.visAlpha > 0.985) { this._drawPart(rt, false); }
      else blend.push(rt); /* прозрачные и догасающие — в проход с блендингом */
    }
    blend.sort(function (a, b) {
      var da = Math.hypot(a.anchorWorld[0] - self.eye[0], a.anchorWorld[1] - self.eye[1], a.anchorWorld[2] - self.eye[2]);
      var db = Math.hypot(b.anchorWorld[0] - self.eye[0], b.anchorWorld[1] - self.eye[1], b.anchorWorld[2] - self.eye[2]);
      return db - da;
    });
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false);
    for (i = 0; i < blend.length; i++) this._drawPart(blend[i], true);
    gl.depthMask(true); gl.disable(gl.BLEND);
    gl.disableVertexAttribArray(p.aNor); gl.disableVertexAttribArray(p.aCol);

    /* каркасный проход (п.46): линии рёбер поверх призрачной заливки */
    if (this.wireframe) this._drawWireframe();

    this._updateLabels();
  };

  /* линии рёбер: уникальные рёбра треугольников, лениво при первом включении каркаса */
  Renderer.prototype._buildEdgeBuffer = function (rt) {
    var gl = this.gl;
    var src = rt.def && rt.def.builder && rt.def.builder.idx;
    if (!src || !src.length) { rt.buf.edges = null; return; }
    var seen = new Set(), out = [], i, k;
    for (i = 0; i < src.length; i += 3) {
      var a = src[i], b = src[i + 1], c = src[i + 2];
      k = a < b ? a * 33554432 + b : b * 33554432 + a;
      if (!seen.has(k)) { seen.add(k); out.push(a, b); }
      k = b < c ? b * 33554432 + c : c * 33554432 + b;
      if (!seen.has(k)) { seen.add(k); out.push(b, c); }
      k = c < a ? c * 33554432 + a : a * 33554432 + c;
      if (!seen.has(k)) { seen.add(k); out.push(c, a); }
    }
    var maxI = 0;
    for (i = 0; i < out.length; i++) if (out[i] > maxI) maxI = out[i];
    var o = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, o);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, maxI > 65535 ? new Uint32Array(out) : new Uint16Array(out), gl.STATIC_DRAW);
    rt.buf.edges = o; rt.buf.edgeCount = out.length;
  };

  Renderer.prototype._drawWireframe = function () {
    var gl = this.gl, p = this.pMain;
    gl.uniform1f(p.uFlat, 1);
    gl.uniform1f(p.uDim, 1);
    /* линии лежат на своих треугольниках: без LEQUAL они отбрасываются по глубине */
    gl.depthFunc(gl.LEQUAL);
    gl.enable(gl.BLEND); gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    for (var i = 0; i < this.parts.length; i++) {
      var rt = this.parts[i];
      if (rt.visAlpha <= 0.01) continue;
      if (rt.buf.edges === undefined) this._buildEdgeBuffer(rt);
      if (!rt.buf.edges) continue;
      gl.uniform1f(p.uOpacity, Math.min(1, rt.opacity * rt.visAlpha + 0.1));
      this._bindPart(rt, false);
      /* рисуем именно по буферу рёбер — _bindPart привязывает треугольные индексы */
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, rt.buf.edges);
      gl.drawElements(gl.LINES, rt.buf.edgeCount, rt.buf.big ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, 0);
    }
    gl.uniform1f(p.uFlat, 0);
    gl.disable(gl.BLEND);
    gl.depthFunc(gl.LESS);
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
    /* в каркасе заливка — призрачная, линии — главный слой */
    if (this.wireframe) dim = Math.min(dim, 0.3);
    /* подсветка наведения (п.55): мягкий подъём яркости с затуханием */
    if (this.hoverAlpha > 0.02 && rt.index === this.hoverIndex) hi = Math.max(hi, 0.3 * this.hoverAlpha);
    /* подсветка — цветом самой части, не белым */
    var hc = C(def.color || '#7cf29b');
    gl.uniform3f(p.uHiColor, hc[0], hc[1], hc[2]);
    gl.uniform1f(p.uHi, hi); gl.uniform1f(p.uDim, dim);
    gl.uniform1f(p.uOpacity, rt.opacity * rt.visAlpha); gl.uniform1f(p.uGlow, glow);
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

  Renderer.prototype.pickAt = function (cssX, cssY, silent) {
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
    gl.uniform1f(p.uClipOn, this.clipOn); gl.uniform1f(p.uClipX, this.clipX);
    var pMain = this.pMain;
    gl.disableVertexAttribArray(pMain.aNor); gl.disableVertexAttribArray(pMain.aCol);
    var i, rt;
    gl.disable(gl.DEPTH_TEST); gl.depthMask(false);
    for (i = 0; i < this.parts.length; i++) {
      rt = this.parts[i];
      if (rt.visAlpha < 0.5) continue; /* скрытые части не пикаем */
      if (rt.transparent && rt.pickable) this._drawPick(rt);
    }
    gl.enable(gl.DEPTH_TEST); gl.depthMask(true);
    for (i = 0; i < this.parts.length; i++) {
      rt = this.parts[i];
      if (rt.visAlpha < 0.5) continue;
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
    /* silent — только подсветка наведения, без выбора части */
    if (silent) { this.hoverIndex = (idx >= 0 && idx < this.parts.length) ? idx : -1; return; }
    if (idx >= 0 && idx < this.parts.length) this.select(idx, true);
    else this.select(-1, true);
  };

  /* подписи: сдвигаем от центра модели к краю детали, чтобы не перекрывать её */
  /* линии-выноски подписей (п.74): тонкая линия от точки на теле к бейджу.
    Отдельный canvas внутри labels-layer, за бейджами; рисуется только когда
    подписи включены — тот же тумблер остаётся единственным источником. */
  Renderer.prototype._drawLabelLeaders = function (segs) {
    if (!this.labelsEl || !segs.length) return;
    var lc = this.labelsEl.querySelector('.labels-leader');
    if (!lc) {
      lc = document.createElement('canvas');
      lc.className = 'labels-leader';
      lc.setAttribute('aria-hidden', 'true');
      this.labelsEl.insertBefore(lc, this.labelsEl.firstChild);
    }
    var w = this.cssW, h = this.cssH;
    if (lc.width !== w || lc.height !== h) { lc.width = w; lc.height = h; }
    var ctx = lc.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, w, h);
    /* цвет — CSS-переменная темы; перечитываем изредка, не каждый кадр */
    this._leaderTick = (this._leaderTick || 0) + 1;
    if (!this._leaderColor || this._leaderTick % 90 === 1) {
      this._leaderColor = getComputedStyle(this.labelsEl).getPropertyValue('--leader-line').trim() || 'rgba(42,54,72,.35)';
    }
    ctx.strokeStyle = this._leaderColor;
    ctx.lineWidth = 1;
    ctx.beginPath();
    for (var i = 0; i < segs.length; i++) {
      var s = segs[i];
      var dx = s.x2 - s.x1, dy = s.y2 - s.y1;
      var len = Math.hypot(dx, dy);
      if (len < 14) continue; /* бейдж и так рядом с точкой — линия не нужна */
      var cut = Math.min(len - 6, 16); /* не заводим линию под бейдж */
      var k = (len - cut) / len;
      ctx.moveTo(s.x1, s.y1);
      ctx.lineTo(s.x1 + dx * k, s.y1 + dy * k);
    }
    ctx.stroke();
  };

  /* очистка выносок — чтобы при выключении тумблера не оставался старый кадр линий */
  Renderer.prototype._clearLabelLeaders = function () {
    if (!this.labelsEl) return;
    var lc = this.labelsEl.querySelector('.labels-leader');
    if (lc && lc.width) lc.getContext('2d').clearRect(0, 0, lc.width, lc.height);
  };

  Renderer.prototype._updateLabels = function () {
    if (!this.labelsEl || this.labelsHidden) { this._clearLabelLeaders(); return; }
    var w = this.cssW, h = this.cssH;
    var cx = w / 2, cy = h / 2;
    var segs = [];
    for (var i = 0; i < this.labels.length; i++) {
      var lb = this.labels[i], rt = lb.rt;
      if (rt.visAlpha < 0.5) { lb.el.style.display = 'none'; continue; }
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
        if (push > 2) segs.push({ x1: pr.x, y1: pr.y, x2: lx, y2: ly });
      }
    }
    this._drawLabelLeaders(segs);
  };

  global.BioEngine = {
    P: P, MeshBuilder: MeshBuilder, C: C, mixC: mixC, shadeC: shadeC, Renderer: Renderer,
    math: { norm3: norm3, cross3: cross3, sub3: sub3, dot3: dot3, m4Compose: m4Compose, m4Mul: m4Mul, m4Invert: m4Invert, m4LookAt: m4LookAt, m4Perspective: m4Perspective, normalMat3: normalMat3, transformPoint: transformPoint, applyMat3: applyMat3, project: project }
  };
})(window);
