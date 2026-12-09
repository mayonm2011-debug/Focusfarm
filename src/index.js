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
    // Student Registration API
    if (url.pathname === "/api/students" && request.method === "POST") {
      try {
        const body = await request.json();
        const displayName = body.display_name?.trim();

        if (!displayName) {
          return Response.json({
            success: false,
            message: "Student name is required"
          }, { status: 400 });
        }

        const studentId = crypto.randomUUID();

        await env.DB.prepare(
          "INSERT INTO students (id, display_name) VALUES (?, ?)"
        ).bind(studentId, displayName).run();

        return Response.json({
          success: true,
          message: "Student registered successfully",
          student: {
            id: studentId,
            display_name: displayName
          }
        }, { status: 201 });

      } catch (error) {
        return Response.json({
          success: false,
          message: "Student registration failed"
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
