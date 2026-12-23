// Fixed-size surface samples. The browser never has to build or load a CAD mesh.
const vertexSource = `#version 300 es
  layout(location = 0) in uint source;
  layout(location = 1) in uint target;
  uniform float fraction;
  uniform float resolution;
  out vec3 tint;

  // Each sample uses 10 bits for X and Y, 6 for depth and 6 for light.
  vec4 unpackPoint(uint p) {
    return vec4(p & 1023u, (p >> 10u) & 1023u, (p >> 20u) & 63u, p >> 26u)
      / vec4(1023., 1023., 63., 63.) - vec4(.475, .415, .5, 0.);
  }
  void main() {
    vec4 a = unpackPoint(source);
    vec4 b = unpackPoint(target);
    // Keep nearby points together, but vary their timing and paths through depth.
    float id = float(gl_VertexID);
    vec3 seed = fract(vec3(id) * vec3(.1031, .11369, .13787));
    seed += dot(seed, seed.yzx + 33.33);
    vec3 noise = fract((seed.xxy + seed.yzz) * seed.zyx) - .5;
    float delay = .5 + .55 * a.y + .46 * noise.z;
    float t = smoothstep(0., 1., clamp(fraction * 1.32 - delay * .32, 0., 1.));
    float flow = 4. * t * (1. - t);
    vec4 p = mix(a, b, t);
    float turn = flow * (.95 + p.y * 1.6);
    float c = cos(turn), s = sin(turn);
    p.xz = mat2(c, -s, s, c) * p.xz;
    p.xyz += noise * flow * (.064 + .14 * abs(noise.x));
    p.y += .085 * flow * sin(p.x * 10. + t * 5.);
    vec2 xy = p.xy * (1. - .18 * flow) / (1. - .4 * flow * p.z);
    gl_Position = vec4((xy + vec2(.475, .415)) * vec2(2., -2.) + vec2(-1., 1.), 0., 1.);
    float light = p.w * (1. - flow * .44) * (1. + flow * p.z);
    gl_PointSize = max(1.6, (1.75 + p.w * 1.67 + .38 * noise.y) * resolution / 675.);
    tint = mix(vec3(.12, .90, .54), vec3(.64, 1., .84), p.w * p.w) * light * 1.25;
  }`;

const fragmentSource = `#version 300 es
  precision mediump float;
  in vec3 tint;
  out vec4 color;
  void main() {
    vec2 v = gl_PointCoord * 2. - 1.;
    color = vec4(tint * (1. - smoothstep(.08, 1., dot(v,v))), 1.);
  }`;

function makeRenderer(gl, data, shapes) {
  const count = data.byteLength / (4 * shapes);
  if (!Number.isInteger(count) || count === 0) throw new Error("Invalid point data");
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertexSource], [gl.FRAGMENT_SHADER, fragmentSource]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);
  const fraction = gl.getUniformLocation(program, "fraction");
  const resolution = gl.getUniformLocation(program, "resolution");
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.enableVertexAttribArray(1);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE);
  return (from, to, time) => {
    const size = gl.drawingBufferWidth;
    gl.viewport(0, 0, size, size);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.vertexAttribIPointer(0, 1, gl.UNSIGNED_INT, 0, from * count * 4);
    gl.vertexAttribIPointer(1, 1, gl.UNSIGNED_INT, 0, to * count * 4);
    gl.uniform1f(fraction, time);
    gl.uniform1f(resolution, size);
    gl.drawArrays(gl.POINTS, 0, count);
  };
}

function showPoster(stage) {
  const image = new Image();
  image.alt = "";
  image.src = "assets/images/portrait-small.webp";
  image.srcset = "assets/images/portrait-small.webp 880w, assets/images/portrait.webp 1254w";
  image.sizes = "(max-width: 720px) 100vw, (max-width: 1500px) 50vw, 760px";
  stage.prepend(image);
}

async function startCloud(stage) {
  const canvas = stage.querySelector("canvas");
  const controls = stage.querySelector(".shape-controls");
  const selectors = [...controls.querySelectorAll("[aria-pressed]")];
  const playback = controls.querySelector(".playback");
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");
  if (navigator.connection?.saveData) return showPoster(stage);
  const gl = canvas.getContext("webgl2", {
    alpha: false, antialias: false, depth: false, powerPreference: "low-power"
  });
  if (!gl) return showPoster(stage);
  const response = await fetch("assets/points.bin");
  if (!response.ok) return showPoster(stage);
  const render = makeRenderer(gl, await response.arrayBuffer(), selectors.length);
  const duration = 2100;
  const dwell = 3700;
  // Open halfway through the last transition, so the first profile forms from particles.
  let playing = !reduced.matches, inView = false, moving = playing;
  let from = playing ? selectors.length - 1 : 0, to = 0;
  let elapsed = playing ? duration / 2 : 0;
  let timer, frame, last, pending;

  function draw() {
    render(from, to, elapsed / duration);
  }

  function tick(now) {
    if (last == null) last = now;
    if (now - last >= 1000 / 30 - 1) {
      const speed = pending != null ? 3 : playing ? 1 : 1.65;
      elapsed = Math.min(duration, elapsed + speed * Math.min(80, now - last));
      last = now;
      draw();
    }
    if (elapsed < duration) {
      frame = requestAnimationFrame(tick);
    } else {
      from = to;
      elapsed = 0;
      moving = false;
      if (pending != null) choose(pending);
      else schedule();
    }
  }

  function choose(index) {
    selectors.forEach((button, i) => button.setAttribute("aria-pressed", i === index));
    // Finish the current path before changing direction on rapid input.
    if (from !== to && !reduced.matches) {
      pending = index === to ? null : index;
      moving = true;
      schedule();
      return;
    }
    pending = null;
    to = index;
    elapsed = 0;
    moving = from !== to && (!reduced.matches || playing);
    if (!moving) from = to;
    draw();
    schedule();
  }

  // No frame loop during a hold, while out of view, or on a hidden tab.
  function schedule() {
    clearTimeout(timer);
    cancelAnimationFrame(frame);
    last = null;
    playback.classList.toggle("paused", !playing);
    playback.setAttribute("aria-label", playing ? "Pause animation" : "Play animation");
    if (!inView || document.hidden) return;
    if (moving) frame = requestAnimationFrame(tick);
    else if (playing) timer = setTimeout(() => choose((to + 1) % selectors.length), dwell);
  }

  selectors.forEach((button, index) => {
    button.addEventListener("click", () => {
      playing = false;
      choose(index);
    });
  });
  playback.addEventListener("click", () => {
    playing = !playing;
    if (playing && from === to) choose((to + 1) % selectors.length);
    else {
      moving = playing && from !== to;
      schedule();
    }
  });
  function onMotionChange() {
    playing = !reduced.matches;
    from = to;
    choose(pending ?? to);
  }
  reduced.addEventListener("change", onMotionChange);
  const visibility = new IntersectionObserver(([entry]) => {
    inView = entry.isIntersecting;
    schedule();
  });
  const size = new ResizeObserver(([entry]) => {
    const pixels = Math.min(1200, Math.round(entry.contentRect.width * Math.min(devicePixelRatio, 2)));
    if (pixels && canvas.width !== pixels) {
      canvas.width = canvas.height = pixels;
      draw();
    }
  });
  canvas.addEventListener("webglcontextlost", () => {
    reduced.removeEventListener("change", onMotionChange);
    visibility.disconnect();
    size.disconnect();
    document.removeEventListener("visibilitychange", schedule);
    inView = false;
    schedule();
    canvas.hidden = controls.hidden = true;
    showPoster(stage);
  });
  document.addEventListener("visibilitychange", schedule);
  size.observe(stage);
  visibility.observe(stage);
  draw();
  schedule();
  canvas.hidden = controls.hidden = false;
}

const stage = document.querySelector(".portrait");
startCloud(stage).catch(error => {
  showPoster(stage);
  console.warn("Using the static portrait.", error);
});
