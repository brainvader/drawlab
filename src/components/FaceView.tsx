import type { ReactNode, SVGProps } from 'react'
import { Part } from '@/components/Vector'
import type { Character } from '@/core/character'
import { place, transformAttr } from '@/core/render'
import { faceTemplate } from '@/core/template'
import { lookupFor } from '@/store/creator'

/** The area of the canvas a face with its hair occupies, for views that show only the face. */
export const faceArea = [90, 95, 420, 440] as const

/** A character drawn as it is, with no editing handles. */
export function FaceView({ character, scope, viewBox, children, ...rest }: { character: Character; scope: string; viewBox?: readonly number[]; children?: ReactNode } & Omit<SVGProps<SVGSVGElement>, 'viewBox'>) {
  return (
    <svg viewBox={(viewBox ?? [0, 0, faceTemplate.width, faceTemplate.height]).join(' ')} {...rest}>
      {place(character, lookupFor(character)).map(p => <g key={p.key} transform={transformAttr(p.abs, p.part)}><Part part={p.part} scope={`${scope}-${p.key}`} /></g>)}
      {children}
    </svg>
  )
}
