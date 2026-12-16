// Microphone and file audio stay on this device. Only the editable transcript joins a question.
const VoiceInput = (() => {
  const rate = 16000, seconds = 90
  const unsupported = 'Не удалось прочитать аудио. Попробуйте WAV или MP3.'
  function record(signal, status) {
    return new Promise((resolve, reject) => {
      if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder)
        return reject(Error('Микрофон недоступен. Прикрепите готовое аудио через «+».'))
      let stream, recorder, timer
      const chunks = []
      const release = () => {
        clearInterval(timer)
        stream?.getTracks().forEach(track => track.stop())
      }
      signal.addEventListener('abort', () => {
        release()
        reject(signal.reason)
      }, {once:true})
      navigator.mediaDevices.getUserMedia({ audio:{channelCount:1}, video:false }).then(media => {
        stream = media
        if (signal.aborted) return release()
        recorder = new MediaRecorder(stream)
        recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data) }
        recorder.onerror = () => { release(); reject(Error('Запись прервалась. Попробуйте ещё раз.')) }
        recorder.onstop = () => {
          release()
          resolve(new Blob(chunks, {type:recorder.mimeType}))
        }
        const stop = () => {
          if (recorder.state === 'recording') recorder.stop()
          release()
        }
        recorder.start()
        const start = performance.now()
        status('Запись · 0:00', stop)
        timer = setInterval(() => {
          const time = Math.floor((performance.now()-start)/1000)
          if (time >= seconds) stop()
          else status('Запись · ' + Math.floor(time/60) + ':' + String(time%60).padStart(2,'0'), stop)
        }, 500)
      }).catch(e => {
        release()
        reject(Error(e.name === 'NotAllowedError'
          ? 'Нет доступа к микрофону. Разрешите запись в браузере или добавьте аудиофайл.'
          : 'Не удалось включить микрофон. Проверьте устройство.'))
      })
    })
  }
  async function decode(file) {
    if (file.size > 16*1024*1024) throw Error('Для голоса выберите файл до 16 МБ и 90 секунд.')
    const context = new OfflineAudioContext(1,1,rate)
    const audio = await context.decodeAudioData(await file.arrayBuffer()).catch(() => { throw Error(unsupported) })
    if (audio.duration > seconds + 0.5) throw Error('Выберите голосовое сообщение до 90 секунд.')
    if (audio.duration < 0.25) throw Error('Запись слишком короткая. Попробуйте ещё раз.')
    const samples = new Float32Array(audio.length)
    let peak = 0
    for (let c=0; c<audio.numberOfChannels; c++) {
      const channel = audio.getChannelData(c)
      for (let i=0; i<channel.length; i++) samples[i] += channel[i] / audio.numberOfChannels
    }
    for (const value of samples) peak = Math.max(peak, Math.abs(value))
    if (peak < .001) throw Error('Почти ничего не слышно. Попробуйте говорить ближе к микрофону.')
    const gain = Math.min(8, .96 / peak) * 32767
    for (let i=0; i<samples.length; i++) samples[i] *= gain
    return samples
  }
  async function transcribe(file, signal, status) {
    status('Читаю аудио…')
    const samples = await decode(file)
    signal.throwIfAborted()
    status('Готовлю распознавание · впервые ≈ 50 МБ')
    const worker = new Worker(new URL('voice-008.js',document.baseURI))
    const failure = 'Не удалось запустить распознавание. Проверьте подключение и свободное место в браузере.'
    const base = {recognizerId:'speech', sampleRate:rate}
    // One reply per chunk. remove() flushes the last phrase, including speech without a pause.
    function send(message) {
      return new Promise((resolve,reject) => {
        const finish = (result,error) => {
          clearTimeout(timeout)
          signal.removeEventListener('abort',abort)
          if (error) reject(error)
          else resolve(result)
        }
        const abort = () => finish(null,signal.reason)
        const fail = () => finish(null,Error(failure))
        const timeout = setTimeout(fail, message.action === 'load' ? 180000 : 30000)
        signal.addEventListener('abort',abort,{once:true})
        worker.onerror = fail
        worker.onmessage = ({data}) => {
          if (!data) return // create acknowledges without an event
          if (data.event === 'error' || data.result === false) fail()
          else finish(data)
        }
        worker.postMessage(message, message.data ? [message.data.buffer] : [])
      })
    }
    try {
      await send({action:'load', modelUrl:'voice-ru-022.tar.gz'})
      worker.postMessage({...base,action:'create'})
      const words=[]
      const read = ({event,result}) => {
        if (event === 'result' && result.text) words.push(result.text)
      }
      for (let i=0; i<samples.length; i+=rate) {
        signal.throwIfAborted()
        status('Распознаю речь · ' + Math.round(100*i/samples.length) + ' %')
        read(await send({...base,action:'audioChunk',data:samples.slice(i,i+rate)}))
      }
      read(await send({...base,action:'remove'}))
      const text = words.join(' ').trim()
      if (!text) throw Error('Не удалось разобрать речь. Попробуйте ещё раз на русском языке.')
      return text
    } finally {
      worker.terminate()
    }
  }
  return {record,transcribe}
})()
