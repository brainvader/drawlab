import { Shapes } from 'lucide-react'
import { faceTemplate } from '@/core/template'
import { useCreator } from '@/store/creator'
import type { RailItem } from '@/store/creator'
import { cn } from '@/lib/utils'

// Listed top of the head to chin, the way artists usually work through a face.
const order: RailItem[] = ['hair_front', 'hair_back', 'outline', 'eyebrow', 'eye', 'nose', 'mouth', 'free']
const label = (item: RailItem) => item === 'free' ? '自由配置' : faceTemplate.slots.find(s => s.slot === item)!.label

export function CategoryRail() {
  const { activeSlot, setActiveSlot, character } = useCreator()
  return (
    <nav aria-label="部位" className="flex flex-col gap-1 border-r bg-background p-2">
      {order.map(item => {
        const filled = item === 'free' ? character.layers.some(l => l.slot === 'free') : character.layers.some(l => l.slot === item)
        return (
          <button key={item} onClick={() => setActiveSlot(item)} aria-current={activeSlot === item}
            className={cn('relative flex w-16 items-center justify-center gap-1 px-1 py-3 text-xs text-muted-foreground hover:bg-muted', activeSlot === item && 'bg-secondary font-semibold text-foreground', item === 'free' && 'mt-2 flex-col border-t pt-4 text-[11px]')}>
            {item === 'free' && <Shapes className="size-4" />}
            {label(item)}
            {filled && <span className="absolute top-1.5 right-1.5 size-1.5 rounded-full bg-violet-500" />}
          </button>
        )
      })}
    </nav>
  )
}

export { label as railLabel }
