// Standalone player for the included, single-mesh GLB and its camera track.
(() => {
  "use strict";
  const host = document.getElementById("tour"),
    launch = document.getElementById("playTour");
  if (!host || !launch) return;
  const motion = matchMedia("(prefers-reduced-motion: reduce)");
  const reduce = () =>
    motion.matches || document.documentElement.classList.contains("reduce");
  const save = navigator.connection?.saveData;
  const original = launch.innerHTML;
  let dispose = null;
  const report = (detail) =>
    window.dispatchEvent(new CustomEvent("tour-event", { detail }));
  function preferences() {
    if (reduce()) dispose?.();
    if (save) launch.textContent = "Putar Video";
    else launch.innerHTML = original;
    launch.hidden = reduce() || !!dispose;
  }
  new MutationObserver(preferences).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ["class"],
  });
  motion.addEventListener("change", preferences);
  window.addEventListener("pagehide", () => dispose?.());
  preferences();
  launch.addEventListener("click", () => {
    if (reduce()) return location.assign("/profil#fasilitas");
    if (!dispose) {
      report("play");
      open(false);
    }
  });
  function open(forceVideo) {
    const abort = new AbortController();
    const { signal } = abort;
    const on = (el, event, fn) => el.addEventListener(event, fn, { signal });
    const add = (tag, parent, styles, text) => {
      const e = document.createElement(tag);
      Object.assign(e.style, styles);
      if (text) e.textContent = text;
      parent.append(e);
      return e;
    };
    host.classList.add("playing");
    launch.hidden = true;
    const layer = add("div", host, {
      position: "absolute",
      inset: "0",
      zIndex: 12,
      overflow: "hidden",
      borderRadius: "inherit",
      isolation: "isolate",
    });
    layer.setAttribute("role", "group");
    layer.setAttribute("aria-label", "Tur 3D sekolah");
    const surface = {
      position: "absolute",
      inset: 0,
      width: "100%",
      height: "100%",
      objectFit: "cover",
      opacity: 0,
      background: "#09203a",
      zIndex: -1,
    };
    const canvas = add("canvas", layer, surface);
    canvas.width = 1280;
    canvas.height = 720;
    const gl =
      !save && !forceVideo && innerWidth >= 768
        ? canvas.getContext("webgl2", { alpha: false, antialias: true })
        : null;
    const video = gl ? null : add("video", layer, surface);
    const bar = add("div", layer, {
      position: "absolute",
      inset: "auto 0 0",
      background: "linear-gradient(transparent, #08162fe8)",
      padding: "32px 8px 8px",
      display: "flex",
      flexWrap: "wrap",
      alignItems: "center",
      justifyContent: "center",
      gap: "5px",
    });
    const label = add(
      "span",
      bar,
      {
        color: "white",
        fontSize: ".9rem",
        fontWeight: 600,
        textAlign: "center",
        lineHeight: 1.35,
        textShadow: "0 1px 5px #071a31",
        flexBasis: "100%",
      },
      "Memuat tur…",
    );
    label.setAttribute("role", "status");
    const control = {
      display: "inline-flex",
      justifyContent: "center",
      alignItems: "center",
      color: "#092044",
      padding: "6px 11px",
      fontFamily: "inherit",
      fontSize: ".85rem",
      fontWeight: 650,
      background: "white",
      border: "none",
      borderRadius: "10px",
      minHeight: "44px",
      textDecoration: "none",
      cursor: "pointer",
    };
    const action = add("button", bar, control, "Jeda");
    const gallery = add("a", bar, control, "Lihat Fasilitas");
    gallery.href = "/profil#fasilitas";
    const close = add("button", bar, control, "Tutup");
    action.type = close.type = "button";
    action.style.display = gallery.style.display = "none";
    let raf = 0,
      last = 0,
      seconds = 0,
      playing = true,
      ready = false,
      failed = false,
      draw;
    const timeout = setTimeout(fail, 15000);
    const observer = new IntersectionObserver((entries) => {
      if (!entries[0].isIntersecting) pause();
    });
    observer.observe(host);
    const release = () => {
      clearTimeout(timeout);
      cancelAnimationFrame(raf);
      if (video) {
        video.pause();
        video.removeAttribute("src");
        video.load();
      }
      gl?.getExtension("WEBGL_lose_context")?.loseContext();
    };
    dispose = () => {
      abort.abort();
      observer.disconnect();
      release();
      layer.remove();
      host.classList.remove("playing");
      dispose = null;
      launch.hidden = false;
      launch.focus({ preventScroll: true });
    };
    on(close, "click", dispose);
    on(document, "keydown", (e) => {
      if (e.key === "Escape") dispose?.();
    });
    on(document, "visibilitychange", () => {
      if (document.hidden) pause();
    });
    close.focus({ preventScroll: true });
    function fail() {
      if (signal.aborted || failed) return;
      failed = true;
      playing = false;
      release();
      report("error");
      (video || canvas).style.display = "none";
      label.textContent = "Tur belum bisa dimuat.";
      gallery.style.display = "inline-flex";
      if (gl) {
        action.style.display = "inline-flex";
        action.textContent = "Putar Video Ringan";
        action.onclick = () => {
          dispose();
          open(true);
        };
      } else action.style.display = "none";
    }
    function pause() {
      if (!playing || failed) return;
      playing = false;
      cancelAnimationFrame(raf);
      video?.pause();
      action.textContent = "Lanjutkan";
    }
    function end() {
      pause();
      action.textContent = "Ulangi";
      gallery.style.display = "inline-flex";
      label.textContent = "Perpustakaan";
    }
    function frame(now) {
      if (signal.aborted || !playing || failed) return;
      seconds = Math.min(12, seconds + Math.max(0, now - last) / 1000);
      last = now;
      draw(seconds);
      if (seconds >= 12) end();
      else raf = requestAnimationFrame(frame);
    }
    function play() {
      if (failed || signal.aborted) return;
      action.textContent = "Jeda";
      label.textContent = "";
      gallery.style.display = "none";
      playing = true;
      if (video)
        video.play().catch(() => {
          if (playing) pause();
        });
      else {
        last = performance.now();
        raf = requestAnimationFrame(frame);
      }
    }
    function show() {
      if (signal.aborted || failed || ready) return;
      ready = true;
      clearTimeout(timeout);
      (video || canvas).style.opacity = 1;
      action.style.display = "inline-flex";
      label.textContent = "";
      if (document.hidden) pause();
      if (playing) play();
    }
    action.onclick = () => {
      if (playing) return pause();
      if (seconds >= 12 || video?.ended) {
        seconds = 0;
        if (video) video.currentTime = 0;
      }
      play();
    };
    if (video) {
      video.playsInline = video.muted = true;
      video.setAttribute(
        "aria-label",
        "Perjalanan dari gerbang ke perpustakaan",
      );
      on(video, "error", fail);
      on(video, "loadeddata", show);
      on(video, "ended", end);
      video.preload = "auto";
      video.src = "/tur-sekolah.mp4";
    } else {
      on(canvas, "webglcontextlost", fail);
      model(gl, signal)
        .then((fn) => {
          if (signal.aborted || failed) return;
          draw = fn;
          draw(0);
          show();
        })
        .catch(fail);
    }
  }
  async function model(gl, signal) {
    const r = await fetch("/tur-sekolah.glb", { signal });
    if (!r.ok) throw Error();
    const raw = await r.arrayBuffer(),
      n = new DataView(raw).getUint32(12, true);
    const data = JSON.parse(
      new TextDecoder().decode(new Uint8Array(raw, 20, n)),
    );
    const read = (i, T = Uint8Array) => {
      const v = data.bufferViews[i];
      return new T(
        raw,
        28 + n + v.byteOffset,
        v.byteLength / T.BYTES_PER_ELEMENT,
      );
    };
    const image = await createImageBitmap(
      new Blob([read(data.images[0].bufferView)], { type: "image/png" }),
      { colorSpaceConversion: "none" },
    );
    if (signal.aborted) {
      image.close();
      throw Error();
    }
    const program = gl.createProgram();
    function shader(type, src) {
      const s = gl.createShader(type);
      gl.shaderSource(s, src);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS))
        throw Error(gl.getShaderInfoLog(s));
      gl.attachShader(program, s);
      gl.deleteShader(s);
    }
    shader(
      gl.VERTEX_SHADER,
      `#version 300 es
      layout(location=0) in vec3 pos;
      layout(location=1) in vec4 color;
      uniform vec3 eye;
      uniform vec4 q;
      uniform float zoom;
      out vec3 rgb;
      out vec3 light;
      void main(){
        vec3 p=pos-eye;
        p+=2.*cross(q.xyz,cross(q.xyz,p)-q.w*p);
        gl_Position=vec4(p.x*zoom*.5625,p.y*zoom,-1.000667*p.z-.200067,-p.z);
        rgb=color.rgb;
        light=vec3((pos.x+.68*pos.y+32.)/64.,(pos.z-.48*pos.y+14.)/56.,pos.y);
      }`,
    );
    shader(
      gl.FRAGMENT_SHADER,
      `#version 300 es
      precision highp float;
      uniform highp sampler2D shadows;
      in vec3 rgb;
      in vec3 light;
      out vec4 pixel;
      float shade(ivec2 p){
        vec2 v=texelFetch(shadows,p,0).rg;
        return step(light.z+.13,255.*(v.r+v.g/256.));
      }
      void main(){
        float s=0.;
        vec2 xy=light.xy*2048.;
        ivec2 a=ivec2(xy);
        if(min(a.x,a.y)>0&&max(a.x,a.y)<2047) {
          vec2 f=fract(xy);
          s=mix(mix(shade(a),shade(a+ivec2(1,0)),f.x),mix(shade(a+ivec2(0,1)),shade(a+ivec2(1,1)),f.x),f.y);
        }
        pixel=vec4(rgb*(1.-s*vec3(.39,.3432,.2496)),1.);
      }`,
    );
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error();
    gl.useProgram(program);
    const loc = (k) => gl.getUniformLocation(program, k);
    const eye = loc("eye"),
      q = loc("q");
    gl.uniform1f(
      loc("zoom"),
      1 / Math.tan(data.cameras[0].perspective.yfov * 0.5),
    );
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    for (const mode of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER])
      gl.texParameteri(gl.TEXTURE_2D, mode, gl.NEAREST);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    image.close();
    for (let i = 0; i < 3; i++) {
      const target = i === 2 ? gl.ELEMENT_ARRAY_BUFFER : gl.ARRAY_BUFFER;
      gl.bindBuffer(target, gl.createBuffer());
      gl.bufferData(target, read(i), gl.STATIC_DRAW);
      if (i < 2) {
        gl.enableVertexAttribArray(i);
        gl.vertexAttribPointer(
          i,
          i ? 4 : 3,
          i ? gl.UNSIGNED_BYTE : gl.FLOAT,
          !!i,
          0,
          0,
        );
      }
    }
    gl.enable(gl.DEPTH_TEST);
    const coords = read(3, Float32Array),
      rot = read(4, Float32Array);
    return (seconds) => {
      const i = Math.min(287, Math.floor(seconds * 24)),
        f = seconds * 24 - i;
      const sample = (track, size) =>
        track
          .slice(i * size, i * size + size)
          .map((v, j) => v * (1 - f) + f * track[(i + 1) * size + j]);
      gl.uniform3fv(eye, sample(coords, 3));
      gl.uniform4fv(q, sample(rot, 4));
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
      gl.drawElements(
        gl.TRIANGLES,
        data.accessors[2].count,
        gl.UNSIGNED_INT,
        0,
      );
    };
  }
})();
