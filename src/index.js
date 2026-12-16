// ==========================================
// MASTER STUDY BACKEND V1.1
// ==========================================

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const path = url.pathname;
    const method = request.method;

    // ==========================================
    // HOME
    // ==========================================

    if (path === "/" && method === "GET") {
      return Response.json({
        success: true,
        message: "Welcome to Master Study Backend!",
        version: "1.1"
      });
    }

    // ==========================================
    // HEALTH CHECK
    // ==========================================

    if (path === "/api/health" && method === "GET") {
      return Response.json({
        success: true,
        status: "Master Study is running!"
      });
    }

    // ==========================================
    // DATABASE CHECK
    // ==========================================

    if (path === "/api/db-check" && method === "GET") {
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
          message: "Database connection failed"
        }, { status: 500 });
      }
    }

    // ==========================================
    // STUDENT REGISTRATION
    // ==========================================

    if (path === "/api/students" && method === "POST") {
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

        await env.DB.prepare(`
          INSERT INTO students (id, display_name)
          VALUES (?, ?)
        `).bind(studentId, displayName).run();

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

    // ==========================================
    // GET STUDENT
    // ==========================================

    if (
      path.startsWith("/api/students/") &&
      method === "GET" &&
      path.split("/").length === 4
    ) {
      try {
        const studentId = path.split("/")[3];

        const student = await env.DB.prepare(`
          SELECT id, display_name, created_at
          FROM students
          WHERE id = ?
        `).bind(studentId).first();

        if (!student) {
          return Response.json({
            success: false,
            message: "Student not found"
          }, { status: 404 });
        }

        return Response.json({
          success: true,
          student
        });

      } catch (error) {
        return Response.json({
          success: false,
          message: "Failed to retrieve student"
        }, { status: 500 });
      }
    }

    // ==========================================
    // CREATE SUBJECT
    // ==========================================

    if (path === "/api/subjects" && method === "POST") {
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

        await env.DB.prepare(`
          INSERT INTO subjects (id, student_id, name)
          VALUES (?, ?, ?)
        `).bind(
          subjectId,
          studentId,
          subjectName
        ).run();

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

    // ==========================================
    // GET STUDENT SUBJECTS
    // ==========================================

    if (
      path.startsWith("/api/students/") &&
      path.endsWith("/subjects") &&
      method === "GET"
    ) {
      try {
        const studentId = path.split("/")[3];

        const result = await env.DB.prepare(`
          SELECT id, student_id, name
          FROM subjects
          WHERE student_id = ?
          ORDER BY name ASC
        `).bind(studentId).all();

        return Response.json({
          success: true,
          subjects: result.results
        });

      } catch (error) {
        return Response.json({
          success: false,
          message: "Could not retrieve subjects"
        }, { status: 500 });
      }
    }

    // ==========================================
    // START STUDY SESSION
    // ==========================================

    if (
      path === "/api/study-sessions/start" &&
      method === "POST"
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

        const subject = await env.DB.prepare(`
          SELECT id
          FROM subjects
          WHERE id = ? AND student_id = ?
        `).bind(subjectId, studentId).first();

        if (!subject) {
          return Response.json({
            success: false,
            message: "Subject not found"
          }, { status: 404 });
        }

        const active = await env.DB.prepare(`
          SELECT id
          FROM study_sessions
          WHERE student_id = ?
          AND status IN ('running', 'paused')
        `).bind(studentId).first();

        if (active) {
          return Response.json({
            success: false,
            message: "An active session already exists"
          }, { status: 409 });
        }

        const id = crypto.randomUUID();
        const now = new Date().toISOString();

        await env.DB.prepare(`
          INSERT INTO study_sessions (
            id,
            student_id,
            subject_id,
            start_time,
            duration_seconds,
            status,
            accumulated_seconds,
            segment_started_at
          )
          VALUES (?, ?, ?, ?, 0, 'running', 0, ?)
        `).bind(
          id,
          studentId,
          subjectId,
          now,
          now
        ).run();

        return Response.json({
          success: true,
          message: "Study session started",
          session_id: id,
          start_time: now,
          status: "running"
        }, { status: 201 });

      } catch (error) {
        return Response.json({
          success: false,
          message: "Could not start study session"
        }, { status: 500 });
      }
    }

    // ==========================================
    // PAUSE STUDY SESSION
    // ==========================================

    if (
      path === "/api/study-sessions/pause" &&
      method === "POST"
    ) {
      try {
        const body = await request.json();

        const studentId = body.student_id?.trim();
        const sessionId = body.session_id?.trim();

        if (!studentId || !sessionId) {
          return Response.json({
            success: false,
            message: "Student ID and session ID are required"
          }, { status: 400 });
        }

        const session = await env.DB.prepare(`
          SELECT *
          FROM study_sessions
          WHERE id = ? AND student_id = ?
        `).bind(sessionId, studentId).first();

        if (!session || session.status !== "running") {
          return Response.json({
            success: false,
            message: "Running session not found"
          }, { status: 404 });
        }

        const now = new Date();

        const elapsed = Math.max(
          0,
          Math.floor(
            (now.getTime() -
            Date.parse(session.segment_started_at)) / 1000
          )
        );

        const total =
          Number(session.accumulated_seconds || 0) + elapsed;

        await env.DB.prepare(`
          UPDATE study_sessions
          SET status = 'paused',
              paused_at = ?,
              accumulated_seconds = ?,
              duration_seconds = ?,
              segment_started_at = NULL
          WHERE id = ?
          AND student_id = ?
          AND status = 'running'
        `).bind(
          now.toISOString(),
          total,
          total,
          sessionId,
          studentId
        ).run();

        return Response.json({
          success: true,
          message: "Study session paused",
          duration_seconds: total,
          status: "paused"
        });

      } catch (error) {
        return Response.json({
          success: false,
          message: "Could not pause session"
        }, { status: 500 });
      }
    }

    // ==========================================
    // RESUME STUDY SESSION
    // ==========================================

    if (
      path === "/api/study-sessions/resume" &&
      method === "POST"
    ) {
      try {
        const body = await request.json();

        const studentId = body.student_id?.trim();
        const sessionId = body.session_id?.trim();

        if (!studentId || !sessionId) {
          return Response.json({
            success: false,
            message: "Student ID and session ID are required"
          }, { status: 400 });
        }

        const session = await env.DB.prepare(`
          SELECT *
          FROM study_sessions
          WHERE id = ? AND student_id = ?
        `).bind(sessionId, studentId).first();

        if (!session || session.status !== "paused") {
          return Response.json({
            success: false,
            message: "Paused session not found"
          }, { status: 404 });
        }

        const now = new Date().toISOString();

        await env.DB.prepare(`
          UPDATE study_sessions
          SET status = 'running',
              segment_started_at = ?,
              paused_at = NULL
          WHERE id = ?
          AND student_id = ?
          AND status = 'paused'
        `).bind(
          now,
          sessionId,
          studentId
        ).run();

        return Response.json({
          success: true,
          message: "Study session resumed",
          status: "running"
        });

      } catch (error) {
        return Response.json({
          success: false,
          message: "Could not resume session"
        }, { status: 500 });
      }
    }

    // ==========================================
    // STOP STUDY SESSION
    // ==========================================

    if (
      path === "/api/study-sessions/stop" &&
      method === "POST"
    ) {
      try {
        const body = await request.json();

        const studentId = body.student_id?.trim();
        const sessionId = body.session_id?.trim();

        if (!studentId || !sessionId) {
          return Response.json({
            success: false,
            message: "Student ID and session ID are required"
          }, { status: 400 });
        }

        const session = await env.DB.prepare(`
          SELECT *
          FROM study_sessions
          WHERE id = ? AND student_id = ?
        `).bind(sessionId, studentId).first();

        if (
          !session ||
          !["running", "paused"].includes(session.status)
        ) {
          return Response.json({
            success: false,
            message: "Active session not found"
          }, { status: 404 });
        }

        let total = Number(session.accumulated_seconds || 0);

        if (session.status === "running") {
          const elapsed = Math.max(
            0,
            Math.floor(
              (Date.now() -
              Date.parse(session.segment_started_at)) / 1000
            )
          );

          total += elapsed;
        }

        if (total <= 0) {
          return Response.json({
            success: false,
            message: "Study duration must be greater than zero"
          }, { status: 400 });
        }

        const now = new Date().toISOString();

        await env.DB.prepare(`
          UPDATE study_sessions
          SET status = 'completed',
              end_time = ?,
              duration_seconds = ?,
              accumulated_seconds = ?,
              segment_started_at = NULL,
              paused_at = NULL
          WHERE id = ?
          AND student_id = ?
          AND status IN ('running', 'paused')
        `).bind(
          now,
          total,
          total,
          sessionId,
          studentId
        ).run();

        return Response.json({
          success: true,
          message: "Study session completed",
          duration_seconds: total,
          status: "completed",
          end_time: now
        });

      } catch (error) {
        return Response.json({
          success: false,
          message: "Could not stop study session"
        }, { status: 500 });
      }
    }

    // ==========================================
    // STUDY SESSION HISTORY
    // ==========================================

    if (
      path === "/api/study-sessions/history" &&
      method === "GET"
    ) {
      try {
        const studentId = url.searchParams.get("student_id");

        if (!studentId) {
          return Response.json({
            success: false,
            message: "Student ID is required"
          }, { status: 400 });
        }

        const result = await env.DB.prepare(`
          SELECT
            id,
            subject_id,
            start_time,
            end_time,
            duration_seconds,
            status
          FROM study_sessions
          WHERE student_id = ?
          ORDER BY start_time DESC
        `).bind(studentId).all();

        return Response.json({
          success: true,
          sessions: result.results
        });

      } catch (error) {
        return Response.json({
          success: false,
          message: "Could not retrieve study history"
        }, { status: 500 });
      }
    }

    // ==========================================
    // PROGRESS TRACKING
    // ==========================================

    if (
      path === "/api/progress" &&
      method === "GET"
    ) {
      try {
        const studentId = url.searchParams.get("student_id");

        if (!studentId) {
          return Response.json({
            success: false,
            message: "Student ID is required"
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

        const totals = await env.DB.prepare(`
          SELECT
            COUNT(*) AS total_sessions,
            COALESCE(SUM(duration_seconds), 0)
              AS total_seconds,
            COALESCE(AVG(duration_seconds), 0)
              AS average_seconds
          FROM study_sessions
          WHERE student_id = ?
          AND status = 'completed'
        `).bind(studentId).first();

        const subjects = await env.DB.prepare(`
          SELECT
            subjects.id AS subject_id,
            subjects.name AS subject_name,
            COUNT(study_sessions.id) AS total_sessions,
            COALESCE(SUM(study_sessions.duration_seconds), 0)
              AS total_seconds
          FROM subjects
          LEFT JOIN study_sessions
            ON subjects.id = study_sessions.subject_id
            AND study_sessions.status = 'completed'
          WHERE subjects.student_id = ?
          GROUP BY subjects.id, subjects.name
          ORDER BY total_seconds DESC
        `).bind(studentId).all();

        return Response.json({
          success: true,
          progress: {
            total_sessions: totals.total_sessions,
            total_seconds: totals.total_seconds,
            total_hours: Number(
              (totals.total_seconds / 3600).toFixed(2)
            ),
            average_session_seconds: Math.round(
              totals.average_seconds
            ),
            subjects: subjects.results
          }
        });

      } catch (error) {
        return Response.json({
          success: false,
          message: "Could not retrieve progress"
        }, { status: 500 });
      }
    }

    // ==========================================
    // CREATE NOTE
    // ==========================================

    if (path === "/api/notes" && method === "POST") {
      try {
        const body = await request.json();

        const studentId = body.student_id?.trim();
        const subjectId = body.subject_id?.trim() || null;
        const title = body.title?.trim();
        const content = body.content?.trim();

        if (!studentId || !title || !content) {
          return Response.json({
            success: false,
            message: "Student ID, title and content are required"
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

        if (subjectId) {
          const subject = await env.DB.prepare(`
            SELECT id
            FROM subjects
            WHERE id = ? AND student_id = ?
          `).bind(subjectId, studentId).first();

          if (!subject) {
            return Response.json({
              success: false,
              message: "Subject not found"
            }, { status: 404 });
          }
        }

        const noteId = crypto.randomUUID();

        await env.DB.prepare(`
          INSERT INTO notes
          (id, student_id, subject_id, title, content)
          VALUES (?, ?, ?, ?, ?)
        `).bind(
          noteId,
          studentId,
          subjectId,
          title,
          content
        ).run();

        return Response.json({
          success: true,
          message: "Note created successfully",
          note: {
            id: noteId,
            student_id: studentId,
            subject_id: subjectId,
            title,
            content
          }
        }, { status: 201 });

      } catch (error) {
        return Response.json({
          success: false,
          message: "Note creation failed"
        }, { status: 500 });
      }
    }

    // ==========================================
    // GET ALL STUDENT NOTES
    // ==========================================

    if (path === "/api/notes" && method === "GET") {
      try {
        const studentId = url.searchParams.get("student_id");

        if (!studentId) {
          return Response.json({
            success: false,
            message: "Student ID is required"
          }, { status: 400 });
        }

        const result = await env.DB.prepare(`
          SELECT
            id,
            subject_id,
            title,
            content,
            created_at,
            updated_at
          FROM notes
          WHERE student_id = ?
          ORDER BY created_at DESC
        `).bind(studentId).all();

        return Response.json({
          success: true,
          notes: result.results
        });

      } catch (error) {
        return Response.json({
          success: false,
          message: "Could not retrieve notes"
        }, { status: 500 });
      }
    }

    // ==========================================
    // GET INDIVIDUAL NOTE
    // ==========================================

    if (
      path.startsWith("/api/notes/") &&
      method === "GET"
    ) {
      try {
        const noteId = path.split("/")[3];
        const studentId = url.searchParams.get("student_id");

        if (!noteId || !studentId) {
          return Response.json({
            success: false,
            message: "Note ID and student ID are required"
          }, { status: 400 });
        }

        const note = await env.DB.prepare(`
          SELECT *
          FROM notes
          WHERE id = ? AND student_id = ?
        `).bind(noteId, studentId).first();

        if (!note) {
          return Response.json({
            success: false,
            message: "Note not found"
          }, { status: 404 });
        }

        return Response.json({
          success: true,
          note
        });

      } catch (error) {
        return Response.json({
          success: false,
          message: "Could not retrieve note"
        }, { status: 500 });
      }
    }

    // ==========================================
    // UPDATE NOTE
    // ==========================================

    if (
      path.startsWith("/api/notes/") &&
      method === "PUT"
    ) {
      try {
        const noteId = path.split("/")[3];
        const body = await request.json();

        const studentId = body.student_id?.trim();
        const title = body.title?.trim();
        const content = body.content?.trim();

        if (!noteId || !studentId || !title || !content) {
          return Response.json({
            success: false,
            message: "Note ID, student ID, title and content are required"
          }, { status: 400 });
        }

        const note = await env.DB.prepare(`
          SELECT id
          FROM notes
          WHERE id = ? AND student_id = ?
        `).bind(noteId, studentId).first();

        if (!note) {
          return Response.json({
            success: false,
            message: "Note not found"
          }, { status: 404 });
        }

        await env.DB.prepare(`
          UPDATE notes
          SET title = ?,
              content = ?,
              updated_at = CURRENT_TIMESTAMP
          WHERE id = ? AND student_id = ?
        `).bind(
          title,
          content,
          noteId,
          studentId
        ).run();

        return Response.json({
          success: true,
          message: "Note updated successfully",
          note_id: noteId
        });

      } catch (error) {
        return Response.json({
          success: false,
          message: "Note update failed"
        }, { status: 500 });
      }
    }

    // ==========================================
    // DELETE NOTE
    // ==========================================

    if (
      path.startsWith("/api/notes/") &&
      method === "DELETE"
    ) {
      try {
        const noteId = path.split("/")[3];
        const studentId = url.searchParams.get("student_id");

        if (!noteId || !studentId) {
          return Response.json({
            success: false,
            message: "Note ID and student ID are required"
          }, { status: 400 });
        }

        const note = await env.DB.prepare(`
          SELECT id
          FROM notes
          WHERE id = ? AND student_id = ?
        `).bind(noteId, studentId).first();

        if (!note) {
          return Response.json({
            success: false,
            message: "Note not found"
          }, { status: 404 });
        }

        await env.DB.prepare(`
          DELETE FROM notes
          WHERE id = ? AND student_id = ?
        `).bind(noteId, studentId).run();

        return Response.json({
          success: true,
          message: "Note deleted successfully"
        });

      } catch (error) {
        return Response.json({
          success: false,
          message: "Note deletion failed"
        }, { status: 500 });
      }
    }

    // ==========================================
    // UNKNOWN ROUTE
    // ==========================================

    return Response.json({
      success: false,
      message: "Page not found"
    }, { status: 404 });

  }
};
