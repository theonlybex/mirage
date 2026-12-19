import { z } from 'zod';
import { ProbeInfoSchema } from './probe.js';
import { strictObject } from './strict.js';
import { TranscriptSchema } from './transcript.js';

export const ClipKindSchema = z.enum(['screen', 'camera', 'talking', 'timelapse']);
export type ClipKind = z.infer<typeof ClipKindSchema>;

// Strict where people edit (notes, moments, kind); the probe and transcript are machine-written and left lenient.
export const ClipSchema = strictObject({
  id: z.string().regex(/^c\d{3,}$/),
  path: z.string().min(1),
  sha256: z.string().length(64),
  /** The file's size when it was catalogued: a file of another size has been replaced since. Absent in catalogs written before this was kept. */
  bytes: z.number().int().nonnegative().optional(),
  probe: ProbeInfoSchema,
  kind: ClipKindSchema,
  transcript: TranscriptSchema.nullable(),
  frames: z.array(z.object({ t: z.number().min(0), file: z.string().min(1) })),
  notes: z.string().default(''),
  moments: z.array(strictObject({ t: z.number().min(0), label: z.string().min(1) })).default([]),
});
export type Clip = z.infer<typeof ClipSchema>;

export const CatalogSchema = strictObject({ version: z.literal(1), clips: z.array(ClipSchema) });
export type Catalog = z.infer<typeof CatalogSchema>;
