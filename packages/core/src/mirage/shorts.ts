// SPDX-License-Identifier: MIT
// The shorts made from a video, kept together with the video they promote: `episodes/<video>/shorts/` holds each
// finished short as a file to post, and a README that lists them. A short is still edited as a video of its own
// (`new_video { from }`), in its own `episodes/<n>/`; this folder is where its finished file is filed.
import { copyFile, link, mkdir, readdir, rm, stat, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { episodeDir } from './render-episode.js';
import { readVideo, videoNumbers } from './video.js';

/** The folder of the shorts made from video `n`. */
export const shortsDir = (project: string, n: number) => join(episodeDir(project, n), 'shorts');

const slug = (title: string) => title.normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 60) || 'short';
const fileOf = (n: number, title: string) => `short-${n}-${slug(title)}.mp4`;
const mine = (n: number) => new RegExp(`^short-${n}-.*\\.mp4$`);

/**
 * Files the final render of video `n` with the video it was made from, and writes that video's shorts/README.md afresh.
 * Returns where it is, as a path from the project folder; null when `n` was not made from another video (or that video
 * is gone) or has no final render. The file is the render itself (a hard link, a copy where the volume has no links),
 * named `short-<n>-<title>.mp4`; an earlier file of the same short (another title, an older render) is replaced.
 */
export async function fileShort(project: string, n: number, o: { link?: typeof link } = {}): Promise<string | null> {
  const video = await readVideo(project, n);
  if (!video || video.from === undefined) return null;
  const final = join(episodeDir(project, n), 'final.mp4');
  if (!(await stat(final).catch(() => null))?.isFile()) return null;
  if (!(await stat(episodeDir(project, video.from)).catch(() => null))?.isDirectory()) return null;
  const dir = shortsDir(project, video.from);
  await mkdir(dir, { recursive: true });
  for (const f of await readdir(dir)) if (mine(n).test(f)) await rm(join(dir, f), { force: true });
  const name = fileOf(n, video.title);
  try {
    await (o.link ?? link)(final, join(dir, name));
  } catch {
    await copyFile(final, join(dir, name));
  }
  await writeShortsReadme(project, video.from);
  return ['episodes', String(video.from), 'shorts', name].join('/');
}

/** One line per short made from video `n`, in the order they were started: its file once it is rendered, or that it isn't yet. */
export async function shortsOf(project: string, n: number): Promise<{ video: number; title: string; file: string | null }[]> {
  const files = await readdir(shortsDir(project, n)).catch(() => [] as string[]);
  const out: { video: number; title: string; file: string | null }[] = [];
  for (const k of await videoNumbers(project)) {
    const v = await readVideo(project, k).catch(() => null);
    if (v?.from !== n) continue;
    out.push({ video: k, title: v.title, file: files.find((f) => mine(k).test(f)) ?? null });
  }
  return out;
}

/** `episodes/<n>/shorts/README.md`: what the folder is, and each short with its file. */
export async function writeShortsReadme(project: string, n: number): Promise<void> {
  const main = await readVideo(project, n).catch(() => null);
  const shorts = await shortsOf(project, n);
  const lines = [
    `# Shorts from video ${n}${main ? ` “${main.title}”` : ''}`,
    '',
    'Each file here is a finished short, ready to post. A short shows one useful moment of the video, whole, and points to the video for the rest.',
    'Mirage writes this folder: a short is edited as a video of its own (its number is in the list), and filed here when its final video is rendered.',
    '',
    ...shorts.map((s) => `- ${s.file ? `\`${s.file}\`` : 'not rendered yet'} — “${s.title}” (video ${s.video})`),
    '',
  ];
  await mkdir(shortsDir(project, n), { recursive: true });
  await writeFile(join(shortsDir(project, n), 'README.md'), lines.join('\n'));
}
