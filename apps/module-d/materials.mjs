import {crc32,inflateSync} from 'node:zlib'
// The browser exports a single flattened canvas. No user filenames, paths or URLs.
export function snapshot(value,verifyPixels=false) {
  if (typeof value !== 'string' || value.length > 1800000 || value.length < 60) return null
  const png = Buffer.from(value, 'base64')
  if (
    png.toString('base64') !== value ||
    png.subarray(0, 16).toString('hex') !== '89504e470d0a1a0a0000000d49484452' ||
    png.subarray(-12).toString('hex') !== '0000000049454e44ae426082'
  )
    return null
  const width = png.readUInt32BE(16),
    height = png.readUInt32BE(20)
  if (
    !width ||
    !height ||
    width > 1440 ||
    height > 1440 ||
    png[24] !== 8 ||
    ![2, 6].includes(png[25])
  )
    return null
  if(png[26]||png[27]||png[28])return null
  const keep=[png.subarray(0,8)], compressed=[]
  let pos=8,ended=false
  for(let n=0;pos+12<=png.length&&n<256;n++){
    const len=png.readUInt32BE(pos),limit=pos+8+len
    if(limit+4>png.length||crc32(png.subarray(pos+4,limit))!==png.readUInt32BE(limit))return null
    const name=png.toString('latin1',pos+4,pos+8)
    if(name==='IDAT')compressed.push(png.subarray(pos+8,limit))
    else if(name==='IEND'){
      if(len||limit+4!==png.length)return null
      ended=true
    }else if(n>0&&!(png[pos+4]&32))return null
    // Strip ancillary chunks (including text, colour metadata and file names).
    if(!(png[pos+4]&32))keep.push(png.subarray(pos,limit+4))
    pos=limit+4
  }
  if(!ended||!compressed.length)return null
  if(verifyPixels){
    const stride=1+width*(png[25]===6?4:3)
    try{
      const data=inflateSync(Buffer.concat(compressed),{maxOutputLength:height*stride})
      if(data.length!==height*stride)return null
      for(let offset=0;offset<data.length;offset+=stride)if(data[offset]>4)return null
    }catch{return null}
  }
  return Buffer.concat(keep)
}

// Only creation requests can propose a new local tab. Ordinary replies stay in chat.
export function wantsMaterial(question) {
  const q = question.toLowerCase().replaceAll('ё', 'е')
  if (
    /(?:^|\s)не (создавай|делай|добавляй|открывай|нуж|хочу)|как (создать|добавить|открыть|сделать)|какую .*выбрать|зачем|почему/.test(
      q,
    )
  )
    return false
  return (
    /вкладк|читалк|ридер|pdf[- ]?reader|книг[иу] для чтения|библиотек[ау] (pdf|пдф)|для чтения (pdf|пдф)|просмотрщик|блокнот|заметк|конспект|чек[- ]?лист|список (задач|дел)|карточ(ки|ек) (для|по|с )|фл[еэ]ш[- ]?карт|доску|холст|рисовалк/.test(
      q,
    ) &&
    /создай|добавь|нуж(ен|на|но|ны)|хочу|сделай|составь|подготовь|открой|заведи|собери|организуй|давай|сгенерируй|напиши|подбери мне вкладку/.test(
      q,
    )
  )
}

export function parseMaterial(raw) {
  const data = JSON.parse(raw.trim().replace(/^```(?:json)?\s*|\s*```$/gi, ''))
  const { kind, title, body } = data
  if (
    !['pdf', 'draw', 'note', 'tasks', 'cards'].includes(kind) ||
    typeof title !== 'string' ||
    !title.trim() ||
    title.length > 48 ||
    typeof body !== 'string' ||
    body.length > 1300
  )
    throw Error('invalid material')
  if (
    kind === 'cards' &&
    body.trim() &&
    body
      .trim()
      .split('\n')
      .some((line) => !/^.+\|.+$/.test(line))
  )
    throw Error('invalid cards')
  return { kind, title: title.trim(), body: body.trim() }
}
