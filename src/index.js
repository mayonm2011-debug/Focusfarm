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
   
// ==========================================
// MASTER STUDY - ADVANCED STUDY TIMER API
// ==========================================

// 1. START STUDY SESSION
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

    const subject = await env.DB.prepare(
      "SELECT id FROM subjects WHERE id = ? AND student_id = ?"
    ).bind(subjectId, studentId).first();

    if (!subject) {
      return Response.json({
        success: false,
        message: "Subject not found"
      }, { status: 404 });
    }

    const active = await env.DB.prepare(
      "SELECT id FROM study_sessions WHERE student_id = ? AND status IN ('running', 'paused')"
    ).bind(studentId).first();

    if (active) {
      return Response.json({
        success: false,
        message: "An active study session already exists"
      }, { status: 409 });
    }

    const id = crypto.randomUUID();
    const now = new Date().toISOString();

    await env.DB.prepare(`
      INSERT INTO study_sessions
      (id, student_id, subject_id, start_time,
       duration_seconds, status, accumulated_seconds,
       segment_started_at)
      VALUES (?, ?, ?, ?, 0, 'running', 0, ?)
    `).bind(id, studentId, subjectId, now, now).run();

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


// 2. PAUSE STUDY SESSION
if (
  url.pathname === "/api/study-sessions/pause" &&
  request.method === "POST"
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

    const session = await env.DB.prepare(
      "SELECT * FROM study_sessions WHERE id = ? AND student_id = ?"
    ).bind(sessionId, studentId).first();

    if (!session || session.status !== "running") {
      return Response.json({
        success: false,
        message: "Running session not found"
      }, { status: 404 });
    }

    const now = new Date();
    const elapsed = Math.max(
      0,
      Math.floor((now.getTime() - Date.parse(session.segment_started_at)) / 1000)
    );

    const total = session.accumulated_seconds + elapsed;

    await env.DB.prepare(`
      UPDATE study_sessions
      SET status = 'paused',
          paused_at = ?,
          accumulated_seconds = ?,
          duration_seconds = ?,
          segment_started_at = NULL
      WHERE id = ? AND student_id = ? AND status = 'running'
    `).bind(
      now.toISOString(), total, total, sessionId, studentId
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


// 3. RESUME STUDY SESSION
if (
  url.pathname === "/api/study-sessions/resume" &&
  request.method === "POST"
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

    const session = await env.DB.prepare(
      "SELECT * FROM study_sessions WHERE id = ? AND student_id = ?"
    ).bind(sessionId, studentId).first();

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
      WHERE id = ? AND student_id = ? AND status = 'paused'
    `).bind(now, sessionId, studentId).run();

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


// 4. STOP STUDY SESSION
if (
  url.pathname === "/api/study-sessions/stop" &&
  request.method === "POST"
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

    const session = await env.DB.prepare(
      "SELECT * FROM study_sessions WHERE id = ? AND student_id = ?"
    ).bind(sessionId, studentId).first();

    if (!session || !["running", "paused"].includes(session.status)) {
      return Response.json({
        success: false,
        message: "Active session not found"
      }, { status: 404 });
    }

    let total = session.accumulated_seconds;

    if (session.status === "running") {
      const elapsed = Math.max(
        0,
        Math.floor(
          (Date.now() - Date.parse(session.segment_started_at)) / 1000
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
      WHERE id = ? AND student_id = ?
        AND status IN ('running', 'paused')
    `).bind(
      now, total, total, sessionId, studentId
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


// 5. STUDY SESSION HISTORY
if (
  url.pathname === "/api/study-sessions/history" &&
  request.method === "GET"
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
      SELECT id, subject_id, start_time, end_time,
             duration_seconds, status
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
// MASTER STUDY - NOTES API
// ==========================================

// 1. CREATE NOTE
if (
  url.pathname === "/api/notes" &&
  request.method === "POST"
) {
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
      const subject = await env.DB.prepare(
        "SELECT id FROM subjects WHERE id = ? AND student_id = ?"
      ).bind(subjectId, studentId).first();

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
        title: title,
        content: content
      }
    }, { status: 201 });

  } catch (error) {
    return Response.json({
      success: false,
      message: "Note creation failed"
    }, { status: 500 });
  }
}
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
   
// ==========================================
// MASTER STUDY - ADVANCED STUDY TIMER API
// ==========================================

// 1. START STUDY SESSION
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

    const subject = await env.DB.prepare(
      "SELECT id FROM subjects WHERE id = ? AND student_id = ?"
    ).bind(subjectId, studentId).first();

    if (!subject) {
      return Response.json({
        success: false,
        message: "Subject not found"
      }, { status: 404 });
    }

    const active = await env.DB.prepare(
      "SELECT id FROM study_sessions WHERE student_id = ? AND status IN ('running', 'paused')"
    ).bind(studentId).first();

    if (active) {
      return Response.json({
        success: false,
        message: "An active study session already exists"
      }, { status: 409 });
    }

    const id = crypto.randomUUID();
    const now = new Date().toISOString();

    await env.DB.prepare(`
      INSERT INTO study_sessions
      (id, student_id, subject_id, start_time,
       duration_seconds, status, accumulated_seconds,
       segment_started_at)
      VALUES (?, ?, ?, ?, 0, 'running', 0, ?)
    `).bind(id, studentId, subjectId, now, now).run();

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


// 2. PAUSE STUDY SESSION
if (
  url.pathname === "/api/study-sessions/pause" &&
  request.method === "POST"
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

    const session = await env.DB.prepare(
      "SELECT * FROM study_sessions WHERE id = ? AND student_id = ?"
    ).bind(sessionId, studentId).first();

    if (!session || session.status !== "running") {
      return Response.json({
        success: false,
        message: "Running session not found"
      }, { status: 404 });
    }

    const now = new Date();
    const elapsed = Math.max(
      0,
      Math.floor((now.getTime() - Date.parse(session.segment_started_at)) / 1000)
    );

    const total = session.accumulated_seconds + elapsed;

    await env.DB.prepare(`
      UPDATE study_sessions
      SET status = 'paused',
          paused_at = ?,
          accumulated_seconds = ?,
          duration_seconds = ?,
          segment_started_at = NULL
      WHERE id = ? AND student_id = ? AND status = 'running'
    `).bind(
      now.toISOString(), total, total, sessionId, studentId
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


// 3. RESUME STUDY SESSION
if (
  url.pathname === "/api/study-sessions/resume" &&
  request.method === "POST"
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

    const session = await env.DB.prepare(
      "SELECT * FROM study_sessions WHERE id = ? AND student_id = ?"
    ).bind(sessionId, studentId).first();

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
      WHERE id = ? AND student_id = ? AND status = 'paused'
    `).bind(now, sessionId, studentId).run();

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


// 4. STOP STUDY SESSION
if (
  url.pathname === "/api/study-sessions/stop" &&
  request.method === "POST"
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

    const session = await env.DB.prepare(
      "SELECT * FROM study_sessions WHERE id = ? AND student_id = ?"
    ).bind(sessionId, studentId).first();

    if (!session || !["running", "paused"].includes(session.status)) {
      return Response.json({
        success: false,
        message: "Active session not found"
      }, { status: 404 });
    }

    let total = session.accumulated_seconds;

    if (session.status === "running") {
      const elapsed = Math.max(
        0,
        Math.floor(
          (Date.now() - Date.parse(session.segment_started_at)) / 1000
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
      WHERE id = ? AND student_id = ?
        AND status IN ('running', 'paused')
    `).bind(
      now, total, total, sessionId, studentId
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


// 5. STUDY SESSION HISTORY
if (
  url.pathname === "/api/study-sessions/history" &&
  request.method === "GET"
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
      SELECT id, subject_id, start_time, end_time,
             duration_seconds, status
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
// MASTER STUDY - NOTES API
// ==========================================

// 1. CREATE NOTE
if (
  url.pathname === "/api/notes" &&
  request.method === "POST"
) {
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
      const subject = await env.DB.prepare(
        "SELECT id FROM subjects WHERE id = ? AND student_id = ?"
      ).bind(subjectId, studentId).first();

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
        title: title,
        content: content
      }
    }, { status: 201 });

  } catch (error) {
    return Response.json({
      success: false,
      message: "Note creation failed"
    }, { status: 500 });
  }
}
   // 3. GET INDIVIDUAL NOTE
if (
  url.pathname.startsWith("/api/notes/") &&
  request.method === "GET"
) {
  try {
    const noteId = url.pathname.split("/")[3];
    const studentId = url.searchParams.get("student_id");

    if (!noteId || !studentId) {
      return Response.json({
        success: false,
        message: "Note ID and student ID are required"
      }, { status: 400 });
    }

    const note = await env.DB.prepare(`
      SELECT id, student_id, subject_id, title,
             content, created_at, updated_at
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
      note: note
    });

  } catch (error) {
    return Response.json({
      success: false,
      message: "Could not retrieve note"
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
   // 4. UPDATE NOTE
if (
  url.pathname.startsWith("/api/notes/") &&
  request.method === "PUT"
) {
  try {
    const noteId = url.pathname.split("/")[3];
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

    const note = await env.DB.prepare(
      "SELECT id FROM notes WHERE id = ? AND student_id = ?"
    ).bind(noteId, studentId).first();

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
    `).bind(title, content, noteId, studentId).run();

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
   // 5. DELETE NOTE
if (
  url.pathname.startsWith("/api/notes/") &&
  request.method === "DELETE"
) {
  try {
    const noteId = url.pathname.split("/")[3];
    const studentId = url.searchParams.get("student_id");

    if (!noteId || !studentId) {
      return Response.json({
        success: false,
        message: "Note ID and student ID are required"
      }, { status: 400 });
    }

    const note = await env.DB.prepare(
      "SELECT id FROM notes WHERE id = ? AND student_id = ?"
    ).bind(noteId, studentId).first();

    if (!note) {
      return Response.json({
        success: false,
        message: "Note not found"
      }, { status: 404 });
    }

    await env.DB.prepare(
      "DELETE FROM notes WHERE id = ? AND student_id = ?"
    ).bind(noteId, studentId).run();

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
    // Unknown route
    return Response.json({
      success: false,
      message: "Page not found"
    }, { status: 404 });
  }
};
