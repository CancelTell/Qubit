(() => {
  if (customElements.get('qubit-agent')) return
  const assets = new URL('./', document.currentScript.src)
  const labels = new Map(Object.entries({
    listening: 'слушает', thinking: 'думает', focused: 'сосредоточен',
    unsure: 'сомневается', surprised: 'удивлён', happy: 'радуется'
  }))
  class QubitAgent extends HTMLElement {
    static observedAttributes = ['state', 'paused', 'inactive']
    motion = matchMedia('(prefers-reduced-motion: reduce)')
    revision = 0

    constructor() {
      super()
      this.attachShadow({ mode: 'open' }).innerHTML = `
        <style>
          :host { display:inline-grid; width:128px; aspect-ratio:1; vertical-align:middle }
          :host([hidden]) { display:none }
          img { grid-area:1/1; display:block; width:100%; height:auto; min-width:0 }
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
      clearTimeout(this.timer)
    }
    attributeChangedCallback(name, before, after) {
      if (this.isConnected && (before !== after || name === 'state')) this.render()
    }
    render = async () => {
      clearTimeout(this.timer)
      const revision = ++this.revision
      const state = this.getAttribute('state')
      const key = labels.has(state) ? state : 'listening'
      const still = this.motion.matches || this.hasAttribute('paused') || this.hasAttribute('inactive')
      const current = this.shadowRoot.querySelector('img:last-child')
      if(current && this.dataset.playing===key && current.src.endsWith(still?'.png':'.webp')){
        this.rest(key,still)
        return
      }
      const next = new Image(384, 384)
      next.alt = 'Кубит ' + labels.get(key)
      next.src = new URL(key + (still ? '.png' : '.webp'), assets).href
      // Keep the current frame on screen while the next clip is decoding.
      try {
        await next.decode()
      } catch {
        if (still || revision !== this.revision) return
        next.src = new URL(key + '.png', assets).href
        try { await next.decode() } catch { return }
      }
      if (revision !== this.revision) return
      const previous = this.shadowRoot.querySelector('img:last-child')
      this.shadowRoot.append(next)
      this.dataset.playing = key
      if (previous) {
        previous.setAttribute('aria-hidden', 'true')
        if (still) previous.remove()
        else {
          const fade = { duration: 180, easing: 'ease-in-out', fill: 'forwards' }
          next.animate({ opacity: [0, 1] }, { ...fade, fill: 'none' })
          previous.animate({ opacity: [1, 0] }, fade).onfinish = () => previous.remove()
        }
      }
      this.rest(key,still)
    }
    rest(key,still) {
      // Each studio reaction is one 240-frame clip at 60 fps.
      if (!still && key !== 'listening' && key !== 'thinking') {
        this.timer = setTimeout(() => this.setAttribute('state', 'listening'), 4000)
      }
    }
  }
  customElements.define('qubit-agent', QubitAgent)
})()
