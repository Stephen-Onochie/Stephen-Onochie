export type HairAngle = 'left' | 'right' | 'front' | 'crown'

export interface HairPhoto {
  id: string
  angle: HairAngle
  path: string
  taken_on: string
  created_at: string
}

export interface HairPhotoView extends HairPhoto {
  url: string | null
}
