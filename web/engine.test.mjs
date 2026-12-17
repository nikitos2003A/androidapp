import test from 'node:test'
import assert from 'node:assert/strict'
import {handleImage} from './engine.mjs'

const png = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUAAScY42YAAAAASUVORK5CYII='
const reference = 'data:image/png;base64,' + png
const env = {NYXOS_API_KEY: 'test-credential-only'}
const base = {mode: 'generate', prompt: 'Лисёнок', ratio: '1:1', style: 'Линогравюра'}
const url = 'https://example.org/photo.png?signature=abcd'
const success = () => Response.json({data: [{url, revised_prompt: 'private'}]})
const request = (data, options = {}) => new Request('https://studio.example/api/image', {
  method: 'POST',
  headers: {'Content-Type': 'application/json; charset=utf-8'},
  body: JSON.stringify(data),
  ...options
})
const run = (data, fetcher, settings = env) => handleImage(request(data), settings, {fetcher})

test('Generation sends a single JSON request to Nyxos with server credentials', async () => {
  const calls = []
  const result = await run(base, (...args) => {calls.push(args); return success()})
  assert.equal(result.status, 200)
  assert.match(result.headers.get('cache-control'), /no-store/)
  assert.deepEqual(await result.json(), {images:[{url}]})
  assert.equal(calls.length, 1)
  const [endpoint, init] = calls[0]
  assert.equal(endpoint, 'https://api.nyxos.shop/v1/images/generations')
  assert.equal(init.redirect, 'error')
  assert.equal(init.method, 'POST')
  assert.equal(init.headers.get('authorization'), 'Bearer test-credential-only')
  assert.equal(init.headers.get('content-type'), 'application/json')
  assert.deepEqual(JSON.parse(init.body), {prompt:'Лисёнок\nСтиль: Линогравюра', size:'1024x1024', n:1, model:'gpt-image-2.6-sunburst'})
})

test('Edit sends original bytes as multipart and normalizes base64 from Nyxos', async () => {
  let target, init
  const result = await run({...base, mode:'edit', reference, ratio:'4:5'}, (u, options) => {
    target = u
    init = options
    return Response.json({data: [{b64_json:png}]})
  }, {...env, NYXOS_IMAGE_MODEL: 'standard', NYXOS_IMAGE_EDIT_MODEL: 'custom-edit'})
  assert.deepEqual(await result.json(), {images:[{url: reference}]})
  assert.equal(target, 'https://api.nyxos.shop/v1/images/edits')
  assert.equal(init.headers.has('content-type'), false)
  const form = await new Request(target, init).formData()
  assert.equal(form.get('n'), '1')
  assert.equal(form.get('model'), 'custom-edit')
  assert.equal(form.get('size'), '1024x1536')
  assert.match(form.get('prompt'), /4:5/)
  assert.equal(form.get('image').type, 'image/png')
  assert.equal(Buffer.from(await form.get('image').arrayBuffer()).toString('base64'), png)
})

test('Two-image edit keeps the primary first and accepts an empty prompt', async () => {
  const jpeg = Buffer.from([255,216,255,...Array(21).fill(1)]).toString('base64')
  let form
  const result = await run({...base, mode:'edit', prompt:'', style:'', reference, example:'data:image/jpeg;base64,'+jpeg}, async (target, init) => {
    assert.equal(target, 'https://api.nyxos.shop/v1/images/edits')
    form = await new Request(target, init).formData()
    return success()
  })
  assert.equal(result.status, 200)
  assert.equal(form.get('image'), null)
  const files = form.getAll('image[]')
  assert.deepEqual(files.map(f => [f.name, f.type]), [['reference.png','image/png'],['example.jpeg','image/jpeg']])
  assert.deepEqual(await Promise.all(files.map(async f => Buffer.from(await f.arrayBuffer()).toString('base64'))), [png,jpeg])
  assert.match(form.get('prompt'), /Редактируй только первое изображение/)
  assert.match(form.get('prompt'), /Второе изображение используй как пример/)
})

test('Two references of 5 MiB fit within the request limit', async () => {
  const bytes = Buffer.alloc(5 * 1024 * 1024)
  Buffer.from(png,'base64').copy(bytes)
  const image = 'data:image/png;base64,' + bytes.toString('base64')
  let sizes
  const res = await run({...base, mode:'edit', reference:image, example:image}, (_, init) => {
    sizes = init.body.getAll('image[]').map(file => file.size)
    return success()
  })
  assert.equal(res.status,200)
  assert.deepEqual(sizes,[bytes.length, bytes.length])
})

test('Landscape, portrait and square choose an API size and optional custom model', async () => {
  for (const [size, ratios] of [['1024x1536',['2:3','3:4','4:5','9:16']], ['1536x1024',['3:2','4:3','5:4','16:9']], ['1024x1024',['1:1']]]) {
    for (const ratio of ratios) {
      let payload
      const res = await run({...base, ratio}, (_, init) => {
        payload = JSON.parse(init.body)
        return Response.json({data:[{url:reference}]})
      }, {...env, NYXOS_IMAGE_MODEL:'custom'})
      assert.deepEqual(await res.json(), {images:[{url:reference}]})
      assert.equal(payload.size, size)
      assert.equal(payload.model, 'custom')
    }
  }
})

test('Invalid request, missing key and malformed reference never call the provider', async () => {
  let calls = 0
  const mock = () => {calls++; return success()}
  const cases = [
    [request(base), 503, {}],
    [new Request('https://studio.example/api/image'), 405],
    [request(base,{headers:{'content-type':'text/plain'}}),415],
    [request(base,{body:'{' }),400],
    [request(base,{headers:{'content-type':'application/json','content-length':'15000000'}}),413],
    [request({prompt:'x'.repeat(14 * 1024 * 1024)}),413],
    [request(null),400],
    [request({...base, key:'client-key'}),400],
    [request({...base, n:4}),400],
    [request({...base, model:'custom'}),400],
    [request({...base, prompt:'   '}),400],
    [request({...base, prompt:'x'.repeat(3001)}),400],
    [request({...base, style:'x'.repeat(241)}),400],
    [request({...base, ratio:'toString'}),400],
    [request({...base, mode:'other'}),400],
    [request({...base, reference}),400],
    [request({...base, example:reference}),400],
    [request({...base, example:null}),400],
    [request({...base, mode:'edit', example:reference}),415],
    [request({...base, mode:'edit', reference, example:null}),415],
    [request({...base, mode:'edit', reference, example:url}),415],
    [request({...base, mode:'edit', reference, example:reference.replace('png','jpeg')}),415],
    [request({...base, mode:'edit', reference, example:'data:image/png;base64,'+'a'.repeat(6990512)}),413],
    [request({...base, mode:'edit'}),415],
    [request({...base, mode:'edit', reference:url}),415],
    [request({...base, mode:'edit', reference:reference.replace('png','jpeg')}),415],
    [request({...base, mode:'edit', reference:'data:image/svg+xml;base64,'+png}),415],
    [request({...base, mode:'edit', reference:'data:image/png;base64,'+'a'.repeat(6990512)}),413]
  ]
  for (const [req, status, settings = env] of cases) {
    const res = await handleImage(req, settings, {fetcher:mock})
    assert.equal(res.status, status)
    assert.equal(typeof (await res.json()).error, 'string')
  }
  assert.equal(calls,0)
})

test('Provider errors never echo secrets or trigger a retry', async () => {
  for (const [status, expected] of [[401,503],[402,503],[403,503],[400,422],[429,429],[500,502],[504,504]]) {
    let count = 0
    const reply = await run(base, () => {
      count++
      return Response.json({error: {message:env.NYXOS_API_KEY}}, {status})
    })
    assert.equal(reply.status, expected)
    assert.equal(count,1)
    assert.equal((await reply.text()).includes(env.NYXOS_API_KEY),false)
  }
  const timedOut = await run(base, () => {throw new DOMException('timeout', 'TimeoutError')})
  assert.equal(timedOut.status,504)
})

test('Unsafe and invalid results are rejected, without following a returned URL', async () => {
  for (const item of [{url:'javascript:alert(1)'},{url:'http://example.org'},{url:'https://admin:pass@example.org'},{url:url+env.NYXOS_API_KEY},{url:'data:text/html;base64,'+png},{b64_json:'not an image'},null]) {
    let calls = 0
    const res = await run(base, () => {calls++; return Response.json({data:[item]})})
    assert.equal(res.status,502)
    assert.equal(calls,1)
  }
  const invalid = await run(base, () => new Response('invalid'))
  assert.equal(invalid.status,502)
  const huge = await run(base, () => new Response('{}', {headers:{'content-length':'19000000'}}))
  assert.equal(huge.status,502)
})
