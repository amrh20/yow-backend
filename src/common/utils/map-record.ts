export function mapToRecord(
  value: Map<string, string> | Record<string, string> | undefined | null,
): Record<string, string> {
  if (!value) {
    return {};
  }
  if (value instanceof Map) {
    return Object.fromEntries(value.entries());
  }
  return { ...value };
}
