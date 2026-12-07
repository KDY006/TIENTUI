import type { ChangeEvent } from 'react'
import { formatAmountDraft } from '@/lib/money'

export function amountInputValue(event: ChangeEvent<HTMLInputElement>, previous: string, quick = false) {
  const input = event.currentTarget
  const nativeEvent = event.nativeEvent as InputEvent
  if (nativeEvent.isComposing) return input.value
  const next = formatAmountDraft(input.value, previous, input.selectionStart ?? input.value.length, quick, nativeEvent.inputType)
  if (input.value !== next.value) {
    input.value = next.value
    input.setSelectionRange(next.caret, next.caret)
  }
  return next.value
}
