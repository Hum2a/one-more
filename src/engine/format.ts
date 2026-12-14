/** Group digits the same way in every locale so battle text does not depend on the runtime locale. */
export function formatYen(amount: number): string {
  const negative = amount < 0
  const digits = Math.abs(Math.trunc(amount)).toString()
  const grouped = digits.replace(/\B(?=(\d{3})+(?!\d))/g, ',')
  return negative ? `-${grouped}` : grouped
}
