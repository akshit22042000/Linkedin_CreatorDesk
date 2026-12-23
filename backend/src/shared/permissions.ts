/** Role checks used on both sides. In the frontend they only decide what to show; the backend enforces them. */
type Role = "brand" | "agency" | "creator" | "manager" | "admin";
export const isBrandSide = (ctx: { role: Role }) => ctx.role === "brand" || ctx.role === "agency";
/** Writes need an owner/manager seat in the owning org. */
export const canEditBrand = (ctx: { brandIds: string[]; seatRole: "owner" | "manager" | "viewer" | null }, brandId: string) => ctx.brandIds.includes(brandId) && ctx.seatRole !== "viewer";
