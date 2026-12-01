'use client'

import Link from 'next/link'
import type { ComponentProps } from 'react'
import { localizePath } from '@/lib/i18n'
import { useLocale } from './locale-provider'

type LinkProps = Omit<ComponentProps<typeof Link>, 'href'> & { href: string }

export default function LocalizedLink({ href, ...props }: LinkProps) {
  return <Link href={localizePath(href, useLocale())} {...props} />
}
