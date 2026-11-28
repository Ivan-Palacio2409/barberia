import { describe, it, expect, beforeEach, vi } from 'vitest'
import { renderHook, act } from '@testing-library/react'
import { useHideOnScroll } from '@/hooks/useHideOnScroll'

function scrollA(y: number) {
  Object.defineProperty(window, 'scrollY', { value: y, configurable: true })
  act(() => {
    window.dispatchEvent(new Event('scroll'))
  })
}

describe('useHideOnScroll', () => {
  beforeEach(() => {
    vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
      cb(0)
      return 0
    })
    Object.defineProperty(window, 'innerHeight', { value: 800, configurable: true })
    Object.defineProperty(document.documentElement, 'scrollHeight', { value: 5000, configurable: true })
    Object.defineProperty(window, 'scrollY', { value: 0, configurable: true })
  })

  it('está visible arriba del todo', () => {
    const { result } = renderHook(() => useHideOnScroll())
    expect(result.current.hidden).toBe(false)
  })

  it('se oculta al bajar y reaparece apenas se sube un poco', () => {
    const { result } = renderHook(() => useHideOnScroll())
    scrollA(200)
    scrollA(260)
    expect(result.current.hidden).toBe(true)
    scrollA(255) // sube solo 5px
    expect(result.current.hidden).toBe(false)
  })

  it('siempre visible cerca del tope', () => {
    const { result } = renderHook(() => useHideOnScroll())
    scrollA(300)
    scrollA(400)
    expect(result.current.hidden).toBe(true)
    scrollA(40)
    expect(result.current.hidden).toBe(false)
  })

  it('con disabled=true nunca se oculta', () => {
    const { result } = renderHook(() => useHideOnScroll({ disabled: true }))
    scrollA(300)
    scrollA(500)
    expect(result.current.hidden).toBe(false)
  })
})
