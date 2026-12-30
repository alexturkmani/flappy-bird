/* Photographic textures. Each one lives in its own script file as a data URI, because browsers
   refuse to hand ordinary image files to WebGL when a page is opened straight from disk. */
{
  const T = THREE, waiting = new Map(), images = new Map();
  let inbox = {};

  const script = name => new Promise((done, fail) => {
    const s = document.createElement('script');
    s.src = `assets/${name}.js`;
    s.onload = () => { s.remove(); const uri = inbox[name]; delete inbox[name]; uri ? done(uri) : fail(new Error(`assets/${name}.js is empty`)); };
    s.onerror = () => { s.remove(); fail(new Error(`assets/${name}.js did not load`)); };
    document.head.append(s);
  });
  /* Reads a picture back a strip at a time, resting in between, so a world can load in mid-flight without a stutter. */
  const pause = () => new Promise(r => setTimeout(r, 0));
  const strips = async (img, from, rows, each) => {
    const c = document.createElement('canvas'), w = img.width, H = 96; c.width = w; c.height = H;
    const x = c.getContext('2d', { willReadFrequently: true });
    for (let y = 0; y < rows; y += H) { const h = Math.min(H, rows - y); x.drawImage(img, 0, from + y, w, h, 0, 0, w, h); each(x.getImageData(0, 0, w, h).data, y, h); await pause(); }
  };

  /* For anything with a cut-out edge: smooths the edge, but never makes the canvas itself see-through there. */
  F3.CUT = { alphaToCoverage: true, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.ZeroFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor };

  F3.assets = {
    put(name, uri) { inbox[name] = uri; },

    /* Resolves to a decoded image. A failed download is forgotten, so asking again tries again. */
    image(name) {
      if (images.has(name)) return Promise.resolve(images.get(name));
      if (!waiting.has(name)) {
        waiting.set(name, script(name).catch(() => script(name)).then(async uri => {
          const i = new Image(); i.src = uri; await i.decode(); images.set(name, i); waiting.delete(name); return i;
        }).catch(e => { waiting.delete(name); throw e; }));
      }
      return waiting.get(name);
    },
    all(names, tick) { return Promise.all(names.map(n => F3.assets.image(n).then(i => { tick?.(); return i; }))); },
    forget(name) { images.delete(name); },

    texture(name, { colour = false, repeat = true, mips = true, aniso = 8 } = {}) {
      const t = new T.Texture(images.get(name));
      t.colorSpace = colour ? T.SRGBColorSpace : T.NoColorSpace;
      t.wrapS = t.wrapT = repeat ? T.RepeatWrapping : T.ClampToEdgeWrapping;
      t.anisotropy = aniso; t.generateMipmaps = mips; t.minFilter = mips ? T.LinearMipmapLinearFilter : T.LinearFilter; t.needsUpdate = true;
      return t;
    },

    /* The upper half of the picture is colour, the lower half is the cut-out shape. */
    async cutout(name) {
      const img = images.get(name), w = img.width, h = img.height / 2, out = new Uint8Array(w * h * 4), row = y => (h - 1 - y) * w * 4;
      await strips(img, 0, h, (d, y0, n) => { for (let y = 0; y < n; y++) out.set(d.subarray(y * w * 4, (y + 1) * w * 4), row(y0 + y)); });
      await strips(img, h, h, (d, y0, n) => { for (let y = 0; y < n; y++) for (let x = 0, a = y * w * 4 + 1, o = row(y0 + y) + 3; x < w; x++, a += 4, o += 4) out[o] = d[a]; });
      const t = new T.DataTexture(out, w, h, T.RGBAFormat);
      t.magFilter = T.LinearFilter; t.minFilter = T.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
      t.userData.tiles = w / h;
      return t;
    },

    /* Brightness beyond white is squeezed into 0..1 on disk; this opens it up again. */
    async radiance(name) {
      const img = images.get(name), w = img.width, h = img.height, out = new Float32Array(w * h * 4);
      const open = v => { const x = Math.min(0.995, (v / 255) ** 2.2); return x / (1 - x) / 0.6; };
      await strips(img, 0, h, (d, y0, n) => { for (let y = 0; y < n; y++) for (let x = 0; x < w; x++) { const a = (y * w + x) * 4, o = ((h - 1 - y0 - y) * w + x) * 4; for (let k = 0; k < 3; k++) out[o + k] = open(d[a + k]); out[o + 3] = 1; } });
      const t = new T.DataTexture(out, w, h, T.RGBAFormat, T.FloatType);
      t.mapping = T.EquirectangularReflectionMapping; t.magFilter = t.minFilter = T.LinearFilter; t.colorSpace = T.LinearSRGBColorSpace; t.needsUpdate = true;
      return t;
    },
  };

  /* The tone curve every pixel goes through, whichever way it is drawn. */
  T.ShaderChunk.tonemapping_pars_fragment = T.ShaderChunk.tonemapping_pars_fragment.replace(/vec3 CustomToneMapping\( vec3 color \) \{ return color; \}/,
    'vec3 CustomToneMapping( vec3 c ) { c *= 0.8 * toneMappingExposure; return clamp( ( c * ( 2.51 * c + 0.03 ) ) / ( c * ( 2.43 * c + 0.59 ) + 0.14 ), 0.0, 1.0 ); }');

  F3.GLSL = {
    hdr: 'vec3 hdr(vec3 x){ x = pow(x, vec3(2.2)); return x / (1.0 - min(x, vec3(0.995))) / 0.6; }\n',
    pano: `uniform sampler2D uPano;
      vec3 panoAt(vec3 d){ d = normalize(d); float az = degrees(atan(d.z, d.x)), u = az > 60.0 ? (300.0 - az) / 240.0 : (az + 180.0) / 240.0;
        return hdr(texture2D(uPano, vec2(u, clamp((degrees(asin(clamp(d.y, -1.0, 1.0))) + 6.0) / 56.0, 0.002, 0.998))).rgb); }\n`,
    noise: `float hash(vec2 p){ p = fract(p * vec2(0.1031, 0.1030)); p += dot(p, p.yx + 33.33); return fract((p.x + p.y) * p.x * 7.13); }
      float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
        return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + 1.0), f.x), f.y); }\n`,
    /* Shadows of clouds sliding over the land: 1 in the sun, less underneath. */
    shade: `uniform float uCloud, uTime;
      float shade(vec2 p){ p = p * 0.034 + uTime * vec2(-0.075, 0.022); return 1.0 - uCloud * smoothstep(0.46, 0.66, noise(p) * 0.72 + noise(p * 2.7 + 5.0) * 0.28); }\n`,
    /* A bank of mist that rolls in between worlds. It thickens with distance, so the pipes stay clear. */
    veil: `uniform float uVeil; uniform vec3 uVeilColour;
      vec3 veil(vec3 c, float d){ return mix(c, uVeilColour, smoothstep(0.0, 1.0, uVeil * 1.05) * smoothstep(3.0, 30.0, d)); }\n`,
  };
}
