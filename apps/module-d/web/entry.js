// Orthographic projection shared by the porcelain shell, its eyes and the live HTML form.
const entry = (() => {
  let canvas = document.createElement('canvas')
  canvas.width = canvas.height = 840
  canvas.setAttribute('aria-hidden', 'true')
  const span = 3.36
  const radius = 0.27,
    core = 1 - radius
  function pose(y, x, z) {
    const c = Math.cos,
      s = Math.sin
    const rotate = (a, b, d) => {
      const u = c(y) * a + s(y) * d,
        v = c(y) * d - s(y) * a,
        w = c(x) * b - s(x) * v
      return [c(z) * u - s(z) * w, s(z) * u + c(z) * w, s(x) * b + c(x) * v]
    }
    return [...rotate(1, 0, 0), ...rotate(0, 1, 0), ...rotate(0, 0, 1)]
  }
  function gpu(gl) {
    const program = gl.createProgram()
    function shader(type, src) {
      const part = gl.createShader(type)
      gl.shaderSource(part, src)
      gl.compileShader(part)
      gl.attachShader(program, part)
    }
    shader(
      gl.VERTEX_SHADER,
      `
   attribute vec3 p,n;
   uniform mat3 rotation;
   varying vec3 normal,local;
   void main(){
    vec3 q=rotation*p;
    local=p; normal=rotation*n;
    gl_Position=vec4(q.xy/1.68,-q.z*.45,1.);
   }`,
    )
    shader(
      gl.FRAGMENT_SHADER,
      `
   precision highp float;
   varying vec3 normal,local;
   void main(){
    vec3 N=normalize(normal);
    float diffuse=dot(N,normalize(vec3(-.72,.92,1.)));
    // A broad fill light softens the transition from the face to the bevel.
    float value=.864+.096*diffuse+.022*local.y-.012*local.x;
    value+=.018*pow(max(0.,dot(N,normalize(vec3(-.36,.42,1.)))),5.);
    value+=.048*pow(max(0.,1.-abs(N.z)),2.);
    value=mix(value,.977,smoothstep(.35,1.,N.y)*.32);
    if(local.z<-.9999 || local.x<-.9999){
      vec2 uv=vec2(local.z<-.9999 ? -local.x-.46 : local.z+.46,local.y+.065);
      float r=length(uv/vec2(.197,.249));
      float ink=.028+.095*pow(r,4.)+.32*exp(-35.*distance(uv,vec2(-.04,.105)));
      ink+=.87*(1.-smoothstep(.021,.036,distance(uv,vec2(-.045,.102))));
      value=mix(ink,value,smoothstep(.978,1.02,r));
    }
    gl_FragColor=vec4(vec3(value),1.);
   }`,
    )
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error('WebGL')
    gl.useProgram(program)
    const points = [],
      indices = [],
      steps = 10
    // Only the bevel needs subdivisions. The six central planes stay flat.
    const axis = Array.from({ length: steps + 1 }, (_, i) => -1 + (i * radius) / steps)
    axis.push(...axis.map((a) => -a).reverse())
    for (let face = 0; face < 6; face++) {
      const major = face % 3,
        width = axis.length
      for (const [j, b] of axis.entries())
        for (const [i, a] of axis.entries()) {
          const k = points.length / 6
          const raw = [0, 0, 0]
          raw[major] = face < 3 ? -1 : 1
          raw[(major + 1) % 3] = a
          raw[(major + 2) % 3] = b
          const flat = raw.map((x) => Math.max(-core, Math.min(core, x)))
          const delta = raw.map((x, i) => x - flat[i])
          const normal = delta.map((x) => x / Math.hypot(...delta))
          points.push(...flat.map((x, i) => x + radius * normal[i]), ...normal)
          if (i && j) indices.push(k - width - 1, k - 1, k, k - width - 1, k, k - width)
        }
    }
    function bind(kind, data) {
      gl.bindBuffer(kind, gl.createBuffer())
      gl.bufferData(kind, data, gl.STATIC_DRAW)
    }
    bind(gl.ARRAY_BUFFER, new Float32Array(points))
    bind(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(indices))
    for (const [i, key] of ['p', 'n'].entries()) {
      const attr = gl.getAttribLocation(program, key)
      gl.enableVertexAttribArray(attr)
      gl.vertexAttribPointer(attr, 3, gl.FLOAT, false, 24, i * 12)
    }
    gl.enable(gl.DEPTH_TEST)
    const uniform = gl.getUniformLocation(program, 'rotation')
    return (m) => {
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
      gl.uniformMatrix3fv(uniform, false, m)
      gl.drawElements(gl.TRIANGLES, indices.length, gl.UNSIGNED_SHORT, 0)
    }
  }
  // Projection of the same six planes on browsers without hardware acceleration.
  function cpu() {
    const ctx = canvas.getContext('2d')
    return (m) => {
      const unit = canvas.width / span
      ctx.setTransform(unit, 0, 0, -unit, canvas.width / 2, canvas.height / 2)
      ctx.clearRect(-2, -2, 4, 4)
      const axes = [0, 3, 6].map((i) => m.slice(i, i + 3))
      for (const i of [0, 1, 2].sort((a, b) => Math.abs(axes[a][2]) - Math.abs(axes[b][2]))) {
        const sign = Math.sign(axes[i][2])
        if (!sign) continue
        const n = axes[i].map((a) => a * sign),
          a = axes[(i + 1) % 3],
          b = axes[(i + 2) % 3]
        const light = Math.round(220 + 18 * (-0.72 * n[0] + 0.92 * n[1] + n[2]))
        ctx.fillStyle = ctx.strokeStyle = 'rgb(' + [light, light, light] + ')'
        ctx.lineJoin = 'round'
        ctx.lineWidth = 2 * radius
        ctx.beginPath()
        for (const [u, v] of [
          [-1, -1],
          [1, -1],
          [1, 1],
          [-1, 1],
        ])
          ctx.lineTo(core * (n[0] + u * a[0] + v * b[0]), core * (n[1] + u * a[1] + v * b[1]))
        ctx.closePath()
        ctx.fill()
        ctx.stroke()
        if (sign < 0 && i !== 1) {
          const x = axes[i === 0 ? 2 : 0],
            y = axes[1]
          ctx.save()
          ctx.transform(x[0], x[1], y[0], y[1], n[0], n[1])
          ctx.fillStyle = '#111'
          ctx.beginPath()
          ctx.ellipse(-0.46, -0.065, 0.197, 0.249, 0, 0, Math.PI * 2)
          ctx.fill()
          ctx.fillStyle = 'white'
          ctx.beginPath()
          ctx.arc(-0.46, 0.04, 0.031, 0, Math.PI * 2)
          ctx.fill()
          ctx.restore()
        }
      }
    }
  }
  let draw
  try {
    const gl = canvas.getContext('webgl', {
      alpha: true,
      antialias: true,
      preserveDrawingBuffer: true,
    })
    draw = gl ? gpu(gl) : cpu()
  } catch {
    canvas = canvas.cloneNode(false)
    draw = cpu()
  }
  const endYaw = 2.24
  draw(pose(endYaw, 0.3, -0.05))
  const logo = canvas.toDataURL()
  function mount() {
    const gate = $('.gate')
    gate.prepend(canvas)
    draw(pose(0, 0, 0))
  }
  const ease = (t) => {
    t = Math.min(1, Math.max(0, t))
    return t * t * t * (10 + t * (-15 + 6 * t))
  }
  let busy = false
  async function play() {
    if (busy || !$('.login')) return
    busy = true
    notice('')
    app.inert = true
    const reduced = preferences.read().still || preferences.read().pause || matchMedia('(prefers-reduced-motion: reduce)').matches
    const panel = $('.login'),
      stage = $('.gate'),
      rect = panel.getBoundingClientRect()
    stage.classList.add('flight')
    document.body.append(stage)
    const heading = document.createElement('h1')
    heading.className = 'greeting'
    heading.textContent = 'Добро пожаловать'
    stage.append(heading)
    const initial = rect.width,
      side = Math.min(202, innerWidth * 0.45, innerHeight * 0.255)
    const width = (initial * span) / 2
    canvas.style.width = width + 'px'
    const start = performance.now()
    let target
    try {
      await new Promise((resolve) => {
        function frame(time) {
          const t = Math.max(0, time - start)
          const turn = reduced ? 1 : ease(t / 1520)
          const drift = ease((t - 1310) / 1640)
          const fly = reduced ? 0 : ease((t - 3000) / 780)
          const lift = Math.sin(drift * Math.PI)
          if (t >= 3000 && !target) {
            show(preferences.read().start)
            app.style.visibility = 'hidden'
            target = $('.logo').getBoundingClientRect()
          }
          if (reduced && target) {
            resolve()
            return
          }
          const yaw = turn * (endYaw + 0.105) - 0.105 * drift + 0.085 * Math.sin(fly * Math.PI)
          const pitch = 0.3 * turn + 0.038 * lift
          const roll = -0.05 * turn - 0.05 * lift + 0.155 * Math.sin(fly * Math.PI)
          const matrix = pose(reduced ? endYaw : yaw, pitch, roll)
          if (!reduced || panel.style.opacity !== '0') draw(matrix)
          const size =
            (reduced ? side : initial + (side - initial) * ease(t / 1680) - side * 0.07 * drift) *
              (1 - fly) +
            (((target?.width || 0) * 2) / span) * fly
          const x = target ? (target.left + target.width / 2 - innerWidth / 2) * fly : 0
          const y =
            (turn * 52 - (reduced ? 0 : 10 * lift)) * (1 - fly) +
            (target ? (target.top + target.height / 2 - innerHeight / 2) * fly : 0) -
            32 * Math.sin(Math.PI * fly)
          canvas.style.transform =
            'translate3d(' + x + 'px,' + y + 'px,0) scale(' + size / initial + ')'
          if (t < 550 || !panel.style.opacity) {
            panel.style.opacity = reduced ? 0 : 1 - ease(t / 470)
            panel.style.transform =
              'translateY(' +
              y +
              'px) scale(' +
              size / initial +
              ') rotateZ(' +
              -roll +
              'rad) rotateX(' +
              -pitch +
              'rad) rotateY(' +
              yaw +
              'rad) translateZ(' +
              initial / 2 +
              'px)'
          }
          heading.style.opacity = reduced ? 1 : ease((t - 850) / 740) * (1 - ease((t - 2870) / 450))
          if (t < 3780) requestAnimationFrame(frame)
          else resolve()
        }
        requestAnimationFrame(frame)
      })
    } finally {
      stage.remove()
      canvas.removeAttribute('style')
      app.style.visibility = ''
      app.inert = false
      busy = false
    }
    if (!reduced) {
      const nodes = document.querySelectorAll(
        'header nav button,header .actions,.hero h1,.hero form,.hero .line,.hero > svg,.hero qubit-agent',
      )
      const sequence = [...nodes].sort(
        (a, b) => Number(a.tagName === 'svg') - Number(b.tagName === 'svg'),
      )
      sequence.forEach((node, i) =>
        node.animate(
          [
            { opacity: 0, transform: 'translateY(10px)' },
            { opacity: 1, transform: 'none' },
          ],
          { duration: 280, delay: i * 43, easing: 'cubic-bezier(.23,1,.32,1)', fill: 'backwards' },
        ),
      )
    }
  }
  return { mount, play, logo }
})()
