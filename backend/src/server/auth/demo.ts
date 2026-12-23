/** One-click demo logins (seeded *@demo.in accounts): on in development, off in production unless DEMO_LOGIN=1. */
export const demoLoginEnabled = () => process.env.NODE_ENV !== "production" || process.env.DEMO_LOGIN === "1";
