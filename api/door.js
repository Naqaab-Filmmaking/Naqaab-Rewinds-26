// Vercel runs this for /admin and the two files of that page (see "rewrites" in vercel.json).
export { handlePage as GET, handlePage as HEAD } from "../server/panel.js";
