import IvenModule from '@/components/iven/IvenModule'
import RoomExperience from '@/components/dorm/RoomExperience'

export default function DormPage() {
  return (
    <IvenModule
      title="Dorm OS"
      right={
        <span className="tabular-nums text-[11px] tracking-[0.06em]" style={{ color: 'var(--iven-muted)' }}>
          WILEY HALL · 3D
        </span>
      }
    >
      <RoomExperience />
    </IvenModule>
  )
}
