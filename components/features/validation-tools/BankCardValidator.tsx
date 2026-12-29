'use client';

import { ValidationField } from './validation-utils';

export default function BankCardValidator() {
  return <ValidationField kind="card" standalone />;
}
