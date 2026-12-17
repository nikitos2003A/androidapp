import { readFileSync } from 'node:fs';
import { stripTypeScriptTypes } from 'node:module';
import { runInNewContext } from 'node:vm';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { frameCrop } from '../framing.ts';
import { iosImageSize } from '../iosImageSize.ts';

const source = readFileSync(new URL('../platform/studioImage.native.ts', import.meta.url), 'utf8');
const sandbox = () => {
  const renders = [], saves = [];
  class File {
    uri = 'cache://file';
    exists = true;
    static async downloadFileAsync() {}
    delete() {}
  }
  const ImageManipulator = { manipulate(image) {
    let {width, height} = typeof image === 'string'
      ? (image === 'cache://original' ? {width: 1536, height: 2048} : {width: 1600, height: 900})
      : image;
    const context = {
      crop(area) { ({width,height} = area); return context; },
      resize(size) { ({width,height} = size); return context; },
      async renderAsync() {
        renders.push([width,height]);
        return {width,height, release(){}, async saveAsync(options) {
          saves.push({width,height,format:options.format}); return {uri:'cache://output'};
        }};
      }
    };
    return context;
  }};
  const functions = runInNewContext(stripTypeScriptTypes(source.replace(/^import .*$/gm, '').replace(/^export /gm, '')) +
    '\n({loadStudioImage, createExports});',
    {File, Paths:{cache:'cache://'}, ImageManipulator, SaveFormat:{PNG:'png',JPEG:'jpeg'}, frameCrop});
  return {...functions, renders, saves};
};

test('a rectangular provider result is cropped without stretching and saved as exact 1024 × 1024 PNG', async () => {
  const {loadStudioImage, renders, saves} = sandbox();
  const result = await loadStudioImage('https://example.test/generated.png', iosImageSize);
  assert.deepEqual(renders, [[1600,900],[1024,1024]]);
  assert.equal(result.width, 1024);
  assert.equal(result.height, 1024);
  assert.deepEqual(saves, [{width:1024,height:1024,format:'png'}]);
});

test('one square JPEG export at exact dimensions, including legacy rectangular gallery images', async () => {
  const {createExports, saves} = sandbox();
  await createExports({uri:'cache://original', width:1536,height:2048}, [{ratio:'1:1',focus:{x:.5,y:.5}}], iosImageSize);
  assert.deepEqual(saves,[{width:1024,height:1024,format:'jpeg'}]);
});

test('non-iOS callers without the size restriction keep the original dimensions', async () => {
  const {loadStudioImage, saves} = sandbox();
  await loadStudioImage('https://example.test/generated.png');
  assert.deepEqual(saves,[{width:1600,height:900,format:'png'}]);
});
