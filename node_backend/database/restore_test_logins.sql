-- Restore only the two requested AttendAI test login accounts.
-- Password hashes are preserved exactly as recovered from the forensic database.
-- New IDs will be assigned automatically by SQLite.
BEGIN TRANSACTION;

INSERT INTO users (username, password_hash, full_name, email, role, created_at)
VALUES
('student01', '$2b$10$X534TbBEO2XcRliOseqqPOr7wolkrI1GC045tjzAPPlL9i5R7jZL.', 'Test Student', 'student01@example.com', 'STUDENT', '2026-10-17 17:51:02'),
('teacher01', '$2b$10$o0TunVe4DlyiEjBomSAzIufT4mCkKPirNueyZDRJhfxRceiS5nV6a', 'Test Teacher', 'teacher01@example.com', 'TEACHER', '2026-10-17 17:36:30');

COMMIT;
