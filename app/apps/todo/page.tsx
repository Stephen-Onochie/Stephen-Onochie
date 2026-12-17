import { Suspense } from 'react'
import type { Metadata } from 'next'
import TodoApp from '@/components/todo/TodoApp'

export const metadata: Metadata = { title: 'To-do' }

export default function TodoPage() {
  return (
    <Suspense>
      <TodoApp />
    </Suspense>
  )
}
