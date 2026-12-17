'use client'

import { memo } from 'react'
import { WIDGET_MAP } from './registry'

// Memoized so dragging a widget moves its box without re-rendering its charts.
export default memo(function WidgetBody({ id }: { id: string }) {
  const Widget = WIDGET_MAP[id].component
  return <Widget />
})
