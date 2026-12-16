import radioJson from './stations.json'
import tvJson from './tv.json'
import { stationListSchema, type Station } from './stations.schema'

export const radioStations: Station[] = stationListSchema.parse(radioJson)
export const tvChannels: Station[] = stationListSchema.parse(tvJson)
