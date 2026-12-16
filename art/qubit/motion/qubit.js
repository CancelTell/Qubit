(() => {
  if (customElements.get('qubit-agent')) return
  const assets = new URL('./assets/', document.currentScript.src)
  const labels = new Map(Object.entries({
    listening: 'слушает', thinking: 'думает', focused: 'сосредоточен',
    unsure: 'сомневается', surprised: 'удивлён', happy: 'радуется'
  }))
  class QubitAgent extends HTMLElement {
    static observedAttributes = ['state', 'paused']
    constructor() {
      super()
      this.attachShadow({mode:'open'}).innerHTML = `
        <style>:host{display:inline-block;width:128px;vertical-align:middle}
        :host([hidden]){display:none} img{display:block;width:100%;height:auto}</style>
        <picture><source media="(prefers-reduced-motion: no-preference)" type="image/webp"><img width="384" height="384"></picture>`
    }
    connectedCallback() { this.render() }
    attributeChangedCallback() { if (this.isConnected) this.render() }
    render() {
      const state = this.getAttribute('state')
      const key = labels.has(state) ? state : 'listening'
      const img = this.shadowRoot.querySelector('img')
      const source = this.shadowRoot.querySelector('source')
      img.alt = 'Кубит ' + labels.get(key)
      if (this.hasAttribute('paused')) source.removeAttribute('srcset')
      else source.srcset = new URL(key + '.webp', assets).href
      img.src = new URL(key + '.png', assets).href
    }
  }
  customElements.define('qubit-agent', QubitAgent)
})()
