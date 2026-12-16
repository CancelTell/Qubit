// The browser exports a single flattened canvas. No user filenames, paths or URLs.
export function snapshot(value) {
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
  return png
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
