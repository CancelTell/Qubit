// Encode one audio clip on device. No speech recognition or automatic upload.
const VoiceInput = (() => {
  const rate = 16000, seconds = 90
  const unsupported = 'Не удалось прочитать аудио. Попробуйте WAV или MP3.'
  function record(signal, status) {
    return new Promise((resolve, reject) => {
      if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder)
        return reject(Error('Микрофон недоступен. Прикрепите готовое аудио через «+».'))
      let stream, recorder, timer, deadline
      const chunks = []
      const release = () => {
        clearInterval(timer)
        clearTimeout(deadline)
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
        deadline = setTimeout(stop,seconds*1000)
        timer = setInterval(() => status('Запись · '+time((performance.now()-start)/1000), stop), 500)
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
  function time(total) {
    const n=Math.max(0,Math.floor(total))
    return Math.floor(n/60)+':'+String(n%60).padStart(2,'0')
  }
  async function prepare(file, signal) {
    const samples = await decode(file)
    signal.throwIfAborted()
    const size = Math.min(samples.length,rate*seconds)*2
    const bytes = new Uint8Array(44+size), view = new DataView(bytes.buffer)
    const label=(index,text)=>bytes.set(new TextEncoder().encode(text),index)
    label(0,'RIFF')
    view.setUint32(4,size+36,true)
    label(8,'WAVEfmt ')
    view.setUint32(16,16,true)
    view.setUint16(20,1,true)
    view.setUint16(22,1,true)
    view.setUint32(24,rate,true)
    view.setUint32(28,rate*2,true)
    view.setUint16(32,2,true)
    view.setUint16(34,16,true)
    label(36,'data')
    view.setUint32(40,size,true)
    for(let i=0;i<size/2;i++)view.setInt16(44+2*i,Math.round(samples[i]),true)
    let binary=''
    for(let i=0;i<bytes.length;i+=32768)binary+=String.fromCharCode(...bytes.subarray(i,i+32768))
    return btoa(binary)
  }
  const duration=audio=>(audio.length*3/4-(audio.endsWith('==')?2:audio.endsWith('=')?1:0)-44)/2/rate
  const label=audio=>'Голосовое сообщение · '+time(Math.ceil(duration(audio)))
  // Play the same samples that will be sent. The browser never creates a public media URL.
  function player(root,audio) {
    const binary=atob(audio)
    const pcm=new Float32Array((binary.length-44)/2)
    for(let i=0;i<pcm.length;i++){
      const n=binary.charCodeAt(44+2*i)+256*binary.charCodeAt(45+2*i)
      pcm[i]=(n>=32768?n-65536:n)/32768
    }
    const length=pcm.length/rate
    let bars=''
    for(let i=0;i<52;i++){
      const begin=Math.floor(i*pcm.length/52),end=Math.floor((i+1)*pcm.length/52)
      let peak=0
      for(let j=begin;j<end;j++)peak=Math.max(peak,Math.abs(pcm[j]))
      const h=Math.round(Math.sqrt(peak)*22)+3
      bars+='<rect x="'+(i*4)+'" y="'+((28-h)/2)+'" width="2.5" height="'+h+'" rx="1.25"/>'
    }
    root.classList.add('voice-clip')
    root.insertAdjacentHTML('afterbegin','<button type="button" class="clip-play dark"></button>'+
      '<div class="clip-wave"><svg aria-hidden="true" viewBox="0 0 208 28" preserveAspectRatio="none">'+bars+'</svg>'+
      '<input type="range" min="0" max="'+length+'" step="0.01" value="0" aria-label="Перемотать запись"></div>'+
      '<span class="clip-time"></span>')
    const play=root.querySelector('.clip-play'), seek=root.querySelector('input'), clock=root.querySelector('.clip-time')
    let context,buffer,source,start,offset=0,frame
    function paint(position){
      seek.value=position
      seek.setAttribute('aria-valuetext',time(position)+' из '+time(Math.ceil(length)))
      clock.textContent=time(Math.ceil(length-position))
      root.style.setProperty('--played',(100*position/length)+'%')
    }
    function icon(){
      play.innerHTML=QubitIcons.svg(source?'pause':'play',18)
      play.title=source?'Приостановить':'Прослушать запись'
      play.setAttribute('aria-label',play.title)
    }
    function tick(){
      if(!root.isConnected)return dispose()
      if(!root.getClientRects().length)return pause()
      paint(Math.min(length,context.currentTime-start))
      frame=requestAnimationFrame(tick)
    }
    function pause(){
      if(!source)return
      offset=Math.min(length,context.currentTime-start)
      cancelAnimationFrame(frame)
      source.onended=null
      source.stop()
      source.disconnect()
      source=null
      icon()
    }
    function resume(){
      if(!context){
        context=new AudioContext()
        buffer=context.createBuffer(1,pcm.length,rate)
        buffer.copyToChannel(pcm,0)
      }
      context.resume().catch(()=>{pause();notice('Не удалось воспроизвести запись.')})
      if(offset>=length)offset=0
      source=context.createBufferSource()
      source.buffer=buffer
      source.connect(context.destination)
      start=context.currentTime-offset
      source.onended=()=>{pause();offset=0;paint(0)}
      source.start(0,offset)
      icon()
      tick()
    }
    play.onclick=()=>source?pause():resume()
    seek.oninput=()=>{
      const playing=!!source
      pause()
      offset=Number(seek.value)
      paint(offset)
      if(playing)resume()
    }
    function dispose(){
      pause()
      context?.close().catch(()=>{})
      context=null
    }
    function hide(){if(document.hidden)pause()}
    document.addEventListener('visibilitychange',hide)
    paint(0)
    icon()
    return ()=>{
      document.removeEventListener('visibilitychange',hide)
      dispose()
    }
  }
  return {record,prepare,label,player}
})()
