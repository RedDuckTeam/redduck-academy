import type { ReactNode } from 'react'
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen } from '@testing-library/react'

// The `-` prefix keeps the router generator from treating this file as a route.

// Stand-in for the file-route API: hands the page its params/search without booting a router.
vi.mock('@tanstack/react-router', () => ({
  createFileRoute: () => (options: Record<string, unknown>) => ({
    options,
    useParams: () => ({ userId: 'u1', courseSlug: 'solidity', lessonSlug: 'quiz' }),
    useSearch: () => ({ email: 'learner@example.com' }),
  }),
  Link: ({ children }: { children: ReactNode }) => <a>{children}</a>,
}))

// Rich text is Lexical JSON in production; a plain span keeps the labels queryable.
vi.mock('@/components/content/rich-text', () => ({
  RichText: ({ data }: { data: { text: string } | null }) => (data ? <span>{data.text}</span> : null),
}))
vi.mock('@/components/pages/lesson/project/submission-review-tabs', () => ({
  SubmissionReviewTabs: () => null,
}))

const lessonDetail = vi.fn()
vi.mock('@/hooks/api/admin/useAdminUserLessonDetail', () => ({
  useAdminUserLessonDetail: () => lessonDetail(),
}))

import { Route } from './$userId.$courseSlug.$lessonSlug'

const rich = (text: string) => ({ text })

const questions = [
  {
    id: 'q1',
    order: 1,
    parentId: 1,
    isMultipleChoices: false,
    question: rich('What does keccak256 return?'),
    options: [
      { id: 'q1-a', order: 1, parentId: 'q1', label: rich('A 32-byte hash') },
      { id: 'q1-b', order: 2, parentId: 'q1', label: rich('A 20-byte address') },
    ],
  },
  {
    id: 'q2',
    order: 2,
    parentId: 1,
    isMultipleChoices: true,
    question: rich('Select every value type.'),
    options: [
      { id: 'q2-a', order: 1, parentId: 'q2', label: rich('bool') },
      { id: 'q2-b', order: 2, parentId: 'q2', label: rich('uint256') },
      { id: 'q2-c', order: 3, parentId: 'q2', label: rich('string') },
    ],
  },
]

function renderPage(detail: Record<string, unknown>) {
  lessonDetail.mockReturnValue({
    isPending: false,
    isError: false,
    data: { title: 'Quiz', type: 'test', questions, ...detail },
  })
  const Page = Route.options.component as () => ReactNode
  return render(<Page />)
}

// The option's <label> carries the grading colour; its control carries the lock.
const optionRow = (label: string) => screen.getByText(label).closest('label') as HTMLLabelElement
const optionControl = (label: string) => optionRow(label).querySelector('button') as HTMLButtonElement

describe('admin user lesson page — test answers', () => {
  beforeEach(() => lessonDetail.mockReset())

  it('shows a passed test as graded and read-only', () => {
    renderPage({
      isCompleted: true,
      userAnswers: { q1: ['q1-a'], q2: ['q2-a', 'q2-b'] },
      correctAnswers: { q1: ['q1-a'], q2: ['q2-a', 'q2-b'] },
    })

    for (const label of ['A 32-byte hash', 'bool', 'uint256']) {
      expect(optionRow(label).className).toContain('text-success')
      expect(optionControl(label).disabled).toBe(true)
    }
    for (const label of ['A 20-byte address', 'string']) {
      expect(optionRow(label).className).not.toContain('text-success')
      expect(optionControl(label).disabled).toBe(true)
    }
    // The learner's picks are still the checked controls.
    expect(optionControl('A 32-byte hash').getAttribute('data-state')).toBe('checked')
    expect(optionControl('string').getAttribute('data-state')).toBe('unchecked')
  })

  it('marks a pick that is not in the key as wrong', () => {
    renderPage({
      isCompleted: true,
      userAnswers: { q1: ['q1-b'], q2: ['q2-a', 'q2-b'] },
      correctAnswers: { q1: ['q1-a'], q2: ['q2-a', 'q2-b'] },
    })

    expect(optionRow('A 20-byte address').className).toContain('text-primary')
    expect(optionRow('A 32-byte hash').className).toContain('text-success')
  })

  it('leaves an unsubmitted test ungraded', () => {
    renderPage({ isCompleted: false, userAnswers: null, correctAnswers: null })

    expect(screen.getByText('User has not submitted this test yet.')).toBeTruthy()
    for (const label of ['A 32-byte hash', 'A 20-byte address', 'bool', 'uint256', 'string']) {
      expect(optionRow(label).className).not.toContain('text-success')
      expect(optionRow(label).className).not.toContain('text-primary')
    }
  })
})
