import { z } from 'zod'

// Only https streams are allowed: an http stream is blocked on an https page.
export const streamSchema = z.object({
  url: z.string().url().startsWith('https://'),
  format: z.enum(['mp3', 'aac', 'hls']),
  /** HLS only: a TV stream played for its sound. The player loads the lowest video level. */
  audioOnly: z.boolean().optional(),
}).refine((s) => !s.audioOnly || s.format === 'hls', { message: 'audioOnly needs format hls' })

export const stationSchema = z
  .object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string().min(1),
  /** Text inside the colored badge. Short: it must fit a 40px square. */
  short: z.string().min(1).max(5),
  /** Badge background. A light color: the badge text is dark. */
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  group: z.enum(['public', 'army', 'regional', 'religious', 'music', 'arabic', 'tv', 'tvAudio']),
  streams: z.array(streamSchema).default([]),
  /** The broadcaster's own page. The only way to watch a channel that has no open stream. */
  officialUrl: z.string().url().startsWith('https://').optional(),
})
  .refine((s) => s.streams.length > 0 || s.officialUrl !== undefined, {
    message: 'a station needs a stream or an officialUrl',
  })

export const stationListSchema = z.array(stationSchema).superRefine((list, ctx) => {
  const seen = new Set<string>()
  for (const station of list) {
    if (seen.has(station.id)) ctx.addIssue({ code: 'custom', message: `duplicate id: ${station.id}` })
    seen.add(station.id)
  }
})

export type Stream = z.infer<typeof streamSchema>
export type Station = z.infer<typeof stationSchema>

export const groupLabels: Record<Station['group'], string> = {
  public: 'תאגיד השידור',
  army: 'גלי צה"ל',
  regional: 'רדיו אזורי',
  religious: 'רדיו דתי',
  music: 'מוזיקה',
  arabic: 'ערבית',
  tv: 'טלוויזיה',
  tvAudio: 'טלוויזיה – שמע בלבד',
}
