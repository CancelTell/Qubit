// The optional provider receives only the question and a cancellation signal.
// Local search owns the cards. A model may add plain text, never actions or markup.
window.QubitAssistant = (() => {
  let provider, pending
  function cancel() {
    pending?.abort()
    pending = undefined
  }
  async function explain(query) {
    cancel()
    if (!provider) return ''
    const task = new AbortController()
    pending = task
    const { signal } = task
    const timer = setTimeout(() => task.abort(), 15000)
    try {
      const aborted = new Promise(resolve => signal.addEventListener('abort', () => resolve('')))
      const text = await Promise.race([aborted, provider(query, { signal })])
      return typeof text === 'string' && !signal.aborted ? text.trim().slice(0, 1500) : ''
    } catch {
      return ''
    } finally {
      clearTimeout(timer)
      if (pending === task) pending = undefined
    }
  }
  return Object.freeze({
    get connected(){return !!provider},
    connect(fn) {
      cancel()
      provider = typeof fn === 'function' ? fn : undefined
    },
    explain,
    cancel,
  })
})()
