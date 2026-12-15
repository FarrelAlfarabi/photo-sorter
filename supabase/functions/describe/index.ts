// POST { images: [{ id, base64, mimeType }] } (1 to 10 small previews) -> one short description per photo.
// Counts against the user's allowance: 100 free a month, then trip pack photos.
import { describeHandler } from "../_shared/handlers.ts";
import { serve } from "../_shared/server.ts";

serve(describeHandler);
