// Who made the agent. A vendor colours the saddle patch, the bubble trail and the name tag dot.
// Colours and names only, never a logo. Pure: no Orca API, no DOM.

export type Vendor = { id: string; label: string; color: string }

export const UNKNOWN_VENDOR: Vendor = { id: 'other', label: 'Other', color: '#9AA3B5' }

/** Order matters: the first vendor whose pattern matches the agent kind wins. */
const VENDORS: readonly (Vendor & { match: RegExp })[] = [
  { id: 'anthropic', label: 'Claude', color: '#E08A5B', match: /claude|anthropic/ },
  { id: 'openai', label: 'OpenAI', color: '#35C2A1', match: /codex|openai|gpt|chatgpt/ },
  { id: 'google', label: 'Gemini', color: '#B08CF0', match: /gemini|google/ },
  { id: 'deepseek', label: 'DeepSeek', color: '#5B8DEF', match: /deepseek/ },
  { id: 'xai', label: 'Grok', color: '#E6E8F2', match: /grok|xai/ },
  { id: 'mistral', label: 'Mistral', color: '#F2C14E', match: /mistral|devstral|codestral/ },
  { id: 'alibaba', label: 'Qwen', color: '#C77DBB', match: /qwen|alibaba/ }
]

/** `kind` is what Orca calls the agent (`claude`, `codex`, ...). A tool that runs models of
 *  several vendors (or one Orca does not name) lands on `UNKNOWN_VENDOR`. */
export function vendorOf(kind: string | null | undefined): Vendor {
  if (!kind) {
    return UNKNOWN_VENDOR
  }
  const name = kind.toLowerCase()
  const found = VENDORS.find((vendor) => vendor.match.test(name))
  return found ? { id: found.id, label: found.label, color: found.color } : UNKNOWN_VENDOR
}

/** The vendors present in a pod, in table order, for the legend. */
export function vendorsOf(kinds: readonly (string | null)[]): Vendor[] {
  const seen = new Map<string, Vendor>()
  for (const kind of kinds) {
    const vendor = vendorOf(kind)
    seen.set(vendor.id, vendor)
  }
  const order = [...VENDORS.map((v) => v.id), UNKNOWN_VENDOR.id]
  return [...seen.values()].sort((a, b) => order.indexOf(a.id) - order.indexOf(b.id))
}
