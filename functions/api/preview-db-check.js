export async function onRequestGet({ env }) {
  const headers = {
    "Content-Type": "application/json",
    "Cache-Control": "no-store"
  };

  try {
    if (!env.DB) {
      return Response.json(
        { isolated: false, error: "DB binding missing" },
        { status: 503, headers }
      );
    }

    const marker = await env.DB.prepare(
      "SELECT 1 AS found FROM sqlite_master WHERE type = 'table' AND name = ? LIMIT 1"
    ).bind("preview_db_marker").first();

    return Response.json(
      { isolated: marker?.found === 1 },
      { headers }
    );
  } catch {
    return Response.json(
      { isolated: false, error: "Database check failed" },
      { status: 503, headers }
    );
  }
}
