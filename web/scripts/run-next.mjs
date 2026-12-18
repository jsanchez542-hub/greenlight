// Next reports anonymous data about its use unless this is set before it loads, and the dashboard
// promises to contact nothing but your n8n. `next telemetry disable` would change the setting of the
// whole computer instead, so every script starts Next here.
process.env.NEXT_TELEMETRY_DISABLED = '1';
await import('next/dist/bin/next');
