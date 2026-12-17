(() => {
  if (customElements.get('qubit-agent')) return
  const assets = new URL('./', document.currentScript.src)
  const labels = new Map(Object.entries({
    listening: 'слушает', thinking: 'думает', focused: 'сосредоточен',
    unsure: 'сомневается', surprised: 'удивлён', happy: 'радуется'
  }))
  // The six original WebPs share the same neutral first and last pose.
  // Cache compressed clips only. Each player owns its own playback clock.
  const clips = new Map()
  const duration = 4000
  function clip(key) {
    if (!clips.has(key)) {
      clips.set(key, fetch(new URL(key + '.webp', assets))
        .then(response => response.ok ? response.blob() : null)
        .catch(() => null)
        .then(blob => {
          if (!blob) clips.delete(key)
          return blob
        }))
    }
    return clips.get(key)
  }
  const nextPaint = () => new Promise(resolve => requestAnimationFrame(resolve))

  class QubitAgent extends HTMLElement {
    static observedAttributes = ['state', 'paused', 'inactive']
    motion = matchMedia('(prefers-reduced-motion: reduce)')
    revision = 0
    reactionId = 0

    static reaction(key) {
      const state = labels.has(key) && key !== 'thinking' ? key : 'listening'
      return {state, label: labels.get(state)}
    }
    react(key) {
      // A quick answer may have the same pose as the unfinished typing gesture.
      this.reactionId++
      this.setAttribute('state',QubitAgent.reaction(key).state)
    }

    constructor() {
      super()
      this.attachShadow({ mode: 'open' }).innerHTML = `
        <style>
          :host { display:inline-grid; width:128px; aspect-ratio:1; vertical-align:middle }
          :host([hidden]) { display:none }
          img, canvas { grid-area:1/1; display:block; width:100%; height:auto; min-width:0 }
        </style>`
    }
    connectedCallback() {
      if(document.documentElement.hasAttribute('data-qubit-paused'))this.setAttribute('paused','')
      this.motion.addEventListener('change', this.render)
      this.render()
    }
    disconnectedCallback() {
      this.motion.removeEventListener('change', this.render)
      this.revision++
      this.running = false
    }
    attributeChangedCallback(name, before, after) {
      if (this.isConnected && before !== after) this.render()
    }
    get requested() {
      const key = this.getAttribute('state')
      return labels.has(key) ? key : 'listening'
    }
    show(view, key) {
      const current = this.shadowRoot.querySelector('img,canvas')
      if (view !== current) {
        if (current) current.replaceWith(view)
        else this.shadowRoot.append(view)
      }
      this.dataset.playing = key
    }
    async poster(key, revision, initial = false) {
      const image = new Image(384,384)
      image.alt = 'Кубит ' + labels.get(key)
      image.src = new URL(key + '.png', assets).href
      try { await image.decode() } catch { return }
      if (revision !== this.revision || (initial && this.shadowRoot.querySelector('img,canvas'))) return
      this.show(image,key)
    }
    render = () => {
      const key = this.requested
      if (this.motion.matches || this.hasAttribute('paused') || this.hasAttribute('inactive')) {
        this.running = false
        this.poster(key, ++this.revision)
        return
      }
      // A newer request supersedes a queued reaction, never the frame being drawn.
      clip(key)
      if (this.running) return
      this.running = true
      const revision = ++this.revision
      if (!this.shadowRoot.querySelector('img,canvas')) this.poster('listening',revision,true)
      this.play(revision)
    }
    async play(revision) {
      while (revision === this.revision) {
        const key = this.requested
        const blob = await clip(key)
        if (revision !== this.revision) return
        if (key !== this.requested) continue
        if (!blob) break
        const reactionId = this.reactionId
        const precise = globalThis.ImageDecoder && !this.native && !this.closest('header')
        try {
          if (precise) {
            await this.frames(blob,key,revision,reactionId)
          } else {
            await this.nativeClip(blob,key,revision)
          }
        } catch {
          if (revision !== this.revision) return
          if (precise) {
            this.native = true
            continue
          }
          break
        }
        if (revision !== this.revision) return
        if (reactionId === this.reactionId && key === this.requested && key !== 'listening' && key !== 'thinking') {
          this.setAttribute('state','listening')
        }
      }
      if (revision === this.revision) {
        this.running = false
        this.poster(this.requested,revision)
      }
    }
    async frames(blob,key,revision,reactionId) {
      const decoder = new ImageDecoder({type:'image/webp', data:await blob.arrayBuffer()})
      try {
        await decoder.tracks.ready
        const count = decoder.tracks.selectedTrack.frameCount
        if (count < 2) throw Error('Static WebP')
        // The companion shrinks on the first turn. Keep the same pixel grid at
        // the cut between clips so the silhouette stays still during the resize.
        let view = this.shadowRoot.querySelector('canvas')
        const size = Math.min(480, Math.max(160, view?.width || 0, Math.round(this.clientWidth * devicePixelRatio)))
        if (view?.width !== size) {
          view = document.createElement('canvas')
          view.width = view.height = size
          view.setAttribute('role','img')
        }
        const ctx = view.getContext('2d')
        // One atomic draw replaces the frame, including its transparent margins.
        ctx.imageSmoothingQuality = 'high'
        ctx.globalCompositeOperation = 'copy'
        let position = 0, drawn = -1, speed = 1, previous
        while (revision === this.revision) {
          const time = await nextPaint()
          if (revision !== this.revision) return
          const elapsed = previous === undefined ? 0 : Math.min(time-previous, 50)
          previous = time
          // Ease towards the shared pose when a response arrives mid-gesture.
          const target = reactionId === this.reactionId && key === this.requested ? 1 : 2.4
          speed += (target-speed) * (1-Math.exp(-elapsed/140))
          position += Math.min(3,elapsed*speed*count/duration)
          const index = Math.min(count-1,Math.floor(position))
          if (index === drawn) continue
          const {image} = await decoder.decode({frameIndex:index})
          try {
            if (revision !== this.revision) return
            ctx.drawImage(image,0,0,view.width,view.height)
          } finally {
            image.close()
          }
          if (drawn === -1) {
            view.setAttribute('aria-label','Кубит ' + labels.get(key))
            this.show(view,key)
          }
          drawn = index
          if (index === count-1) return
        }
      } finally {
        decoder.close()
      }
    }
    // A fresh object URL prevents browsers from joining another cube's loop mid-gesture.
    async nativeClip(blob,key,revision) {
      const image = new Image(384,384)
      image.alt = 'Кубит ' + labels.get(key)
      image.src = URL.createObjectURL(blob)
      try {
        await image.decode()
        if (revision !== this.revision || key !== this.requested) return
        this.show(image,key)
        do {
          await new Promise(resolve => setTimeout(resolve,duration))
        } while (revision === this.revision && key === this.requested && (key === 'listening' || key === 'thinking'))
      } finally {
        URL.revokeObjectURL(image.src)
      }
    }
  }
  customElements.define('qubit-agent', QubitAgent)
})()
