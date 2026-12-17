const sizes = {
  '1:1': '1024x1024',
  '2:3': '1024x1536',
  '3:4': '1024x1536',
  '4:5': '1024x1536',
  '9:16': '1024x1536',
  '3:2': '1536x1024',
  '4:3': '1536x1024',
  '5:4': '1536x1024',
  '16:9': '1536x1024'
}
const mib = 1024 * 1024
const referenceLimit = 5 * mib
const inputLimit = 14 * mib
const tooLarge = Symbol('tooLarge')
const imageJSON = (data, status = 200) => Response.json(data, {
  status,
  headers: { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' }
})
const error = (status, message) => imageJSON({error: message}, status)

async function boundedJSON(message, max) {
  if (Number(message.headers.get('content-length')) > max) {
    await message.body?.cancel()
    throw tooLarge
  }
  const reader = message.body.getReader()
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let text = ''
  let total = 0
  try {
    while (true) {
      const {done, value} = await reader.read()
      if (done) return JSON.parse(text + decoder.decode())
      total += value.byteLength
      if (total > max) throw tooLarge
      text += decoder.decode(value, {stream: true})
    }
  } finally {
    await reader.cancel().catch(() => {})
    reader.releaseLock()
  }
}

function raster(data, max, requirePrefix) {
  if (typeof data !== 'string') return null
  const prefix = /^data:image\/(png|jpeg|webp);base64,/.exec(data)
  if (requirePrefix && !prefix) return null
  const value = prefix ? data.slice(prefix[0].length) : data
  if (value.length > 4 * Math.ceil(max / 3)) throw tooLarge
  if (value.length < 32 || value.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(value)) return null
  const byteCount = value.length / 4 * 3 - (value.endsWith('==') ? 2 : value.endsWith('=') ? 1 : 0)
  if (byteCount > max) throw tooLarge
  const head = atob(value.slice(0, 32))
  let type
  if (head.startsWith('\x89PNG\r\n\x1a\n') && head.slice(12, 16) === 'IHDR') type = 'png'
  if (head.startsWith('\xff\xd8\xff')) type = 'jpeg'
  if (head.startsWith('RIFF') && head.slice(8, 15) === 'WEBPVP8') type = 'webp'
  if (!type || (prefix && type !== prefix[1])) return null
  return {type, value}
}

function asBlob({type, value}) {
  const raw = atob(value)
  const bytes = new Uint8Array(raw.length)
  for (let i = 0; i < bytes.length; i++) bytes[i] = raw.charCodeAt(i)
  return new Blob([bytes], {type: 'image/' + type})
}

function imageURL(item, key) {
  const file = raster(item?.b64_json ?? item?.url, 12 * mib, !item?.b64_json)
  if (file) return 'data:image/' + file.type + ';base64,' + file.value
  const url = item?.url
  if (typeof url !== 'string' || url.length > 16384 || !/^https:\/\//i.test(url)) return null
  const parsed = new URL(url)
  if (parsed.username || parsed.password || url.includes(key) || url.includes(encodeURIComponent(key))) return null
  return parsed.href
}

function providerError(status) {
  switch (status) {
    case 400: case 413: case 415: case 422:
      return error(422, 'Сервис отклонил запрос. Измените описание или выберите другое фото.')
    case 401: case 403:
      return error(503, 'Нет доступа к модели. Проверьте ключ и разрешения Nyxos на сервере.')
    case 402:
      return error(503, 'На счёте сервиса генерации недостаточно средств.')
    case 429:
      return error(429, 'Слишком много запросов. Попробуйте чуть позже.')
    case 408: case 504:
      return error(504, 'Сервис не успел вернуть изображение. Проверьте историю запросов Nyxos перед повтором.')
    default:
      return error(502, 'Не удалось получить изображение от сервиса генерации.')
  }
}

export async function handleImage(request, env, { fetcher = fetch } = {}) {
  if (request.method !== 'POST') return error(405, 'Нужен POST-запрос.')
  if (request.headers.get('content-type')?.split(';')[0].trim().toLowerCase() !== 'application/json') {
    return error(415, 'Ожидается запрос в формате JSON.')
  }
  let input
  try {
    input = await boundedJSON(request, inputLimit)
  } catch (issue) {
    return issue === tooLarge ? error(413, 'Слишком большой запрос.') : error(400, 'Не удалось прочитать запрос.')
  }
  if (!input || typeof input !== 'object' || Object.keys(input).some(k => !['mode', 'prompt', 'style', 'ratio', 'reference', 'example'].includes(k))) {
    return error(400, 'Недопустимые параметры запроса.')
  }
  const {mode, prompt = '', ratio = '1:1', style = '', reference, example} = input
  const editing = mode === 'edit'
  if (!editing && mode !== 'generate') return error(400, 'Выберите режим генерации.')
  if (typeof ratio !== 'string' || !Object.hasOwn(sizes, ratio)) return error(400, 'Выберите доступный формат кадра.')
  if (typeof prompt !== 'string' || prompt.length > 3000 || typeof style !== 'string' || style.length > 240) {
    return error(400, 'Проверьте описание (до 3000 символов) и стиль (до 240 символов).')
  }
  const pairing = example !== undefined
  if (!editing && ((reference != null && reference !== '') || pairing)) return error(400, 'Выберите режим с референсом.')
  if (!prompt.trim() && !(editing && (style.trim() || pairing))) return error(400, 'Добавьте описание изображения.')
  const sources = []
  if (editing) {
    for (const [label, data] of pairing ? [['Основное фото', reference], ['Дополнительное фото', example]] : [['Основное фото', reference]]) {
      let image
      try {
        image = raster(data, referenceLimit, true)
      } catch (issue) {
        if (issue === tooLarge) return error(413, label + ': размер не должен превышать 5 МБ.')
      }
      if (!image) return error(415, label + ': выберите файл JPEG, PNG или WebP.')
      sources.push(image)
    }
  }
  const key = env?.NYXOS_API_KEY?.trim()
  if (!key || !/^[!-~]+$/.test(key)) return error(503, 'Добавьте NYXOS_API_KEY в настройки сервера.')
  const model = (editing && env.NYXOS_IMAGE_EDIT_MODEL?.trim()) || env.NYXOS_IMAGE_MODEL?.trim() || 'gpt-image-2.6-sunburst'
  const description = [
    pairing && 'Редактируй только первое изображение, сохраняя главный объект и его узнаваемые черты. Второе изображение используй как пример стиля, освещения, цвета или деталей в соответствии с пожеланиями пользователя. Верни одно готовое изображение, не коллаж.',
    prompt.trim(),
    style.trim() && 'Стиль: ' + style.trim(),
    ratio !== '1:1' && 'Композиция под формат ' + ratio + '. Оставь запас по краям для кадрирования, сохрани важные детали в центре.'
  ].filter(Boolean).join('\n')
  const options = {model, prompt: description, size: sizes[ratio], n: 1}
  const headers = new Headers({Authorization: 'Bearer ' + key})
  let body
  if (editing) {
    body = new FormData()
    for (const [k, v] of Object.entries(options)) body.append(k, String(v))
    sources.forEach((source, i) => body.append(pairing ? 'image[]' : 'image', asBlob(source), (i ? 'example.' : 'reference.') + source.type))
  } else {
    headers.set('Content-Type', 'application/json')
    body = JSON.stringify(options)
  }
  const target = 'https://api.nyxos.shop/v1/images/' + (editing ? 'edits' : 'generations')
  const timeout = AbortSignal.timeout(130000)
  const signal = typeof AbortSignal.any === 'function' && request.signal ? AbortSignal.any([request.signal, timeout]) : timeout
  try {
    signal.throwIfAborted()
    const upstream = await fetcher(target, {method: 'POST', headers, body, redirect: 'error', signal})
    if (!upstream.ok) {
      await upstream.body?.cancel()
      return providerError(upstream.status)
    }
    const result = await boundedJSON(upstream, 17 * mib)
    const url = imageURL(result?.data?.[0], key)
    return url ? imageJSON({images: [{url}]}) : providerError(502)
  } catch (issue) {
    return providerError(timeout.aborted || issue?.name === 'TimeoutError' ? 504 : 502)
  }
}
