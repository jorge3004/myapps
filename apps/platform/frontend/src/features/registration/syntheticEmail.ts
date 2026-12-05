export function isSyntheticEmail(email: string): boolean {
  return email.length <= 77 &&
    /^[a-z0-9!#$%&'*+/=?^_`{|}~-]+(?:\.[a-z0-9!#$%&'*+/=?^_`{|}~-]+)*@example\.test$/i.test(email)
}
