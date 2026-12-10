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

    // Get Student Information API
    if (url.pathname.startsWith("/api/students/") && request.method === "GET") {
      try {
        const studentId = url.pathname.split("/")[3];

        if (!studentId) {
          return Response.json({
            success: false,
            message: "Student ID is required"
          }, { status: 400 });
        }

        const student = await env.DB.prepare(
          "SELECT id, display_name, created_at FROM students WHERE id = ?"
        ).bind(studentId).first();

        if (!student) {
          return Response.json({
            success: false,
            message: "Student not found"
          }, { status: 404 });
        }

        return Response.json({
          success: true,
          student: student
        });

      } catch (error) {
        return Response.json({
          success: false,
          message: "Failed to retrieve student"
        }, { status: 500 });
      }
    }
    // Create Subject API
    if (url.pathname === "/api/subjects" && request.method === "POST") {
      try {
        const body = await request.json();
        const studentId = body.student_id?.trim();
        const subjectName = body.name?.trim();

        if (!studentId || !subjectName) {
          return Response.json({
            success: false,
            message: "Student ID and subject name are required"
          }, { status: 400 });
        }

        const student = await env.DB.prepare(
          "SELECT id FROM students WHERE id = ?"
        ).bind(studentId).first();

        if (!student) {
          return Response.json({
            success: false,
            message: "Student not found"
          }, { status: 404 });
        }

        const subjectId = crypto.randomUUID();

        await env.DB.prepare(
          "INSERT INTO subjects (id, student_id, name) VALUES (?, ?, ?)"
        ).bind(subjectId, studentId, subjectName).run();

        return Response.json({
          success: true,
          message: "Subject created successfully",
          subject: {
            id: subjectId,
            student_id: studentId,
            name: subjectName
          }
        }, { status: 201 });

      } catch (error) {
        return Response.json({
          success: false,
          message: "Subject creation failed"
        }, { status: 500 });
      }
    }
   // Start Study Session API
if (
  url.pathname === "/api/study-sessions/start" &&
  request.method === "POST"
) {
  try {
    const body = await request.json();

    const studentId = body.student_id?.trim();
    const subjectId = body.subject_id?.trim();

    if (!studentId || !subjectId) {
      return Response.json({
        success: false,
        message: "Student ID and subject ID are required"
      }, { status: 400 });
    }

    // Verify that the subject belongs to the student
    const subject = await env.DB.prepare(
      "SELECT id FROM subjects WHERE id = ? AND student_id = ?"
    ).bind(subjectId, studentId).first();

    if (!subject) {
      return Response.json({
        success: false,
        message: "Subject not found for this student"
      }, { status: 404 });
    }

    // Check for an existing active session
    const activeSession = await env.DB.prepare(
      "SELECT id FROM study_sessions WHERE student_id = ? AND end_time IS NULL"
    ).bind(studentId).first();

    if (activeSession) {
      return Response.json({
        success: false,
        message: "A study session is already active"
      }, { status: 409 });
    }

    // Create a new study session
    const sessionId = crypto.randomUUID();
    const startTime = new Date().toISOString();

    await env.DB.prepare(
      `INSERT INTO study_sessions
      (id, student_id, subject_id, start_time)
      VALUES (?, ?, ?, ?)`
    ).bind(
      sessionId,
      studentId,
      subjectId,
      startTime
    ).run();

    return Response.json({
      success: true,
      message: "Study session started",
      session: {
        id: sessionId,
        student_id: studentId,
        subject_id: subjectId,
        start_time: startTime
      }
    }, { status: 201 });

  } catch (error) {
    return Response.json({
      success: false,
      message: "Could not start study session"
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
