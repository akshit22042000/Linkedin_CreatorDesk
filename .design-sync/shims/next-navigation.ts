// Design-bundle stand-in for next/navigation: no router exists inside Claude Design previews.
const noop = () => {};
export function useRouter() { return { push: noop, replace: noop, refresh: noop, back: noop, forward: noop, prefetch: noop }; }
export function usePathname() { return "/"; }
export function useSearchParams() { return new URLSearchParams(); }
