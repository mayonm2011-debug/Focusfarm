export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    // Home route
    if (url.pathname === "/") {
      return Response.json({
        success: true,
        message: "Welcome to Master Study Backend!",
        version: "1.0"
      });
    }

    // Health check
    if (url.pathname === "/api/health") {
      return Response.json({
        success: true,
        status: "Master Study is running!"
      });
    }

    // Database connection test
    if (url.pathname === "/api/db-check") {
      try {
        const result = await env.DB
          .prepare("SELECT 1 AS connected")
          .first();

        return Response.json({
          success: true,
          database: result.connected === 1
            ? "Connected"
            : "Not connected"
        });
      } catch (error) {
        return Response.json({
          success: false,
          error: "Database connection failed"
        }, { status: 500 });
      }
    }

    // Unknown route
    return Response.json({
      success: false,
      message: "Page not found"
    }, { status: 404 });
  }
};
