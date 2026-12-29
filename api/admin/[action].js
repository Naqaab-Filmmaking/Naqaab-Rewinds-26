// Vercel runs this for every address under /api/admin.
import { handleAdmin } from "../../server/panel.js";
export const GET = handleAdmin;
export const POST = handleAdmin;
