// POST { request, photos: [{ id, description, tags }] } -> groups. Text only: no photo is sent. Free, capped per day.
import { sortHandler } from "../_shared/handlers.ts";
import { serve } from "../_shared/server.ts";

serve(sortHandler);
