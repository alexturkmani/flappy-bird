/* The camera: draws the scene in high dynamic range, then adds lens blur, sunbeams, haze, glow, a colour grade and film grain,
   and sharpens the result up to the full size of the screen. */
{
  const T = THREE;
  const vertexShader = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  const pass = (fragmentShader, uniforms, extra) => new T.ShaderMaterial({ vertexShader, fragmentShader: 'varying vec2 vUv;\n' + fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...extra });
  const V = v => ({ value: v }), LEVELS = 5;
  /* beams, haze: how much. glow: the colour of light in the air. dark, light: tints for the two ends of the picture. rich: colour strength. gain: exposure. */
  const GRADES = {
    meadow: { beams: 0.3, haze: 0.22, glow: [1, 0.86, 0.6], dark: [-0.012, 0.004, 0.022], light: [1.05, 1.0, 0.92], rich: 1.16 },
    canyon: { beams: 0.34, haze: 0.3, glow: [1, 0.72, 0.42], dark: [-0.01, 0.008, 0.03], light: [1.07, 0.99, 0.88], rich: 1.14 },
    snow: { beams: 0.36, haze: 0.3, glow: [1, 0.92, 0.82], dark: [-0.01, 0.006, 0.024], light: [1.04, 1.0, 0.95], rich: 1.14 },
    city: { beams: 0, haze: 0.34, glow: [0.5, 0.36, 0.5], dark: [-0.002, 0.004, 0.022], light: [1.06, 1.0, 0.92], rich: 1.18, gain: 1.45 },
  };

  /* Air between the lens and the hills, brighter towards the sun. */
  const AIR = `uniform vec2 uNear, uSun; uniform vec3 uAir, uBeam; uniform float uHaze, uLevel, uAspect;
    float depthOf(float z){ return uNear.x * uNear.y / (uNear.y - z * (uNear.y - uNear.x)); }
    float sunny(){ vec2 s = (vUv - uSun) * vec2(uAspect, 1.0); return exp(-dot(s, s) * 0.55); }
    vec3 air(vec3 c, float d){ return mix(c, mix(uAir, uBeam * 1.3, sunny() * 0.45), uHaze * (1.0 - exp(-max(0.0, d - 26.0) / 60.0)) * (d > 300.0 ? mix(1.0, 0.2, smoothstep(0.02, 0.2, vUv.y - uLevel)) : 1.0)); }\n`;

  F3.Lens = class {
    constructor(gl) {
      this.gl = gl; this.scene = new T.Scene(); this.cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      this.quad = new T.Mesh(new T.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.scene.add(this.quad);
      this.focus = 20; this.blur = 0; this.rush = 0; this.look = GRADES.meadow; this.sunAt = new T.Vector2(-0.3, 1.2); this.v = new T.Vector3(); this.air = new T.Color(); this.beam = new T.Color();
      const white = new T.DataTexture(new Uint8Array(4), 1, 1); white.needsUpdate = true; this.none = white;
      const sky = this.veil = { uNear: V(new T.Vector2()), uSun: V(this.sunAt), uAir: V(this.air), uBeam: V(this.beam), uAspect: V(1), uHaze: V(0), uLevel: V(0.5) }; // shared by two passes
      this.half = pass(AIR + `uniform sampler2D tColour, tDepth; uniform float uFocus, uBlur, uDeep;
        void main(){ vec3 c = clamp(texture2D(tColour, vUv).rgb, vec3(0.0), vec3(24.0)); float d = depthOf(texture2D(tDepth, vUv).r);
          gl_FragColor = vec4(air(c, d), clamp(uBlur * sign(d - uFocus) * max(0.0, abs(d - uFocus) - uDeep) / d, -1.0, 1.0)); }`, { ...sky, tColour: V(null), tDepth: V(null), uFocus: V(20), uBlur: V(0), uDeep: V(1) });
      this.bokeh = pass(`uniform sampler2D tHalf; uniform vec2 uPixel; uniform float uRadius;
        const float N = float(TAPS - 1);
        void main(){ vec4 c = texture2D(tHalf, vUv); vec3 sum = c.rgb; float n = 1.0, own = abs(c.a), most = own;
          for (int i = 1; i < TAPS; i++) { float r = sqrt(float(i) / N), a = float(i) * 2.39996; vec4 s = texture2D(tHalf, vUv + vec2(cos(a), sin(a)) * r * uRadius * uPixel);
            float reach = s.a > c.a ? min(abs(s.a), own) : abs(s.a), w = smoothstep(r - 0.12, r + 0.04, reach); sum += s.rgb * w; n += w; if (s.a < 0.0) most = max(most, abs(s.a) * w); }
          gl_FragColor = vec4(sum / n, most); }`, { tHalf: V(null), uPixel: V(new T.Vector2()), uRadius: V(10) }, { defines: { TAPS: 30 } });
      this.down = pass(`uniform sampler2D t; uniform vec2 uPixel; uniform float uFirst;
        vec3 s(float x, float y){ vec3 c = texture2D(t, vUv + vec2(x, y) * uPixel).rgb; if (uFirst > 0.5) { c = min(c, vec3(24.0)); float l = max(c.r, max(c.g, c.b)); c *= max(0.0, l - 1.15) / max(l, 1e-3) / (1.0 + l * 0.06); } return c; }
        void main(){ gl_FragColor = vec4(s(0., 0.) * 0.25 + (s(-1., -1.) + s(1., -1.) + s(-1., 1.) + s(1., 1.)) * 0.125 + (s(-2., 0.) + s(2., 0.) + s(0., -2.) + s(0., 2.)) * 0.0625, 1.0); }`, { t: V(null), uPixel: V(new T.Vector2()), uFirst: V(0) });
      this.up = pass(`uniform sampler2D t; uniform vec2 uPixel;
        vec3 s(float x, float y){ return texture2D(t, vUv + vec2(x, y) * uPixel).rgb; }
        void main(){ gl_FragColor = vec4((s(0., 0.) * 4.0 + (s(-1., 0.) + s(1., 0.) + s(0., -1.) + s(0., 1.)) * 2.0 + s(-1., -1.) + s(1., -1.) + s(-1., 1.) + s(1., 1.)) / 16.0 * 0.85, 1.0); }`, { t: V(null), uPixel: V(new T.Vector2()) }, { blending: T.AdditiveBlending, transparent: true });
      /* Sunbeams: from every point, walk towards the sun and count how much bright sky is in the way. */
      this.rays = pass(`#define STEPS (FINE == 1 ? 20 : 10)
        uniform sampler2D tColour, tDepth; uniform vec2 uSun; uniform float uTime;
        void main(){ vec2 to = (uSun - vUv) * 0.62; float sum = 0.0, n = 0.0, j = fract(52.9829189 * fract(dot(gl_FragCoord.xy, vec2(0.06711056, 0.00583715)) + uTime));
          for (int i = 0; i < STEPS; i++) { float k = (float(i) + j) / float(STEPS), w = 1.0 - k * 0.6; vec2 p = vUv + to * k; n += w; if (p.x < 0.0 || p.x > 1.0 || p.y > 1.0) { sum += w * 0.45; continue; }
            float far = step(0.9985, texture2D(tDepth, p).r); if (far > 0.0) { vec3 c = texture2D(tColour, p).rgb; sum += w * min(1.6, dot(c, vec3(0.3, 0.5, 0.2)) * 0.85); } }
          gl_FragColor = vec4(vec3(sum / n), 1.0); }`, { tColour: V(null), tDepth: V(null), uSun: V(this.sunAt), uTime: V(0) }, { defines: { FINE: 1 } });
      this.final = pass(AIR + `uniform sampler2D tColour, tDepth, tBokeh, tGlow, tRays; uniform vec2 uPixel; uniform vec3 uDark, uLight; uniform float uDof, uTime, uRush, uSharp, uRich, uGain;
        float rnd(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        vec3 pack(vec3 c){ c = min(c, vec3(40.0)); return c / (1.0 + max(c.r, max(c.g, c.b))); }
        vec3 at(float x, float y){ return pack(texture2D(tColour, vUv + vec2(x, y) * uPixel).rgb); }
        void main(){ vec2 off = vUv - 0.5, q = off * vec2(min(uAspect, 1.9), 1.0); float rim = dot(q, q);
          /* sharpen without halos: never beyond the brightest or darkest neighbour */
          vec3 m = at(0., 0.), a = at(-1., 0.), b = at(1., 0.), d = at(0., -1.), e = at(0., 1.), lo = min(m, min(min(a, b), min(d, e))), hi = max(m, max(max(a, b), max(d, e)));
          vec3 c = clamp(m + (m * 4.0 - a - b - d - e) * uSharp, mix(m, lo, 0.8), mix(m, hi, 0.8)); c = c / max(1.0 - max(c.r, max(c.g, c.b)), 0.02);
          #if FINE
          vec2 split = off * rim * 0.0028; c.r += texture2D(tColour, vUv + split).r - texture2D(tColour, vUv).r; c.b += texture2D(tColour, vUv - split).b - texture2D(tColour, vUv).b; c = max(c, vec3(0.0));
          #endif
          c = air(c, depthOf(texture2D(tDepth, vUv).r));
          if (uDof > 0.5) { vec4 k = texture2D(tBokeh, vUv); c = mix(c, k.rgb, smoothstep(0.05, 0.22, k.a)); }
          if (uRush > 0.01) { float f = smoothstep(0.22, 0.95, rim) * uRush; vec3 s = c; for (int i = 1; i < 8; i++) s += min(texture2D(tColour, vUv - off * f * 0.013 * (float(i) + rnd(gl_FragCoord.xy + uTime) - 0.5)).rgb, vec3(12.0)); c = mix(c, s / 8.0, smoothstep(0.0, 0.15, f)); }
          float ray = texture2D(tRays, vUv).r; c += uBeam * ray * ray * (0.25 + sunny() * 0.55);
          c += texture2D(tGlow, vUv).rgb * 0.24;
          c *= 1.05 - 0.42 * smoothstep(0.08, 1.05, rim);
          c *= 0.8 * uGain; c = clamp((c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14), 0.0, 1.0); c = pow(c, vec3(1.0 / 2.2));
          c = mix(c, c * c * (3.0 - 2.0 * c), 0.26); float l = dot(c, vec3(0.2126, 0.7152, 0.0722));
          c = mix(vec3(l), c, uRich); c = c * mix(vec3(1.0), uLight, smoothstep(0.25, 0.95, l)) + uDark * (1.0 - l) * (1.0 - l);
          c += (rnd(gl_FragCoord.xy + fract(uTime) * 91.7) + rnd(gl_FragCoord.yx * 1.37 + fract(uTime * 1.3) * 57.1) - 1.0) * (0.02 * (1.0 - 0.6 * l) + 0.002);
          gl_FragColor = vec4(clamp(c, 0.0, 1.0), 1.0); }`, { tColour: V(null), tDepth: V(null), tBokeh: V(null), tGlow: V(null), tRays: V(null), ...sky, uPixel: V(new T.Vector2()), uDark: V(new T.Vector3()), uLight: V(new T.Vector3()), uDof: V(0), uTime: V(0), uRush: V(0), uSharp: V(0.2), uRich: V(1), uGain: V(1) }, { defines: { FINE: 1 } });
    }

    grade(id, light) {
      const g = this.look = GRADES[id], f = this.final.uniforms; this.air.setRGB(...light.haze); this.beam.setRGB(...g.glow).multiplyScalar(g.beams || 0.5);
      f.uDark.value.set(...g.dark); f.uLight.value.set(...g.light); this.veil.uHaze.value = g.haze; f.uRich.value = g.rich; f.uGain.value = g.gain || 1;
    }
    /* Where the sun is on the picture. Behind the camera, it is placed just outside the nearest edge. */
    aim(cam, sun) {
      const v = this.v.copy(sun.position).sub(sun.target.position).normalize().transformDirection(cam.matrixWorldInverse), t = Math.tan(cam.fov * Math.PI / 360), a = cam.aspect;
      this.v2 ??= new T.Vector3(); cam.getWorldDirection(this.v2); this.veil.uLevel.value = 0.5 - this.v2.y / Math.hypot(this.v2.x, this.v2.z) / t / 2 - cam.view.offsetY / cam.view.fullHeight; // the horizon
      if (v.z < -0.25) { this.sunAt.set(0.5 + v.x / -v.z / t / a / 2, 0.5 + v.y / -v.z / t / 2); if (this.sunAt.distanceToSquared({ x: 0.5, y: 0.5 }) < 1.4) return; }
      const n = Math.hypot(v.x, v.y) || 1; this.sunAt.set(0.5 + v.x / n * 0.95, 0.5 + Math.max(0.35, v.y / n) * 0.95);
    }

    size(w, h, { samples, taps, fine }) {
      if (this.fine !== fine) { this.fine = fine; for (const m of [this.final, this.rays]) { m.defines.FINE = fine ? 1 : 0; m.needsUpdate = true; } }
      if (taps && this.bokeh.defines.TAPS !== taps) { this.bokeh.defines.TAPS = taps; this.bokeh.needsUpdate = true; } this.taps = taps;
      if (w === this.w && h === this.h && samples === this.samples) return;
      this.free(); Object.assign(this, { w, h, samples });
      const make = (w, h, o) => { const t = new T.WebGLRenderTarget(Math.max(1, w), Math.max(1, h), { type: T.HalfFloatType, depthBuffer: false, ...o }); t.texture.generateMipmaps = false; return t; };
      this.main = make(w, h, { samples, depthBuffer: true, depthTexture: new T.DepthTexture(w, h, T.UnsignedIntType) });
      this.a = make(w >> 1, h >> 1); this.b = make(w >> 1, h >> 1); this.sky = make(w >> 2, h >> 2); this.glow = []; for (let i = 0; i < LEVELS; i++) this.glow.push(make(w >> (i + 1), h >> (i + 1)));
    }
    free() { for (const t of [this.main, this.a, this.b, this.sky, ...(this.glow || [])]) if (t) { t.depthTexture?.dispose(); t.dispose(); } this.main = this.a = this.b = this.sky = null; this.glow = []; this.w = 0; }

    run(material, target, set, keep) {
      for (const k in set) { const u = material.uniforms[k]; u.value?.isVector2 ? u.value.set(...set[k]) : u.value = set[k]; }
      const gl = this.gl, was = gl.autoClear; this.quad.material = material; gl.autoClear = !keep; gl.setRenderTarget(target); gl.render(this.scene, this.cam); gl.autoClear = was;
    }

    render(scene, cam, time) {
      const gl = this.gl, { w, h } = this; gl.setRenderTarget(this.main); gl.render(scene, cam);
      const colour = this.main.texture, depth = this.main.depthTexture, on = this.taps > 0 && this.blur > 0.01, screen = gl.domElement.width;
      this.veil.uNear.value.set(cam.near, cam.far); this.veil.uAspect.value = w / h;
      if (on) {
        this.run(this.half, this.a, { tColour: colour, tDepth: depth, uFocus: this.focus, uBlur: this.blur, uDeep: this.deep || 1.2 });
        this.run(this.bokeh, this.b, { tHalf: this.a.texture, uPixel: [2 / w, 2 / h], uRadius: h / 2 * 0.021 });
      }
      const simple = !this.samples; let from = colour; if (!simple) this.glow.forEach((g, i) => { this.run(this.down, g, { t: from, uPixel: [1 / (w >> i), 1 / (h >> i)], uFirst: i ? 0 : 1 }); from = g.texture; });
      if (!simple) for (let i = LEVELS - 1; i > 0; i--) this.run(this.up, this.glow[i - 1], { t: this.glow[i].texture, uPixel: [1 / this.glow[i].width, 1 / this.glow[i].height] }, true);
      const beams = this.look.beams && !simple; if (beams) this.run(this.rays, this.sky, { tColour: colour, tDepth: depth, uTime: time % 1 });
      this.run(this.final, null, { tColour: colour, tDepth: depth, tBokeh: this.b.texture, tGlow: simple ? this.none : this.glow[0].texture, tRays: beams ? this.sky.texture : this.none, uPixel: [1 / w, 1 / h], uDof: on ? 1 : 0, uTime: time % 10, uRush: this.rush, uSharp: 0.14 + 0.2 * Math.min(1, Math.max(0, screen / w - 1)) });
    }
  };
}
