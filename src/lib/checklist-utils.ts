import type { ChecklistAnswer, ChecklistType } from '@/types'
import { CHECKLIST_TEMPLATES } from './constants'

export type AnswersState = Record<string, ChecklistAnswer[]>

export function emptyAnswers(type: ChecklistType): AnswersState {
  const template = CHECKLIST_TEMPLATES[type]
  const state: AnswersState = {}
  for (const section of template.sections) {
    state[section.id] = section.items.map((item) => ({ itemId: item.id, value: null, note: '' }))
  }
  return state
}

export function answersFromStored(data: Record<string, ChecklistAnswer[]> | null | undefined): AnswersState {
  return data ? { ...data } : {}
}

export function setAnswer(
  state: AnswersState,
  sectionId: string,
  itemId: string,
  patch: Partial<ChecklistAnswer>,
): AnswersState {
  const list = state[sectionId] ?? []
  const exists = list.some((a) => a.itemId === itemId)
  const next = exists
    ? list.map((a) => (a.itemId === itemId ? { ...a, ...patch } : a))
    : [...list, { itemId, value: null, ...patch }]
  return { ...state, [sectionId]: next }
}

export function getAnswer(state: AnswersState, sectionId: string, itemId: string): ChecklistAnswer | undefined {
  return state[sectionId]?.find((a) => a.itemId === itemId)
}

export function computeProgress(type: ChecklistType, state: AnswersState) {
  const template = CHECKLIST_TEMPLATES[type]
  let total = 0
  let answered = 0
  let issues = 0
  for (const section of template.sections) {
    for (const item of section.items) {
      total += 1
      const answer = getAnswer(state, section.id, item.id)
      if (answer?.value !== null && answer?.value !== undefined && answer?.value !== '') {
        answered += 1
        if (answer.value === 'M' || answer.value === 'NO') issues += 1
      }
    }
  }
  return { total, answered, issues, complete: total > 0 && answered === total, percent: total ? Math.round((answered / total) * 100) : 100 }
}

export function hasIssues(state: AnswersState): boolean {
  return Object.values(state).some((list) => list.some((a) => a.value === 'M' || a.value === 'NO'))
}
