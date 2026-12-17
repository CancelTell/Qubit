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
    // Tighten the bevel during the turn, keeping the six faces on their planes.
    float bevel=.27-.08*smoothstep(.0,.24,-rotation[1].z);
    local=(p-.27*n)*((1.-bevel)/.73)+bevel*n;
    vec3 q=rotation*local;
    normal=rotation*n;
    gl_Position=vec4(q.xy/1.68,-q.z*.45,1.);
   }`,
    )
    shader(
      gl.FRAGMENT_SHADER,
      `
   precision highp float;
   uniform mat3 rotation;
   varying vec3 normal,local;
   void main(){
    vec3 N=normalize(normal);
    float diffuse=dot(N,normalize(vec3(-.72,.92,1.)));
    // A broad fill light softens the transition from the face to the bevel.
    float value=.864+.096*diffuse+.022*local.y-.012*local.x;
    value+=.018*pow(max(0.,dot(N,normalize(vec3(-.36,.42,1.)))),5.);
    value+=.048*pow(max(0.,1.-abs(N.z)),2.);
    value=mix(value,.977,smoothstep(.35,1.,N.y)*.32);
    // The lower face receives less sky light when the cube tilts up.
    float tilt=smoothstep(.0,.24,-rotation[1].z);
    value-=tilt*(.275*smoothstep(.16,.98,-N.y)+.11*max(0.,N.x)+.022*max(0.,-N.x));
    value+=tilt*.062*pow(max(0.,N.z),24.);
    value=min(value,1.-.023*tilt);
    if(local.z<-.9999 || local.x<-.9999){
      vec2 uv=vec2(local.z<-.9999 ? -local.x-.51 : local.z+.51,local.y+.088);
      float r=length(uv/vec2(.208,.223));
      float ink=.028+.085*pow(r,4.)+.28*exp(-13.*distance(uv,vec2(-.025,.088)));
      ink+=.81*(1.-smoothstep(.015,.031,distance(uv,vec2(-.045,.083))));
      ink+=.28*(1.-smoothstep(.011,.026,distance(uv,vec2(.018,.056))));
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
      const tilt = ease(-m[5] / .24)
      const bevel = radius - .08 * tilt, inner = 1 - bevel
      const faces = [0, 1, 2].filter(i => axes[i][2] !== 0).map(i => {
        const n = axes[i].map(a => a * Math.sign(axes[i][2]))
        const a = axes[(i + 1) % 3], b = axes[(i + 2) % 3]
        const light = Math.round(220 + 18 * (-0.72 * n[0] + 0.92 * n[1] + n[2])
          - tilt * (79 * Math.max(0,-n[1]) + 27 * Math.max(0,n[0])))
        const paint = ctx.createLinearGradient(0, 1, 0, -1)
        for (const stop of [0,1]) {
          const value = Math.min(249, light + tilt * (stop ? -6 : 6))
          paint.addColorStop(stop,'rgb(' + [value, value, value] + ')')
        }
        const points = [[-1,-1],[1,-1],[1,1],[-1,1]].map(([u,v]) =>
          [n[0] + u*a[0] + v*b[0], n[1] + u*a[1] + v*b[1]])
        return {points,paint}
      })
      // Round the silhouette once, then clip the full planes to that outline.
      // Their inner edges meet at the projected corners, even during rotation.
      ctx.save()
      ctx.lineJoin = 'round'
      ctx.lineWidth = 2 * bevel
      for (const scale of [inner,1]) {
        if (scale === 1) ctx.globalCompositeOperation = 'source-atop'
        for (const {points,paint} of faces) {
          ctx.fillStyle = ctx.strokeStyle = paint
          ctx.beginPath()
          for (const [x,y] of points) ctx.lineTo(x*scale,y*scale)
          ctx.closePath()
          ctx.fill()
          if (scale !== 1) ctx.stroke()
        }
      }
      ctx.restore()
      // Draw the eyes last so the neighbouring face's rounded stroke cannot clip them.
      for (const i of [0,2]) {
        if (axes[i][2] >= 0) continue
        const x = axes[2-i], y = axes[1]
        ctx.save()
        ctx.transform(x[0], x[1], y[0], y[1], -axes[i][0], -axes[i][1])
        const eye = ctx.createRadialGradient(-.53, 0, 0, -.51, -.088, .24)
        eye.addColorStop(0, '#555')
        eye.addColorStop(.55, '#080808')
        eye.addColorStop(1, '#1e1e1e')
        ctx.fillStyle = eye
        ctx.beginPath()
        ctx.ellipse(-.51, -.088, .208, .223, 0, 0, Math.PI * 2)
        ctx.fill()
        ctx.fillStyle = 'white'
        ctx.beginPath()
        ctx.arc(-.54, 0, .026, 0, Math.PI * 2)
        ctx.fill()
        ctx.restore()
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
  const endYaw = Math.PI * .75
  function mount() {
    const gate = $('.gate')
    gate.prepend(canvas)
    draw(pose(0, 0, 0))
  }
  const ease = (t) => {
    t = Math.min(1, Math.max(0, t))
    return t * t * t * (10 + t * (-15 + 6 * t))
  }
  // Two halves of the same orbit. The cube itself masks the rear arcs.
  // One model unit is 100 SVG units, with the origin at the cube's centre.
  function orbit() {
    function layer(side, extra = '') {
      const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
      svg.setAttribute('class', 'orbit orbit-' + side)
      svg.setAttribute('aria-hidden', 'true')
      svg.setAttribute('viewBox', '-250 -250 500 500')
      svg.innerHTML = '<defs><linearGradient id="silk-' + side + '" y1="0%" y2="35%">' +
        '<stop stop-color="#bfc2c7"/><stop offset=".16" stop-color="#fff"/>' +
        '<stop offset=".43" stop-color="#e4e6e9"/><stop offset=".65" stop-color="#fff"/>' +
        '<stop offset=".87" stop-color="#f6f7f8"/><stop offset="1" stop-color="#c5c7cc"/>' +
        '</linearGradient></defs>' + extra +
        '<g fill="url(#silk-' + side + ')" stroke="#fff" stroke-width=".7"><path/><path/></g>'
      return svg
    }
    const back = layer('back', '<radialGradient id="contact"><stop stop-color="#000" stop-opacity=".38"/>' +
      '<stop offset="1" stop-color="#000" stop-opacity="0"/></radialGradient>' +
      '<ellipse class="cube-shadow" rx="56" ry="9" fill="url(#contact)"/>')
    const front = layer('front')
    canvas.before(back)
    canvas.after(front)
    const paths = [back.querySelectorAll('path'),front.querySelectorAll('path')]
    const shadow = back.querySelector('ellipse')
    const pi = Math.PI
    function silk(t, index, radius) {
      // The trailing edge follows the same trajectory a fraction of a turn later.
      const angle = time => pi * (1 + 4 * ease((time - 160 - index * 138) / 1400))
      const head = angle(t), tail = angle(t - 380)
      const arcs = ['', '']
      if (head > tail) {
        // Split at each tangent so no front segment is ever painted behind the cube.
        for (let k = 1; k <= 5; k++) {
          const start = Math.max(tail, (k - .5) * pi)
          const end = Math.min(head, (k + .5) * pi)
          if (end <= start) continue
          const count = Math.ceil((end - start) * 13)
          const outer = [], inner = []
          for (let i = 0; i <= count; i++) {
            const a = start + (end - start) * i / count
            const s = Math.sin(a), c = Math.cos(a)
            const u = (a - tail) / (head - tail)
            const taper = Math.sqrt(Math.max(0, Math.sin(pi * u)))
            const w = (index ? 5 : 10) * taper * Math.min(1,head - tail)
            const x = radius * s, z = radius * c
            const y = 12 + z * (index ? .32 : .22) + x * (index ? .15 : -.21) + 10 * Math.sin(2*a + t/270)
            const twist = .62 + .38 * Math.cos(a + t/250)
            outer.push((x + w*s*.38).toFixed(1) + ',' + (y + w*twist).toFixed(1))
            inner.push((x - w*s*.38).toFixed(1) + ',' + (y - w*twist).toFixed(1))
          }
          arcs[(k+1)%2] += 'M' + outer.join(' ') + ' ' + inner.reverse().join(' ') + 'Z'
        }
      }
      arcs.forEach((d,side)=>paths[side][index].setAttribute('d',d))
    }
    let finished = false
    return (t,size,y,width,lift) => {
      if (finished) return
      if (t >= 3050) {
        back.remove()
        front.remove()
        finished = true
        return
      }
      const transform = 'translate(-50%, -50%) translateY(' + y + 'px) scale(' + size / 200 + ')'
      back.style.transform = front.style.transform = transform
      const radius = Math.max(153, Math.min(214, 93 * width / size))
      if (front.isConnected) {
        silk(t, 0, radius)
        silk(t, 1, radius - 14)
        if (t >= 2080) front.remove()
      }
      shadow.setAttribute('cy', 145 + lift * 9)
      shadow.style.opacity = ease((t-1080)/760) * (1 - .24*lift) * (1 - ease((t-2810)/240))
    }
  }

  let busy = false
  async function play() {
    if (busy || !$('.login')) return
    busy = true
    notice('')
    app.inert = true
    const reduced = preferences.read().pause || !QubitMotion.enabled()
    if (reduced) {
      try { show(preferences.read().start) }
      finally { app.inert=false; busy=false }
      return
    }
    const panel = $('.login'),
      stage = $('.gate'),
      rect = panel.getBoundingClientRect()
    const root = document.documentElement
    panel.getAnimations().forEach(animation => animation.cancel())
    stage.inert = true
    root.classList.add('landing')
    stage.classList.add('flight')
    document.body.append(stage)
    const heading = document.createElement('h1')
    heading.className = 'greeting'
    heading.textContent = 'Добро пожаловать'
    stage.append(heading)
    const initial = rect.width
    const ribbons = orbit()
    const width = (initial * span) / 2
    canvas.style.width = width + 'px'
    canvas.style.transform = 'translate(-50%, -50%)'
    try {
      // Render behind the stage so the real logo has time to decode and settle.
      show(preferences.read().start)
      const logo = $('.hero:not([hidden]) qubit-agent') || $('header .logo qubit-agent')
      const start = performance.now()
      await new Promise((resolve, reject) => {
        function tick(time) {
          try { frame(time) } catch (error) { reject(error) }
        }
        function frame(time) {
          const t = QubitMotion.enabled() ? Math.max(0, time - start) : 3780
          const turn = ease(t / 1580)
          const drift = ease((t - 1380) / 1540)
          const fly = ease((t - 3000) / 700)
          const lift = Math.sin(drift * Math.PI)
          // Both centers are measured in the same viewport, including the
          // reserved scrollbar gutter and changes of orientation during flight.
          const target = logo.getBoundingClientRect()
          const bounds = stage.getBoundingClientRect()
          const dx = target.left + target.width / 2 - (bounds.left + bounds.width / 2)
          const dy = target.top + target.height / 2 - (bounds.top + bounds.height / 2)
          const yaw = turn * (endYaw + 0.105) - 0.105 * drift + 0.085 * Math.sin(fly * Math.PI)
          const pitch = -.26 * turn - .025 * lift
          const roll = -.105 * Math.sin(turn * Math.PI) + .022 * lift + .155 * Math.sin(fly * Math.PI)
          const matrix = pose(yaw, pitch, roll)
          draw(matrix)
          const side = Math.min(188,bounds.width*.41,bounds.height*.234)
          const spin = Math.min(side,bounds.width*.213)
          const shrink = ease(t / Math.min(1160,610 + bounds.width*.4))
          const hover = initial + (spin-initial)*shrink + (side-spin)*ease((t-1250)/790)
          const size = hover*(1-fly) + (target.width*2/span)*fly
          const x = dx * fly
          const y = (turn * Math.min(46,bounds.height*.09) - side*.045*lift) * (1-fly) +
            dy*fly - 32*Math.sin(Math.PI*fly)
          ribbons(t,size,y,bounds.width,lift)
          canvas.style.transform =
            'translate(-50%, -50%) translate3d(' + x + 'px,' + y + 'px,0) scale(' + size / initial + ')'
          if (root.classList.contains('night')) canvas.style.filter = 'invert(' + (.88 * (1 - ease(t / 540))) + ')'
          stage.style.opacity = 1 - ease((t - 3690) / 190)
          if (t < 550 || !panel.style.opacity) {
            panel.style.opacity = 1 - ease(t / 470)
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
          heading.style.opacity = ease((t - 1330) / 660) * (1 - ease((t - 2870) / 450))
          if (t < 3880 && QubitMotion.enabled()) requestAnimationFrame(tick)
          else resolve()
        }
        requestAnimationFrame(tick)
      })
      const nodes = [...document.querySelectorAll('header nav, header .actions, .desk-brand .gear, .desk-brand .logo:has(qubit-agent[hidden]), .hero:not([hidden]) > :not(.companion), #body > main')]
        .filter(el => el.getClientRects().length)
      root.classList.remove('landing')
      if (QubitMotion.enabled()) {
        const reveals = nodes.map((node,i) => node.animate(
          [{opacity:0,translate:'0 7px'}, {opacity:1,translate:'none'}],
          {duration:255,delay: Math.min(i,5)*28,easing:'cubic-bezier(.23,1,.32,1)',fill:'backwards'}
        ))
        await Promise.allSettled(reveals.map(animation=>animation.finished))
      }
    } finally {
      stage.remove()
      canvas.removeAttribute('style')
      root.classList.remove('landing')
      app.inert = false
      busy = false
    }
  }
  return { mount, play }
})()
