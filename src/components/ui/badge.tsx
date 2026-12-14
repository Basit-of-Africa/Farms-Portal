/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Adapted from shadcn/ui (MIT). Styled with the portal design tokens in src/index.css.
 */

import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/src/lib/utils';

const badgeVariants = cva('inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset', {
  variants: {
    variant: {
      default: 'bg-utility-brand-50 text-utility-brand-700 ring-utility-brand-200',
      success: 'bg-utility-green-50 text-utility-green-700 ring-utility-green-200',
      warning: 'bg-utility-yellow-50 text-utility-yellow-700 ring-utility-yellow-200',
      destructive: 'bg-utility-red-50 text-utility-red-700 ring-utility-red-200',
      muted: 'bg-utility-neutral-50 text-utility-neutral-700 ring-utility-neutral-200',
      outline: 'bg-primary text-secondary ring-primary'
    }
  },
  defaultVariants: { variant: 'default' }
});

export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {}

export const Badge = ({ className, variant, ...props }: BadgeProps) => <span className={cn(badgeVariants({ variant }), className)} {...props} />;
