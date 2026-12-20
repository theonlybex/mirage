// SPDX-License-Identifier: MIT
import { existsSync } from 'node:fs';
import { mkdtemp, readdir, readFile, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { fileShort, shortsOf, writeShortsReadme } from './shorts.js';
import { newVideo } from './video.js';

async function project() {
  const dir = await mkdtemp(join(tmpdir(), 'mirage-shorts-'));
  await writeFile(join(dir, 'mirage.json'), JSON.stringify({ version: 1, title: 'P', createdAt: new Date().toISOString() }));
  const big = await newVideo(dir, { title: 'How I fixed the lamp', about: 'a lamp', mention: '', hide: '', footage: [] });
  const short = await newVideo(dir, { title: 'The one wire everyone gets wrong!', about: 'a lamp', mention: '', hide: '', footage: [], from: big, format: 'short' });
  return { dir, big, short };
}
const render = (dir: string, n: number, bytes = 'final video') => writeFile(join(dir, 'episodes', String(n), 'final.mp4'), bytes);

describe('the shorts folder of a video', () => {
  it('files a finished short with the video it was made from, under its number and title, and lists it', async () => {
    const { dir, big, short } = await project();
    await render(dir, short);
    expect(await fileShort(dir, short)).toBe(`episodes/${big}/shorts/short-${short}-the-one-wire-everyone-gets-wrong.mp4`);
    const folder = join(dir, 'episodes', String(big), 'shorts');
    expect((await readdir(folder)).sort()).toEqual(['README.md', `short-${short}-the-one-wire-everyone-gets-wrong.mp4`]);
    expect(await readFile(join(folder, `short-${short}-the-one-wire-everyone-gets-wrong.mp4`), 'utf8')).toBe('final video');
    const readme = await readFile(join(folder, 'README.md'), 'utf8');
    expect(readme).toContain(`# Shorts from video ${big} “How I fixed the lamp”`);
    expect(readme).toContain(`- \`short-${short}-the-one-wire-everyone-gets-wrong.mp4\` — “The one wire everyone gets wrong!” (video ${short})`);
    // The short's own folder still has its render: the file is the same one, not a move.
    expect(existsSync(join(dir, 'episodes', String(short), 'final.mp4'))).toBe(true);
  });

  it('a short rendered again, or retitled, replaces its own file and leaves the other shorts alone', async () => {
    const { dir, big, short } = await project();
    const other = await newVideo(dir, { title: 'Second', about: 'x', mention: '', hide: '', footage: [], from: big, format: 'short' });
    await render(dir, short);
    await render(dir, other, 'the other');
    await fileShort(dir, short);
    await fileShort(dir, other);
    const file = join(dir, 'episodes', String(short), 'video.json');
    await writeFile(file, JSON.stringify({ ...JSON.parse(await readFile(file, 'utf8')), title: 'New name' }));
    await render(dir, short, 'second render');
    await fileShort(dir, short);
    const folder = join(dir, 'episodes', String(big), 'shorts');
    expect((await readdir(folder)).sort()).toEqual(['README.md', `short-${short}-new-name.mp4`, `short-${other}-second.mp4`]);
    expect(await readFile(join(folder, `short-${short}-new-name.mp4`), 'utf8')).toBe('second render');
    expect(await shortsOf(dir, big)).toEqual([
      { video: short, title: 'New name', file: `short-${short}-new-name.mp4` },
      { video: other, title: 'Second', file: `short-${other}-second.mp4` },
    ]);
  });

  it('copies the file where the volume has no hard links', async () => {
    const { dir, big, short } = await project();
    await render(dir, short);
    const path = await fileShort(dir, short, { link: async () => { throw Object.assign(new Error('no links'), { code: 'EPERM' }); } });
    expect((await stat(join(dir, path!))).size).toBe('final video'.length);
    expect(path).toContain(`episodes/${big}/shorts/`);
  });

  it('files nothing for a video made from no other, one with no final render, or one whose video is gone', async () => {
    const { dir, big, short } = await project();
    await render(dir, big);
    expect(await fileShort(dir, big)).toBeNull();
    expect(await fileShort(dir, short)).toBeNull(); // not rendered yet
    expect(existsSync(join(dir, 'episodes', String(big), 'shorts'))).toBe(false);
    const orphan = await newVideo(dir, { title: 'Orphan', about: 'x', mention: '', hide: '', footage: [], from: 99, format: 'short' });
    await render(dir, orphan);
    expect(await fileShort(dir, orphan)).toBeNull();
  });

  it('the list names a short that is not rendered yet', async () => {
    const { dir, big, short } = await project();
    await writeShortsReadme(dir, big);
    expect(await readFile(join(dir, 'episodes', String(big), 'shorts', 'README.md'), 'utf8')).toContain(`- not rendered yet — “The one wire everyone gets wrong!” (video ${short})`);
  });
});
