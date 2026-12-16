import { z } from 'zod'

// Only https streams are allowed: an http stream is blocked on an https page.
export const streamSchema = z.object({
  url: z.string().url().startsWith('https://'),
  format: z.enum(['mp3', 'aac', 'hls']),
})

export const stationSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/),
  name: z.string().min(1),
  group: z.enum(['public', 'army', 'regional', 'religious', 'music', 'arabic', 'tv']),
  streams: z.array(streamSchema).min(1),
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
