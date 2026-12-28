// Vercel runs this for every address under /api.
import { handle } from "../server/app.js";
export const GET = handle;
export const POST = handle;
