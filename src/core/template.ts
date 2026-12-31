import type { ViewBox } from './import'

export type Slot = 'hair_back' | 'outline' | 'eye' | 'eyebrow' | 'nose' | 'mouth' | 'hair_front'
export type Box = [number, number, number, number]
export interface SlotSpec { slot: Slot; label: string; box: Box; accepts: string[]; pair?: boolean }
export interface Template { id: 'face'; width: number; height: number; slots: SlotSpec[] }

// Slots in draw order, back to front. A paired slot's box is the viewer's left side;
// the right side is its mirror image about the canvas's vertical center line.
export const faceTemplate: Template = {
  id: 'face', width: 600, height: 600,
  slots: [
    { slot: 'hair_back', label: '後ろ髪', box: [100, 100, 400, 420], accepts: ['hair-back', 'hair'] },
    { slot: 'outline', label: '輪郭', box: [150, 150, 300, 300], accepts: ['outline'] },
    { slot: 'eye', label: '目', box: [203, 272, 64, 44], accepts: ['eye'], pair: true },
    { slot: 'eyebrow', label: '眉', box: [198, 240, 74, 22], accepts: ['eyebrow'], pair: true },
    { slot: 'nose', label: '鼻', box: [284, 325, 32, 34], accepts: ['nose'] },
    { slot: 'mouth', label: '口', box: [260, 365, 80, 40], accepts: ['mouth'] },
    { slot: 'hair_front', label: '前髪', box: [140, 120, 320, 150], accepts: ['hair-front', 'hair'] },
  ],
}

export const slotSpec = (slot: Slot) => faceTemplate.slots.find(s => s.slot === slot)!

/** Box for parts outside the template: centered on the canvas. */
export const freeBox: Box = [faceTemplate.width / 2 - 130, faceTemplate.height / 2 - 130, 260, 260]

/** Uniform scale and offset that center a viewBox inside a box. */
export function fit(viewBox: ViewBox, box: Box) {
  const scale = Math.min(box[2] / viewBox[2], box[3] / viewBox[3])
  return { x: box[0] + (box[2] - viewBox[2] * scale) / 2, y: box[1] + (box[3] - viewBox[3] * scale) / 2, scale }
}
