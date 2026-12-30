import { createApp } from "./app.js";
import { migrate } from "./migrate.js";

const port = Number(process.env.PORT ?? 4000);

await migrate();
createApp().listen(port, () => console.log(`ApplyTrack API on http://localhost:${port}`));
