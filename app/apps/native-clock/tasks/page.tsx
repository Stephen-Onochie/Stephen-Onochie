import { redirect } from 'next/navigation'

// Was a second task manager with its own UI. There is one now.
export default function NativeClockTasksPage() {
  redirect('/apps/todo')
}
