/* eslint-disable @next/next/no-img-element */
import { initials } from "@/lib/format";
export function Avatar({ name, src, size = 36 }: { name: string; src?: string | null; size?: number }) {
  return <span className="avatar" style={{ width: size, height: size, fontSize: size * 0.38 }}>{src ? <img src={src} alt={name} /> : initials(name)}</span>;
}
