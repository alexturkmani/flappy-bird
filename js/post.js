/* The camera: draws the scene in high dynamic range, then adds lens blur, glow, the tone curve, vignette and film grain. */
{
  const T = THREE;
  const vertexShader = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
  const pass = (fragmentShader, uniforms, extra) => new T.ShaderMaterial({ vertexShader, fragmentShader: 'varying vec2 vUv;\n' + fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false, ...extra });
  const V = v => ({ value: v }), LEVELS = 5;

  F3.Lens = class {
    constructor(gl) {
      this.gl = gl; this.scene = new T.Scene(); this.cam = new T.OrthographicCamera(-1, 1, 1, -1, 0, 1);
      this.quad = new T.Mesh(new T.PlaneGeometry(2, 2)); this.quad.frustumCulled = false; this.scene.add(this.quad);
      this.focus = 20; this.blur = 0;
      this.half = pass(`uniform sampler2D tColour, tDepth; uniform vec2 uNear; uniform float uFocus, uBlur, uDeep;
        void main(){ vec3 c = clamp(texture2D(tColour, vUv).rgb, vec3(0.0), vec3(24.0)); float z = texture2D(tDepth, vUv).r, d = uNear.x * uNear.y / (uNear.y - z * (uNear.y - uNear.x));
          gl_FragColor = vec4(c, clamp(uBlur * sign(d - uFocus) * max(0.0, abs(d - uFocus) - uDeep) / d, -1.0, 1.0)); }`, { tColour: V(null), tDepth: V(null), uNear: V(new T.Vector2()), uFocus: V(20), uBlur: V(0), uDeep: V(1) });
      this.bokeh = pass(`uniform sampler2D tHalf; uniform vec2 uPixel; uniform float uRadius;
        void main(){ vec4 c = texture2D(tHalf, vUv); vec3 sum = c.rgb; float n = 1.0, own = abs(c.a), most = own;
          for (int i = 1; i < 30; i++) { float r = sqrt(float(i) / 29.0), a = float(i) * 2.39996; vec4 s = texture2D(tHalf, vUv + vec2(cos(a), sin(a)) * r * uRadius * uPixel);
            float reach = s.a > c.a ? min(abs(s.a), own) : abs(s.a), w = smoothstep(r - 0.12, r + 0.04, reach); sum += s.rgb * w; n += w; if (s.a < 0.0) most = max(most, abs(s.a) * w); }
          gl_FragColor = vec4(sum / n, most); }`, { tHalf: V(null), uPixel: V(new T.Vector2()), uRadius: V(10) });
      this.down = pass(`uniform sampler2D t; uniform vec2 uPixel; uniform float uFirst;
        vec3 s(float x, float y){ vec3 c = texture2D(t, vUv + vec2(x, y) * uPixel).rgb; if (uFirst > 0.5) { c = min(c, vec3(24.0)); float l = max(c.r, max(c.g, c.b)); c *= max(0.0, l - 1.7) / max(l, 1e-3) / (1.0 + l * 0.06); } return c; }
        void main(){ gl_FragColor = vec4(s(0., 0.) * 0.25 + (s(-1., -1.) + s(1., -1.) + s(-1., 1.) + s(1., 1.)) * 0.125 + (s(-2., 0.) + s(2., 0.) + s(0., -2.) + s(0., 2.)) * 0.0625, 1.0); }`, { t: V(null), uPixel: V(new T.Vector2()), uFirst: V(0) });
      this.up = pass(`uniform sampler2D t; uniform vec2 uPixel;
        vec3 s(float x, float y){ return texture2D(t, vUv + vec2(x, y) * uPixel).rgb; }
        void main(){ gl_FragColor = vec4((s(0., 0.) * 4.0 + (s(-1., 0.) + s(1., 0.) + s(0., -1.) + s(0., 1.)) * 2.0 + s(-1., -1.) + s(1., -1.) + s(-1., 1.) + s(1., 1.)) / 16.0 * 0.85, 1.0); }`, { t: V(null), uPixel: V(new T.Vector2()) }, { blending: T.AdditiveBlending, transparent: true });
      this.final = pass(`uniform sampler2D tColour, tBokeh, tGlow; uniform float uDof, uTime, uAspect, uDark;
        float rnd(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
        void main(){ vec3 c = texture2D(tColour, vUv).rgb; if (uDof > 0.5) { vec4 b = texture2D(tBokeh, vUv); c = mix(c, b.rgb, smoothstep(0.06, 0.24, b.a)); }
          c += texture2D(tGlow, vUv).rgb * 0.16;
          vec2 q = (vUv - 0.5) * vec2(min(uAspect, 1.9), 1.0); c *= 1.0 - 0.34 * smoothstep(0.28, 1.15, length(q)); c *= 1.0 - uDark;
          c *= 0.8; c = clamp((c * (2.51 * c + 0.03)) / (c * (2.43 * c + 0.59) + 0.14), 0.0, 1.0);
          float l = dot(c, vec3(0.2126, 0.7152, 0.0722)); c = mix(vec3(l), c, 1.06);
          c = pow(clamp(c, 0.0, 1.0), vec3(1.0 / 2.2));
          c += (rnd(gl_FragCoord.xy + fract(uTime) * 91.7) + rnd(gl_FragCoord.yx * 1.37 + fract(uTime * 1.3) * 57.1) - 1.0) * (0.013 * (1.0 - 0.6 * l) + 0.002);
          gl_FragColor = vec4(c, 1.0); }`, { tColour: V(null), tBokeh: V(null), tGlow: V(null), uDof: V(0), uTime: V(0), uAspect: V(1), uDark: V(0) });
    }

    size(w, h, samples) {
      if (w === this.w && h === this.h && samples === this.samples) return;
      this.free(); Object.assign(this, { w, h, samples });
      const make = (w, h, o) => { const t = new T.WebGLRenderTarget(Math.max(1, w), Math.max(1, h), { type: T.HalfFloatType, depthBuffer: false, ...o }); t.texture.generateMipmaps = false; return t; };
      this.main = make(w, h, { samples, depthBuffer: true, depthTexture: new T.DepthTexture(w, h, T.UnsignedIntType) });
      this.a = make(w >> 1, h >> 1); this.b = make(w >> 1, h >> 1); this.glow = []; for (let i = 0; i < LEVELS; i++) this.glow.push(make(w >> (i + 1), h >> (i + 1)));
    }
    free() { for (const t of [this.main, this.a, this.b, ...(this.glow || [])]) if (t) { t.depthTexture?.dispose(); t.dispose(); } this.main = this.a = this.b = null; this.glow = []; this.w = 0; }

    run(material, target, set, keep) {
      for (const k in set) { const u = material.uniforms[k]; u.value?.isVector2 ? u.value.set(...set[k]) : u.value = set[k]; }
      const gl = this.gl, was = gl.autoClear; this.quad.material = material; gl.autoClear = !keep; gl.setRenderTarget(target); gl.render(this.scene, this.cam); gl.autoClear = was;
    }

    render(scene, cam, time, dof) {
      const gl = this.gl, { w, h } = this; gl.setRenderTarget(this.main); gl.render(scene, cam);
      const colour = this.main.texture, on = dof && this.blur > 0.01;
      if (on) {
        this.run(this.half, this.a, { tColour: colour, tDepth: this.main.depthTexture, uNear: [cam.near, cam.far], uFocus: this.focus, uBlur: this.blur, uDeep: this.deep || 1.2 });
        this.run(this.bokeh, this.b, { tHalf: this.a.texture, uPixel: [2 / w, 2 / h], uRadius: h / 2 * 0.021 });
      }
      let from = colour; this.glow.forEach((g, i) => { this.run(this.down, g, { t: from, uPixel: [1 / (w >> i), 1 / (h >> i)], uFirst: i ? 0 : 1 }); from = g.texture; });
      for (let i = LEVELS - 1; i > 0; i--) this.run(this.up, this.glow[i - 1], { t: this.glow[i].texture, uPixel: [1 / this.glow[i].width, 1 / this.glow[i].height] }, true);
      this.run(this.final, null, { tColour: colour, tBokeh: this.b.texture, tGlow: this.glow[0].texture, uDof: on ? 1 : 0, uTime: time % 10, uAspect: w / h, uDark: 0 });
    }
  };
}
