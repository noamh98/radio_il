import { z } from 'zod'

// Only https streams are allowed: an http stream is blocked on an https page.
export const streamSchema = z.object({
  url: z.string().url().startsWith('https://'),
  format: z.enum(['mp3', 'aac', 'hls']),
  /** HLS only: a TV stream played for its sound. The player loads the lowest video level. */
  audioOnly: z.boolean().optional(),
}).refine((s) => !s.audioOnly || s.format === 'hls', { message: 'audioOnly needs format hls' })

export const tvCategories = ['main', 'news', 'entertainment', 'kids', 'religion'] as const
export type TvCategory = (typeof tvCategories)[number]

export const stationSchema = z
  .object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string().min(1),
  /** Text inside the colored badge. Short: it must fit a 40px square. */
  short: z.string().min(1).max(5),
  /** Badge background. A light color: the badge text is dark. */
  color: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
  group: z.enum(['public', 'army', 'regional', 'religious', 'music', 'arabic', 'tv', 'tvAudio']),
  /** TV only: the section of the TV screen that lists the channel. */
  category: z.enum(tvCategories).optional(),
  streams: z.array(streamSchema).default([]),
  /** The broadcaster's own page. The only way to watch a channel that has no open stream. */
  officialUrl: z.string().url().startsWith('https://').optional(),
})
  .refine((s) => s.streams.length > 0 || s.officialUrl !== undefined, {
    message: 'a station needs a stream or an officialUrl',
  })
  .refine((s) => s.category === undefined || s.group === 'tv', {
    message: 'category is for group tv only',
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

/** Order of the sections on the radio screen. */
export const radioGroupOrder = ['public', 'army', 'regional', 'religious', 'music', 'arabic', 'tvAudio'] as const satisfies readonly Station['group'][]

export const tvCategoryLabels: Record<TvCategory, string> = {
  main: 'ערוצים ראשיים',
  news: 'חדשות ואקטואליה',
  entertainment: 'בידור וסדרות',
  kids: 'ילדים',
  religion: 'דת ותרבות',
}
